# 11 — Config

## Overview

Configuration is a dependency like any other: the environment, a JSON file, a
secret manager. Effect models it with two pieces:

- **`Config<T>`** — a typed _description_ of what you need ("`PORT`, an integer
  port; `DB_URL`, a secret"). It is also an `Effect<T, ConfigError>`, so you can
  `yield*` it.
- **`ConfigProvider`** — the _source_ of raw values (env vars, an object, a
  `.env` file). The current provider lives in the context, so tests can swap it
  without touching your code.

Secrets are wrapped in **`Redacted`**, which refuses to print itself.

## Plain TS vs Effect

```ts
// Plain TS: stringly-typed, unvalidated, global, and it leaks secrets easily.
const port = Number(process.env.PORT ?? 3000); // NaN if PORT="abc"
const dbUrl = process.env.DB_URL!; // undefined at runtime, `!` lied
console.log({ port, dbUrl }); // 🔥 prints the secret
```

```ts
// Effect: declared, validated, typed errors, secrets redacted, source swappable.
const config = Config.all({
	port: Config.Port("PORT"),
	dbUrl: Config.Redacted("DB_URL"),
});
```

## Quick lesson

### Primitives

> ⚠️ **v4 surprise:** the constructors are **capitalised** (`Config.String`, `Config.Number`, …),
> not `Config.string` as in v3.

| Config                                                | Result                                                 |
| ----------------------------------------------------- | ------------------------------------------------------ |
| `Config.String("NAME")` / `Config.NonEmptyString`     | `string`                                               |
| `Config.Number` / `Config.Int` / `Config.Port`        | `number` (Port checks 1–65535)                         |
| `Config.Boolean("FLAG")`                              | `boolean` (`true/yes/on/1/y`, `false/no/off/0/n`)      |
| `Config.Redacted("SECRET")`                           | `Redacted<string>`                                     |
| `Config.Array(Schema.String, "LIST")`                 | `ReadonlyArray<string>` from `"a,b,c"` or a real array |
| `Config.URL`, `Config.Duration`, `Config.LogLevel`, … | parsed values                                          |

`Schema.String` here is just "a string"; Schema gets its own lessons (16+).

### Combinators

```ts
Config.Int("MAX_TASKS").pipe(Config.withDefault(100)); // used only when the key is *absent*
Config.option(Config.String("ADMIN_EMAIL")); // Config<Option<string>>
Config.all({ port: Config.Port("PORT"), host: Config.String("HOST") }); // Config<{ port; host }>
Config.String("NAME").pipe(Config.map((s) => s.toUpperCase()));
Config.String("A").pipe(Config.orElse(() => Config.String("B")));
```

> ⚠️ `withDefault` only covers **missing** values. A present-but-invalid value
> (`PORT=abc`) is still an error. And applied to a whole `Config.all(...)` group,
> one missing child replaces the **entire** group with the default; put defaults on
> the individual fields instead.

### Providers

```ts
import { ConfigProvider } from "effect";

ConfigProvider.fromEnv(); // process.env (this is the default provider)
ConfigProvider.fromEnvRecord({ PORT: "8080" }); // an explicit env-style record
ConfigProvider.fromUnknown({ PORT: 8080, FLAGS: ["a"] }); // a plain JS object (JSON, tests)
ConfigProvider.fromEnvRecord(env).pipe(ConfigProvider.nested("TASKLY")); // TASKLY_PORT
```

Two ways to run a config:

```ts
config.parse(provider); // Effect<A, ConfigError> against an explicit provider

// Or yield it and let the context decide which provider to use:
const program = Effect.gen(function* () {
	return yield* Config.Port("PORT");
});
program.pipe(Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ PORT: 80 }))));
```

### Redacted

```ts
const secret = Redacted.make("hunter2");
`${secret}`; // "<redacted>"
JSON.stringify({ secret }); // {"secret":"<redacted>"}
Redacted.value(secret); // "hunter2" ← the only way out, easy to grep for
```

### Config as a service

Parse once at startup, then inject the result — no code reads the environment
deeply inside business logic:

```ts
class Settings extends Context.Service<Settings, TasklyConfig>()("taskly/Settings") {}
const SettingsLive = Layer.effect(Settings, tasklyConfig); // a Config *is* an Effect
//    Layer<Settings, ConfigError>
```

> ⚠️ Errors are `ConfigError` values in the **E** channel (they have `_tag: "ConfigError"`
> and a readable `message`). Decide at the edge whether to crash (`Effect.orDie`)
> or recover (`Effect.catch`).

## Challenge

Open `challenge.ts` and replace the placeholders.

1. **`tasklyConfig`** — `PORT`, `DB_URL` (secret), `MAX_TASKS` (default 100), `FEATURE_FLAGS` (comma list, default `[]`).
2. **`betaEnabled` / `adminEmail`** — a defaulted boolean and an optional string.
3. **`loadFromEnv` / `loadPrefixed` / `loadFromObject`** — run the config against different providers.
4. **`summary` / `dbHost`** — log safely and unwrap the secret on purpose.
5. **`describeLoad`** — turn a `ConfigError` into a message; it must never fail.
6. **`Settings`** — `SettingsLive`, a test layer `SettingsFromEnv(env)`, and `canCreateTask`.
7. **Type-level** — derive `TasklyConfigA`, `SettingsLiveE`, `SettingsLiveR`. Helpers:
   `Config.Success<typeof c>`, `Layer.Error<typeof l>` and `Layer.Services<typeof l>`.

```sh
bun run check 11
```

### Bonus questions

- Why is `Config.withDefault(100)` not applied when `MAX_TASKS=abc`? Is that what you want?
- What does it buy you that the provider is found through the context rather than imported?
- Where would you convert `ConfigError` into a defect, and why there?

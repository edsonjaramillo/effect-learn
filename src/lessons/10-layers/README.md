# 10 — Layers

## Overview

Lesson 9 provided services one at a time with `Effect.provideService`. Real
services depend on other services: `TaskService` needs `TaskRepo`, which needs
`Db`, which needs `Logger`. A **`Layer<ROut, E, RIn>`** is a recipe for building
services:

```ts
Layer<ROut, E, RIn>;
//    │     │  └─ services the recipe needs in order to be built
//    │     └─ how building can fail
//    └─ services it produces
```

Layers compose into a graph. Effect builds each layer **once** and shares it, in
dependency order, and releases resources in reverse order.

## Plain TS vs Effect

```ts
// Plain TS: a hand-written "composition root"
const logger = makeLogger();
const db = makeDb(logger);
const repo = makeRepo(db);
const service = makeService(repo, logger);
// Order matters, sharing is manual, async setup/cleanup is ad hoc, and
// swapping `db` for a fake in tests means editing this file.
```

```ts
// Effect: each piece declares what it needs; the compiler checks the wiring.
const AppLive = TaskServiceLive.pipe(
	Layer.provide(TaskRepoLive),
	Layer.provide(DbLive),
	Layer.provide(LoggerLive),
);
```

## Quick lesson

### Building layers

```ts
import { Effect, Layer } from "effect";

// Layer.succeed: you already have the implementation
const LoggerLive = Layer.succeed(Logger, { log: (m) => Effect.log(m) });

// Layer.sync: create it lazily (fresh state per build)
const CounterLive = Layer.sync(Counter, () => makeCounter());

// Layer.effect: building needs an Effect (and may require other services)
const DbLive = Layer.effect(
	Db,
	Effect.gen(function* () {
		const logger = yield* Logger; // → Layer<Db, never, Logger>
		yield* logger.log("connecting");
		return { query: … };
	}),
);
```

### Composing layers

| Combinator                       | Meaning                                                                 |
| -------------------------------- | ----------------------------------------------------------------------- |
| `layer.pipe(Layer.provide(dep))` | feed `dep`'s output into `layer`'s requirements. Output: only `layer`'s |
| `Layer.provideMerge(dep)`        | same, but the output contains **both** `layer` and `dep`                |
| `Layer.merge(a, b)`              | build side by side; outputs and requirements are unioned                |
| `Layer.mergeAll(a, b, c)`        | the same for many layers                                                |

```ts
const AppLive = TaskServiceLive.pipe(Layer.provide(Layer.mergeAll(TaskRepoLive, LoggerLive)));
```

### Using a layer

```ts
program.pipe(Effect.provide(AppLive)); // R of program minus AppLive's output (plus AppLive's own R)
Effect.runPromise(program.pipe(Effect.provide(AppLive)));
```

### Sharing (memoization)

Layers are **memoized by reference** within one build: if `LoggerLive` is needed
by both `DbLive` and `TaskServiceLive`, it is built **once** and both get the same
instance. Use `Layer.fresh(layer)` to opt out. Separate `Effect.provide` calls
build separately.

### The idiomatic service class

In v4, a service class can carry its constructor via the `make` option, and a
static `layer` keeps the live implementation next to its key:

```ts
class Db extends Context.Service<Db>()("taskly/Db", {
	make: Effect.gen(function* () {
		const logger = yield* Logger;
		return { query: (sql: string) => logger.log(sql) };
	}),
}) {
	static readonly layer = Layer.effect(this, this.make).pipe(Layer.provide(Logger.layer));
}
```

Tests swap implementations by providing another layer (`Layer.succeed(Db, …)`,
or `Layer.mock(Db, { … })` for partial fakes) — the program under test doesn't change.

> ⚠️ A layer that is a **value** is built once per `Effect.provide`, not once
> per process. Provide the final layer at the edge of your program (or build a
> runtime once), not inside every function.

> ⚠️ `Layer.provide(dep)` does _not_ expose `dep`. If callers also need it, use
> `Layer.provideMerge`.

## Challenge

`challenge.ts` gives you four service keys, their shapes, and two counters
(`logSink`, `stats`) the tests use to observe what your layers do.

1. **`LoggerLive`** — `Layer.effect`; counts builds in `stats.loggerBuilt`.
2. **`DbLive`** — needs `Logger`; counts `stats.dbOpened`, logs `db:connected`.
3. **`TaskRepoLive`** — needs `Db`.
4. **`TaskServiceLive`** — needs `TaskRepo | Logger`; validates the title.
5. **`AppLive`** — wire the graph with `Layer.provide`; `Logger` must be built once.
6. **`AppWithLoggerLive`** — same graph, but also exposes `Logger` (`provideMerge`).
7. **`LoggerTest`, `TaskRepoTest`, `AppTest`** — a test graph with `Layer.succeed`,
   `Layer.sync` and `Layer.mergeAll`, touching no real infrastructure.
8. **`main`** — provide `AppLive` to the given `program`.
9. **Type-level** — derive what layers need and produce with `Layer.Services` / `Layer.Success`.

```sh
bun run check 10
```

### Bonus questions

- What would `stats.loggerBuilt` be if you used `Layer.fresh(LoggerLive)` in `DbLive`'s provide?
- Why is `Layer.provide` order-sensitive in a chain, and how does the type tell you something is missing?
- Rewrite `Logger` using the `make` + `static layer` pattern. What changes at the call sites?

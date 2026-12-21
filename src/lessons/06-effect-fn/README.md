# 06 — Effect.fn, logging and spans

## Overview

Most Effect code is _functions that return effects_. `Effect.fn` is the idiomatic way
to define them: a generator body plus a **name**. The name shows up in stack traces
and (when tracing is configured) as a **span**, so a failure deep in your program
can be traced back to `createTask` instead of an anonymous generator.

This lesson also covers logging (`Effect.log*`, annotations) and the basics of
`Effect.withSpan`. Logging is an Effect like any other: lazy, structured, and
redirectable to any `Logger`.

## Plain TS vs Effect

```ts
// Plain TS: console.log is a side effect hidden inside the function.
async function createTask(title: string) {
  console.log("creating", title); // can't redirect, filter or test it
  …
}
```

```ts
// Before: plain function returning a generator
const createTask = (title: string) => Effect.gen(function* () { … });

// After: named, traced, one definition
const createTask = Effect.fn("createTask")(function* (title: string) {
  yield* Effect.logInfo("creating", title); // structured, level-filtered, captured by Loggers
  …
});
```

## Quick lesson

### `Effect.fn`

```ts
const double = Effect.fn("double")(function* (n: number) {
	yield* Effect.logDebug("doubling", n);
	return n * 2;
});

double(21); // Effect<number>: arguments pass straight through
```

- The name creates a **span** each time the effect runs, and labels the stack trace.
- Annotate the return type with `Effect.fn.Return<A, E, R>` when you want an explicit type:
  `function* (n: number): Effect.fn.Return<number, MyError> { … }`.
- **Extra arguments** after the generator are `pipe`-style transforms of the resulting
  Effect (and also receive the original arguments):

```ts
const double = Effect.fn("double")(
	function* (n: number) {
		return n * 2;
	},
	Effect.annotateLogs("module", "math"), // applied to the whole call
	Effect.tap((result) => Effect.logInfo("result", result)),
);
```

- `Effect.fnUntraced(function* …)`: same shape, **no span, no stack capture**. Use it for
  tiny hot helpers. `Effect.fn(function* …)` without a name gives a stack-frame boundary but
  still no span.

> ⚠️ A failing `Effect.fn` records stack-trace annotations inside its `Cause`, so
> comparing a whole `Exit` against `Exit.fail("x")` with `toStrictEqual` will not match.
> Extract the error with `Exit.findErrorOption` (as the tests do) or `Effect.flip` (swaps the success and error channels, so a failure becomes a value you can read).

### Logging

```ts
Effect.gen(function* () {
	yield* Effect.log("default level (Info)");
	yield* Effect.logDebug("hidden by default");
	yield* Effect.logInfo("created", task.id); // several values allowed
	yield* Effect.logWarning("careful");
	yield* Effect.logError("broken");
});
```

By default the minimum level is **Info** (so `logDebug` prints nothing until you
set `References.MinimumLogLevel`). Annotations add structured key/values to every
log line inside an effect:

```ts
program.pipe(Effect.annotateLogs("requestId", "abc"));
program.pipe(Effect.annotateLogs({ user: "ada", module: "tasks" }));
```

Logs go to a `Logger`; you can swap it out, which is how tests capture them:

```ts
const logger = Logger.make(({ message, logLevel }) => void lines.push(`${logLevel}: ${message}`));
program.pipe(Effect.provide(Logger.layer([logger]))); // layers come in lesson 10; for now read it as "install this logger"
```

### `Effect.withSpan`

```ts
loadTask.pipe(Effect.withSpan("loadTask", { attributes: { id: 7 } }));
```

A span is a timed, named unit of work that tracing backends (OpenTelemetry etc.) display.
Without a tracer configured it costs almost nothing; inside it, `Effect.currentSpan`
gives you the active span (`.name`, `.attributes`).

## Challenge

Open `challenge.ts`. `createTaskPlain` is the given "before"; the rest are
placeholders. The tests install a custom `Logger` and inspect the logs and spans.

1. **`createTask`** — rewrite with `Effect.fn("createTask")` and add a `logInfo`
   `created task <id>`. Annotate the generator's return type:
   `function* (title: string, deps: Deps): Effect.fn.Return<Task, string> { … }`.
2. **`completeTask`** — `Effect.fn("completeTask")`; `logWarning` if already done, else `logInfo`.
3. **`importTitles`** — loop over titles using `createTask`, skip blanks with a warning,
   annotate every line with `source = "import"` via an **extra pipeable argument**.
4. **`loadTitle`** — wrap with `Effect.withSpan` (name + attribute).
5. **`countOpen`** — `Effect.fnUntraced`, with a `logDebug`.

```sh
bun run check 06
```

### Bonus questions

- What is the practical difference between `Effect.fn("x")(function* …)` and a plain
  arrow function returning `Effect.gen`?
- Why does `logDebug("counting")` appear in the test's logs but not in your terminal?
- Where would the extra pipeable argument of `Effect.fn` run relative to the generator body?

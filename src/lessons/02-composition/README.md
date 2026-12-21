# 02 — Composition

## Overview

An Effect on its own is a single step. Real programs are **pipelines**: validate,
then look something up, then build a value, then log it. This lesson teaches the
handful of combinators you will use in 90% of your code: `map`, `flatMap`,
`andThen`, `tap`, `as` and `Effect.all`, plus the `pipe` helper that glues them
together.

Every combinator returns a **new Effect**. Nothing runs until you hand the final
result to a runner. Errors short-circuit: if step 2 fails, steps 3+ never run and
the error flows to the end of the pipeline.

## Plain TS vs Effect

```ts
// Plain TS: chaining async steps; errors are invisible in the types.
const createTask = async (raw: string) => {
	const title = validateTitle(raw); // may throw
	const id = await nextId();
	return { id, title, done: false };
};
```

```ts
// Effect: same flow, but each step is a value and E is tracked.
const createTask = (raw: string): Effect.Effect<Task, string> =>
	validateTitle(raw).pipe(
		Effect.flatMap((title) => nextId.pipe(Effect.map((id) => buildTask(id, title)))),
	);
```

## Quick lesson

### `pipe` — read top to bottom

```ts
import { Effect, pipe } from "effect";

pipe(
	Effect.succeed(2),
	Effect.map((n) => n + 1),
	Effect.map(String),
); // function form
Effect.succeed(2).pipe(
	Effect.map((n) => n + 1),
	Effect.map(String),
); // method form (preferred)
```

Both are identical. `x.pipe(f, g)` is just `g(f(x))` written in reading order.

### Dual API: data-first and data-last

Most Effect functions accept the Effect either as the **first** argument or return
a function waiting for it:

```ts
Effect.map(effect, (n) => n + 1); // data-first
effect.pipe(Effect.map((n) => n + 1)); // data-last, used inside pipe
```

Use data-last inside `.pipe(...)`, data-first for one-off calls.

### The combinators

| Combinator                    | Callback returns          | Result                                                    |
| ----------------------------- | ------------------------- | --------------------------------------------------------- |
| `Effect.map(f)`               | a plain value             | transforms the success value                              |
| `Effect.flatMap(f)`           | an **Effect**             | runs the next step, flattens                              |
| `Effect.andThen(x)`           | Effect or `(a) => Effect` | like `flatMap`, or run a fixed next effect                |
| `Effect.tap(f)`               | an Effect                 | runs it for its side effect, **keeps the original value** |
| `Effect.as(value)`            | —                         | replaces the success value                                |
| `Effect.all([...])`/`({...})` | —                         | runs many effects, collects a tuple/struct                |

> ⚠️ **map vs flatMap.** If your callback returns an Effect and you used `map`,
> you get `Effect<Effect<A, E>, E>`: a program that _produces_ a program. TypeScript
> will not complain until you try to use the value. Rule of thumb: callback returns an
> Effect → `flatMap`; returns a plain value → `map`.

`tap` is for logging/metrics/audit: if the tapped effect fails, the whole pipeline
fails, but on success its result is discarded.

### `Effect.all`

```ts
Effect.all([a, b]); // Effect<[A, B]>
Effect.all({ user, total }); // Effect<{ user: U; total: T }>
```

By default effects run **one after another**, and the first failure stops everything.
The lint rule asks you to be explicit, so pass `{ concurrency: 1 }`. Running in
parallel is a topic for lesson 13.

## Challenge

Open `challenge.ts` and replace every `Effect.die("TODO")` placeholder.

1. **`shout`** — upper-case the title using `.pipe` and `Effect.map`.
2. **`shoutDataFirst`** — same thing, but data-first (no `pipe`).
3. **`NestedSuccess`** — `nested` is given and uses `map` with an Effect-returning
   callback. Write by hand the type its success channel has. No more `"TODO"`.
4. **`createTask`** — validate the title, then get an id from `deps.nextId`, then
   `buildTask`. If validation fails the id must **not** be consumed.
5. **`createTaskLogged` / `createTaskAck`** — `tap` to log `created #<id>` without
   changing the result; `as` to replace the result with `"ok"`.
6. **`dashboardTuple` / `dashboardStruct`** — `Effect.all` with a tuple and a struct.
7. **`processInput`** — the full pipeline: raw → validate → id → build → log → `formatSummary`. Use `pipe(...)` at least once.

```sh
bun run check 02
```

### Bonus questions

- What would `Effect.runSync(nested)` return, and what do you do with that?
- `Effect.andThen(Effect.succeed(1))` vs `Effect.flatMap(() => Effect.succeed(1))`: when is
  the first more convenient?
- If the second effect in `Effect.all([a, b])` fails, does `a` still run? Does `b`'s
  failure undo `a`?

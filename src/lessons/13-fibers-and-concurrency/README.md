# 13 — Fibers & concurrency

## Overview

Every Effect runs inside a **fiber**: a lightweight, virtual thread managed by the
Effect runtime. You normally don't see it, because `yield*` and `flatMap` run
effects one after another in the same fiber. When you want things to happen
**at the same time**, you start more fibers, directly (`Effect.forkChild`) or
through operators like `Effect.all`, `Effect.forEach` and `Effect.race`.

Fibers can be **interrupted** (cancelled) safely. Finalizers from lesson 12 run,
and children are cleaned up. That is the big difference from promises.

## Plain TS vs Effect

```ts
// Plain TS: promises can't be cancelled. Timeouts and races leave work running.
const winner = await Promise.race([fetchA(), fetchB()]); // the loser keeps going!
await Promise.all(urls.map(fetchOne)); // unbounded: 10 000 urls = 10 000 requests
```

```ts
// Effect: concurrency is a parameter, and losers are interrupted.
const program = Effect.gen(function* () {
	const winner = yield* Effect.race(fetchA, fetchB); // loser is interrupted
	yield* Effect.forEach(urls, fetchOne, { concurrency: 5 }); // at most 5 at once
});
```

## Quick lesson

### Mental model

| Promise                   | Fiber                                                                   |
| ------------------------- | ----------------------------------------------------------------------- |
| Eager: starts immediately | An `Effect` is lazy. A `Fiber` exists once you **fork** it              |
| Can't be cancelled        | `Fiber.interrupt(fiber)` stops it and runs its finalizers               |
| `await p`                 | `Fiber.join(fiber)`, which gives the result or the failure              |
| Unhandled "floating" work | A child fiber is tied to its parent: parent ends → child is interrupted |

### Forking

```ts
const program = Effect.gen(function* () {
	const fiber = yield* Effect.forkChild(job); // Fiber<A, E>, job runs in the background
	// …do other things…
	const result = yield* Fiber.join(fiber); // wait for it (re-raises its failure)
	yield* Fiber.interrupt(fiber); // or cancel it (waits until it has stopped)
});
```

`forkChild` ties the fiber to the current one. If the parent finishes or is
interrupted, the child is interrupted too. For other lifetimes use `forkScoped`
(lives as long as a `Scope`) or `forkDetach` (lives on its own, use sparingly).

> ⚠️ v3 names: `fork` → `forkChild`, `forkDaemon` → `forkDetach`.

### Running forever: `Effect.forever`

`Effect.forever(effect)` repeats `effect` until it fails or is interrupted. Its
success type is `never`, so run it in a background fiber and stop it with
`Fiber.interrupt`. Make each step suspend (e.g. `Effect.sleep`), or it will spin:

```ts
const ticker = Effect.sleep("1 second").pipe(
	Effect.andThen(Effect.sync(() => console.log("tick"))),
	Effect.forever,
);
const program = Effect.gen(function* () {
	const fiber = yield* Effect.forkChild(ticker); // ticks in the background
	yield* Effect.sleep("3 seconds");
	yield* Fiber.interrupt(fiber); // stops the loop
});
```

### Concurrency options

```ts
Effect.forEach(items, f); // sequential (default!)
Effect.forEach(items, f, { concurrency: 3 }); // at most 3 at a time
Effect.forEach(items, f, { concurrency: "unbounded" });
Effect.all([a, b, c], { concurrency: 2 }); // same options for Effect.all
```

Results always come back **in input order**. If one effect fails, the others are
interrupted. Concurrency is opt-in: the default is sequential.

### Racing and timeouts

| API                                          | Result                                                             |
| -------------------------------------------- | ------------------------------------------------------------------ |
| `Effect.race(a, b)`                          | First **success**; the other one is interrupted                    |
| `Effect.raceFirst(a, b)`                     | First to **finish** (success or failure)                           |
| `Effect.timeout(d)`                          | Fails with `Cause.TimeoutError` (`_tag: "TimeoutError"`) after `d` |
| `Effect.timeoutOption(d)`                    | `Some(value)`, or `None` after `d`: no error channel               |
| `Effect.timeoutOrElse({ duration, orElse })` | Run a fallback effect on timeout                                   |

The error type of `Effect.timeout` is `Cause.TimeoutError`. When the timeout
wins, the source is interrupted **and awaited**, so its finalizers have run
before you see the timeout.

### Time: `Effect.sleep` and `Duration`

```ts
Effect.sleep("1 second"); // string input, or Duration.seconds(1), or milliseconds
Duration.sum(Duration.seconds(1), Duration.millis(500)); // Duration, not number
Duration.toMillis(d); // number, only at the edge
```

### Testing time with `TestClock`

`Effect.sleep`, `timeout` and later `Schedule` use the `Clock` service. In tests
provide `TestClock.layer()`, **fork** the thing that sleeps, and move time forward:

```ts
import { TestClock } from "effect/testing";

const program = Effect.gen(function* () {
	const fiber = yield* Effect.forkChild(Effect.sleep("5 seconds").pipe(Effect.as("done")));
	yield* TestClock.adjust("5 seconds"); // no real waiting
	return yield* Fiber.join(fiber);
});
await Effect.runPromise(Effect.provide(program, TestClock.layer()));
```

> ⚠️ If you don't fork, the test blocks forever: nothing can call `adjust` while
> the main fiber is asleep.

## Challenge

Open `challenge.ts`. `makeSource` fakes a remote `TaskSource` with a latency, and a
`Tracker` counts how many fetches are in flight at once. The tests use `TestClock`.

1. **`sequentialBudget`**: add up the latencies with `Duration.sum`.
2. **`fetchAll`**: `Effect.forEach` with `{ concurrency: 3 }`, flattened, in order.
3. **`fastest`**: `Effect.race`; the loser must be interrupted.
4. **`fetchWithDeadline` / `fetchOrNone`**: a 2 second limit, as `TimeoutError` and as `Option`.
5. **`startHeartbeat` / `stopHeartbeat`**: an infinite background ticker, `forkChild`, `Fiber.interrupt`.
6. **`fetchBoth`**: fork one fetch, run the other, `Fiber.join`.

```sh
bun run check 13
```

### Bonus questions

- What happens to a `forkChild` fiber if its parent finishes without joining it?
- Why does `Effect.race` of two fetches need interruption to be a first-class feature?
- `Effect.all([a, b])` vs `Effect.all([a, b], { concurrency: 2 })`: what is different?

# 20 — Testing Effect code

## Overview

Effect makes code easy to test _because_ of what you learned earlier: dependencies are
services (swap them with test layers), failures are values (assert on them), and
time is a service too (the **TestClock** lets a test "wait" an hour instantly).

`@effect/vitest` glues that to Vitest: `it.effect` runs an Effect as a test, with
a TestClock and TestConsole already installed.

> This lesson is different: tests are the **challenge**. You write them.
> Files are named `*.vitest.ts` so `bun test` ignores them (this lesson uses
> Vitest). `bun run check 20` runs `vitest` for you.

## Plain TS vs Effect

```ts
// Plain TS — real timers, or hand-rolled fake-timer setup + manual mock plumbing
vi.useFakeTimers();
const p = remindAfter(300_000);
vi.advanceTimersByTime(300_000);
await p;
await expect(failing()).rejects.toThrow(); // errors are untyped exceptions
```

```ts
// Effect — time and dependencies are services you replace via layers
it.effect("waits", () =>
	Effect.gen(function* () {
		const fiber = yield* Effect.forkChild(remindAfter("5 minutes", "1 hour"));
		yield* TestClock.adjust("5 minutes");
		yield* Fiber.join(fiber);
	}).pipe(Effect.provide(TestLayer)),
);
```

## Quick lesson

Open `examples.vitest.ts` first: every technique below is a passing, runnable example.

| Tool                                  | What it does                                                                  |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| `it.effect(name, () => Effect)`       | Runs an Effect as a test; **TestClock** (starts at 0) + TestConsole; scoped   |
| `it.live(name, () => Effect)`         | Same, but with the **real** clock and console                                 |
| `layer(L)("name", (it) => { … })`     | Builds layer `L` once; each `it.effect` inside gets its services              |
| `layer(L, { buildPerTest: true })`    | Fresh layer per test (no shared state)                                        |
| `assert.*`                            | vitest's chai `assert` (`strictEqual`, `deepStrictEqual`, `isTrue`, …)        |
| `Effect.flip(eff)`                    | Failure ↔ success: `yield* Effect.flip(eff)` gives you the error to assert on |
| `Effect.exit(eff)`                    | Captures the whole `Exit` (failure, defect, …); inspect with `Exit.*`         |
| `TestClock.adjust(d)` / `setTime(ms)` | Move time forward; sleepers and retries wake up                               |

### The TestClock recipe

`Effect.sleep` and retry delays never complete on their own under `it.effect`.
Run the effect in a **fiber**, move the clock, then join:

```ts
it.effect("recipe", () =>
	Effect.gen(function* () {
		const fiber = yield* Effect.forkChild(program); // starts, then sleeps
		yield* TestClock.adjust("700 millis"); // wake it up
		const result = yield* Fiber.join(fiber);
	}),
);
```

`fiber.pollUnsafe()` is `undefined` while still running, so you can assert that
something has _not_ happened yet.

> ⚠️ Forgetting `forkChild` hangs the test: the clock never moves because
> you are stuck waiting on the sleep. Vitest reports a timeout.

> ⚠️ `Clock` time starts at **0**, not "now". Use `TestClock.setTime(ms)` when
> your code compares against a clock.

### Swapping layers

Production code asks for `TaskRepo`; tests provide an in-memory one:

```ts
TaskReminder.layer.pipe(Layer.provideMerge(makeTaskRepoLayer(tasks)));
```

`Layer.provideMerge` keeps the repo in the output so tests can inspect it too.
Test layers can be _programmable_: `failFirst: 2` makes the repo fail twice
so you can exercise retries.

## Challenge

`subject.ts` (given) is a `TaskReminder` that uses a `TaskRepo`, the Clock,
and retries repo reads (100 ms → 200 ms → 400 ms backoff, 3 retries). Fill in
`challenge.vitest.ts`:

1. **`makeTaskRepoLayer`**: an in-memory `TaskRepo` (a `Ref` per concern) that can fail its first N `all` calls.
2. **`it.effect` tests**: `dueSoon` (filtering, ordering, the clock) and `remind` (state change).
3. **TestClock tests**: retry recovery, backoff timing, and `remindAfter`.
4. **Failure tests**: `Effect.flip` / `Effect.exit` for exhausted retries.
5. **`it.live`**: one test with the real clock.
6. **`layer(...)`**: shared vs per-test layers.

Every test has a `// TODO` hint and starts as `assert.fail("TODO")`.

```sh
bun run check 20
```

> Try a **mutation test**: break `subject.ts` on purpose (e.g. `times: 2`, or
> forget `!task.reminded`) and check that _your_ tests catch it. Then revert.

### Bonus questions

- Why does the TestClock start at 0 instead of the current date? What would break if it didn't?
- When would you choose `it.live` over `it.effect`?
- What goes wrong with a shared `layer(...)` when tests mutate its state, and which option fixes it?

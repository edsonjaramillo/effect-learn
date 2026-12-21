# 14 — Schedule (retry & repeat)

## Overview

A `Schedule` describes **when to run something again**: how often, how many
times, with what delay. You plug the same schedule into two operators:

- `Effect.retry`: run again when the effect **fails**.
- `Effect.repeat`: run again when the effect **succeeds**.

Schedules are plain values you can name, combine and test. Delays use Effect's
`Clock`, so tests can use `TestClock` instead of waiting.

## Plain TS vs Effect

```ts
// Plain TS: hand-rolled backoff, easy to get wrong, impossible to test quickly.
for (let attempt = 1; ; attempt++) {
	try {
		return await getTask();
	} catch (e) {
		if (attempt === 5 || !isRetryable(e)) throw e;
		await new Promise((r) => setTimeout(r, 100 * 2 ** (attempt - 1)));
	}
}
```

```ts
// Effect: the policy is data.
getTask.pipe(
	Effect.retry({
		schedule: Schedule.exponential("100 millis").pipe(Schedule.upTo({ times: 4 })),
		while: (e) => e._tag === "NetworkError",
	}),
);
```

## Quick lesson

### Retry and repeat options

```ts
Effect.retry(eff, Schedule.recurs(3)); // a schedule directly
Effect.retry(eff, { times: 3 }); // shorthand
Effect.retry(eff, { while: (e) => e._tag === "NetworkError" }); // only these errors
Effect.retry(eff, { until: (e) => e._tag === "Unauthorized" }); // stop at this error
Effect.retry(eff, { schedule, while, times }); // all of them combined

Effect.repeat(eff, { schedule: Schedule.spaced("1 second"), until: (a) => a.done });
Effect.repeat(eff, { times: 2 }); // runs 3 times
```

> ⚠️ **The first run is not a "retry"**. `{ times: 3 }` / `Schedule.recurs(3)` means
> 3 _extra_ runs: 4 runs in total. "5 tries in total" is `times: 4`.
> If the schedule ends while the effect still fails, you get the **last error**.

> ⚠️ `retry` only retries **typed failures** (`E`). Defects (lesson 5) are never
> retried. `repeat` stops on the first failure.

### Building schedules

| Schedule                         | Delays                                               |
| -------------------------------- | ---------------------------------------------------- |
| `Schedule.recurs(n)`             | no delay, `n` recurrences                            |
| `Schedule.spaced(d)`             | `d` between runs, forever                            |
| `Schedule.fixed(d)`              | on a fixed grid (every `d`, regardless of run time)  |
| `Schedule.exponential(base, f?)` | `base`, `base·f`, `base·f²` … (factor defaults to 2) |
| `Schedule.fibonacci(d)`          | `d`, `d`, `2d`, `3d`, `5d` …                         |
| `Schedule.forever`               | no delay, forever                                    |

Modifiers and combinators (**v4 names**; `both`, `either`, `andThen`, `union`, `intersect` from v3 are gone):

| API                                              | Meaning                                                                |
| ------------------------------------------------ | ---------------------------------------------------------------------- |
| `Schedule.upTo({ times?, duration? })`           | Stop an existing schedule after N recurrences and/or elapsed time      |
| `Schedule.while(pred)`                           | Keep going while the predicate (on schedule metadata) is true          |
| `Schedule.jittered(s)`                           | Randomise each delay (×0.8 – ×1.2) to avoid thundering herds           |
| `Schedule.max([a, b])`                           | Recur while **all** recur, wait the **longest** delay (v3 `intersect`) |
| `Schedule.min([a, b])`                           | Recur while **any** recurs, wait the **shortest** delay (v3 `union`)   |
| `Schedule.concat(a, b)`                          | Run `a` to completion, then `b` (v3 `andThen`)                         |
| `Schedule.addDelay`, `modifyDelay`, `map`, `tap` | adjust delays, outputs, or observe steps                               |

```ts
// 3 quick retries, then slow ones, at most 10 times in total
const policy = Schedule.spaced("100 millis").pipe(
	Schedule.upTo({ times: 3 }),
	Schedule.concat(Schedule.spaced("5 seconds").pipe(Schedule.upTo({ times: 7 }))),
);
```

### Testing with `TestClock`

Retries wait using the `Clock`. In tests: provide `TestClock.layer()`, **fork** the
program, move time with `TestClock.adjust`, then join. Record `Clock.currentTimeMillis`
inside the fake client to assert _when_ each attempt happened:

```ts
const test = Effect.gen(function* () {
	const fiber = yield* Effect.forkChild(program);
	yield* TestClock.adjust("1 minute"); // fires every pending delay in order
	yield* Fiber.join(fiber);
});
```

## Challenge

Open `challenge.ts`. A flaky API client (`makeFlakyClient`) and a job endpoint
(`makeJobEndpoint`) record every call with a timestamp.

1. **`retryThrice`**: `Effect.retry` with `{ times: 3 }`.
2. **`backoff`**: a `Schedule` with exponential delays from 100ms, at most 4 recurrences.
3. **`getTaskResilient`**: retry with `backoff`, but only for `NetworkError`. `Unauthorized` fails at once.
4. **`pollUntilDone`**: `Effect.repeat` once a second `until` the status is `"done"`.
5. **`pollAtMostThrice`**: repeat with `times: 2` and `until`, without delay.

```sh
bun run check 14
```

### Bonus questions

- Why is `Schedule.recurs(5)` six runs, not five?
- When would you choose `Schedule.min` over `Schedule.max`?
- Why add `Schedule.jittered` to a backoff that many clients share?

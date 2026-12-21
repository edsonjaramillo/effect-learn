import type { Cause, Option } from "effect";
import { Duration, Effect, Fiber } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

/** Counts how many fetches are running at the same time. */
export interface Tracker {
	inFlight: number;
	maxInFlight: number;
}

export const makeTracker = (): Tracker => ({ inFlight: 0, maxInFlight: 0 });

/** A remote place that tasks can be fetched from. It takes `latency` to answer. */
export interface TaskSource {
	readonly name: string;
	readonly latency: Duration.Duration;
	readonly fetch: Effect.Effect<ReadonlyArray<string>>;
}

/**
 * Build a fake source. While `fetch` is running it is counted in `tracker`
 * (also when it gets interrupted), and it returns `["<name>-1", "<name>-2"]`.
 */
export const makeSource = (
	tracker: Tracker,
	name: string,
	latency: Duration.Input,
): TaskSource => ({
	name,
	latency: Duration.fromInputUnsafe(latency),
	fetch: Effect.sync(() => {
		tracker.inFlight += 1;
		tracker.maxInFlight = Math.max(tracker.maxInFlight, tracker.inFlight);
	}).pipe(
		Effect.andThen(Effect.sleep(latency)),
		Effect.as([`${name}-1`, `${name}-2`] as ReadonlyArray<string>),
		Effect.ensuring(
			Effect.sync(() => {
				tracker.inFlight -= 1;
			}),
		),
	),
});

// ---------------------------------------------------------------------------
// 1. Durations
// ---------------------------------------------------------------------------
// The total time it takes to fetch all sources one after the other.
// Use `Duration.sum` (and `Duration.zero`), don't convert to numbers.

export const sequentialBudget = (sources: ReadonlyArray<TaskSource>): Duration.Duration =>
	sources.reduce((total, source) => Duration.sum(total, source.latency), Duration.zero);

// ---------------------------------------------------------------------------
// 2. Bounded concurrency
// ---------------------------------------------------------------------------
// Fetch every source with AT MOST 3 fetches in flight, and return all titles
// in one flat array, in source order.

export const fetchAll = (
	sources: ReadonlyArray<TaskSource>,
): Effect.Effect<ReadonlyArray<string>> =>
	Effect.forEach(sources, (source) => source.fetch, { concurrency: 3 }).pipe(
		Effect.map((results) => results.flat()),
	);

// ---------------------------------------------------------------------------
// 3. Race
// ---------------------------------------------------------------------------
// Ask both sources, take whichever answers first. The slower fetch must be
// interrupted (the tracker proves it).

export const fastest = (a: TaskSource, b: TaskSource): Effect.Effect<ReadonlyArray<string>> =>
	Effect.race(a.fetch, b.fetch);

// ---------------------------------------------------------------------------
// 4. Timeouts
// ---------------------------------------------------------------------------
// 4a. Fail with a `TimeoutError` if the source needs longer than 2 seconds.

export const fetchWithDeadline = (
	source: TaskSource,
): Effect.Effect<ReadonlyArray<string>, Cause.TimeoutError> =>
	source.fetch.pipe(Effect.timeout("2 seconds"));

// 4b. Same limit, but no error: `None` when it takes too long.

export const fetchOrNone = (
	source: TaskSource,
): Effect.Effect<Option.Option<ReadonlyArray<string>>> =>
	source.fetch.pipe(Effect.timeoutOption("2 seconds"));

// ---------------------------------------------------------------------------
// 5. Background jobs: forkChild, Fiber.interrupt
// ---------------------------------------------------------------------------
// Start a "heartbeat" in the background. Every second it pushes "tick" to
// `ticks`, forever. Return the running fiber. The caller stops it with
// `stopHeartbeat`.

export const startHeartbeat = (ticks: Array<string>): Effect.Effect<Fiber.Fiber<never>> =>
	Effect.sleep("1 second").pipe(
		Effect.andThen(
			Effect.sync(() => {
				ticks.push("tick");
			}),
		),
		Effect.forever,
		Effect.forkChild,
	);

export const stopHeartbeat = (heartbeat: Fiber.Fiber<never>): Effect.Effect<void> =>
	Fiber.interrupt(heartbeat);

// ---------------------------------------------------------------------------
// 6. Fork + join
// ---------------------------------------------------------------------------
// Fetch `slow` in a background fiber while fetching `quick` in the current
// one, then join the background fiber. Return [quickTitles, slowTitles].

export const fetchBoth = (
	slow: TaskSource,
	quick: TaskSource,
): Effect.Effect<readonly [ReadonlyArray<string>, ReadonlyArray<string>]> =>
	Effect.gen(function* () {
		const background = yield* Effect.forkChild(slow.fetch);
		const quickTitles = yield* quick.fetch;
		const slowTitles = yield* Fiber.join(background);
		return [quickTitles, slowTitles] as const;
	});

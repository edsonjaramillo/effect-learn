import { describe, expect, test } from "bun:test";

import { Cause, Duration, Effect, Fiber, Option } from "effect";
import { TestClock } from "effect/testing";

import {
	fastest,
	fetchAll,
	fetchBoth,
	fetchOrNone,
	fetchWithDeadline,
	makeSource,
	makeTracker,
	sequentialBudget,
	startHeartbeat,
	stopHeartbeat,
} from "./challenge.ts";

/** Run a program against a TestClock: `sleep` only completes when the test adjusts time. */
const run = <A, E>(program: Effect.Effect<A, E>) =>
	Effect.runPromise(Effect.provide(program, TestClock.layer()));

describe("13 — Fibers & concurrency", () => {
	test("1. sequentialBudget sums durations", () => {
		const tracker = makeTracker();
		const sources = [
			makeSource(tracker, "a", "1 second"),
			makeSource(tracker, "b", "500 millis"),
			makeSource(tracker, "c", "2 seconds"),
		];
		expect(Duration.toMillis(sequentialBudget(sources))).toBe(3500);
		expect(sequentialBudget([])).toEqual(Duration.zero);
	});

	test("2. fetchAll never runs more than 3 fetches at once", async () => {
		const tracker = makeTracker();
		const sources = Array.from({ length: 7 }, (_, i) => makeSource(tracker, `s${i}`, "1 second"));

		const titles = await run(
			Effect.gen(function* () {
				const fiber = yield* Effect.forkChild(fetchAll(sources));
				// 7 sources, 3 at a time => 3 waves of one second each
				yield* TestClock.adjust("1 second");
				yield* TestClock.adjust("1 second");
				yield* TestClock.adjust("1 second");
				return yield* Fiber.join(fiber);
			}),
		);

		expect(tracker.maxInFlight).toBe(3); // not 1 (sequential), not 7 (unbounded)
		expect(tracker.inFlight).toBe(0);
		expect(titles).toHaveLength(14);
		expect(titles.slice(0, 4)).toEqual(["s0-1", "s0-2", "s1-1", "s1-2"]); // source order kept
	});

	test("3. fastest returns the quicker source and interrupts the slower one", async () => {
		const tracker = makeTracker();
		const slow = makeSource(tracker, "slow", "5 seconds");
		const quick = makeSource(tracker, "quick", "1 second");

		const titles = await run(
			Effect.gen(function* () {
				const fiber = yield* Effect.forkChild(fastest(slow, quick));
				yield* TestClock.adjust("1 second");
				return yield* Fiber.join(fiber);
			}),
		);

		expect(titles).toEqual(["quick-1", "quick-2"]);
		expect(tracker.maxInFlight).toBe(2); // both started…
		expect(tracker.inFlight).toBe(0); // …and the loser was interrupted + cleaned up
	});

	test("4a. fetchWithDeadline fails with a TimeoutError after 2 seconds", async () => {
		const tracker = makeTracker();
		const error = await run(
			Effect.gen(function* () {
				const fiber = yield* Effect.forkChild(
					Effect.flip(fetchWithDeadline(makeSource(tracker, "slow", "10 seconds"))),
				);
				yield* TestClock.adjust("2 seconds");
				return yield* Fiber.join(fiber);
			}),
		);
		expect(Cause.isTimeoutError(error)).toBe(true);
		expect(tracker.inFlight).toBe(0); // the fetch was interrupted
	});

	test("4a. fetchWithDeadline passes through a fast source", async () => {
		const titles = await run(
			Effect.gen(function* () {
				const fiber = yield* Effect.forkChild(
					fetchWithDeadline(makeSource(makeTracker(), "ok", "1 second")),
				);
				yield* TestClock.adjust("1 second");
				return yield* Fiber.join(fiber);
			}),
		);
		expect(titles).toEqual(["ok-1", "ok-2"]);
	});

	test("4b. fetchOrNone gives None on timeout and Some otherwise", async () => {
		const [slow, fast] = await run(
			Effect.gen(function* () {
				const slowFiber = yield* Effect.forkChild(
					fetchOrNone(makeSource(makeTracker(), "slow", "10 seconds")),
				);
				const fastFiber = yield* Effect.forkChild(
					fetchOrNone(makeSource(makeTracker(), "fast", "1 second")),
				);
				yield* TestClock.adjust("2 seconds");
				return [yield* Fiber.join(slowFiber), yield* Fiber.join(fastFiber)] as const;
			}),
		);
		expect(Option.isNone(slow)).toBe(true);
		expect(fast).toEqual(Option.some(["fast-1", "fast-2"]));
	});

	test("5. the heartbeat runs in the background until it is interrupted", async () => {
		const ticks: Array<string> = [];
		await run(
			Effect.gen(function* () {
				const heartbeat = yield* startHeartbeat(ticks);
				expect(ticks).toEqual([]); // returned immediately, nothing ticked yet
				yield* TestClock.adjust("3 seconds");
				expect(ticks).toEqual(["tick", "tick", "tick"]);

				yield* stopHeartbeat(heartbeat);
				yield* TestClock.adjust("10 seconds");
				expect(ticks).toHaveLength(3); // no more ticks after interruption
			}),
		);
	});

	test("6. fetchBoth overlaps the two fetches", async () => {
		const tracker = makeTracker();
		const slow = makeSource(tracker, "slow", "3 seconds");
		const quick = makeSource(tracker, "quick", "1 second");

		const result = await run(
			Effect.gen(function* () {
				const fiber = yield* Effect.forkChild(fetchBoth(slow, quick));
				yield* TestClock.adjust("3 seconds"); // 3s total, not 4s: they ran concurrently
				return yield* Fiber.join(fiber);
			}),
		);

		expect(result).toEqual([
			["quick-1", "quick-2"],
			["slow-1", "slow-2"],
		]);
		expect(tracker.maxInFlight).toBe(2);
	});
});

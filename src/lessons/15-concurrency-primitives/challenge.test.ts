import { describe, expect, test } from "bun:test";

import type { Cause } from "effect";
import { Deferred, Effect, Fiber, Queue, Ref } from "effect";
import { TestClock } from "effect/testing";

import type { Job } from "./challenge.ts";
import {
	makeIdGenerator,
	makeTracker,
	runPool,
	startInBackground,
	tracked,
	withLimit,
	worker,
} from "./challenge.ts";

const jobs = (n: number): ReadonlyArray<Job> =>
	Array.from({ length: n }, (_, i) => ({ id: i + 1, title: `Task ${i + 1}` }));

/** Run a program against a TestClock (no real waiting). */
const run = <A, E>(program: Effect.Effect<A, E>) =>
	Effect.runPromise(Effect.provide(program, TestClock.layer()));

describe("15 — Concurrency primitives", () => {
	test("1. id generator gives unique, gap-free ids under concurrency", async () => {
		const ids = await Effect.runPromise(
			Effect.gen(function* () {
				const gen = yield* makeIdGenerator;
				return yield* Effect.all(
					Array.from({ length: 50 }, () => gen.next),
					{ concurrency: "unbounded" },
				);
			}),
		);
		expect([...ids].toSorted((a, b) => a - b)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
	});

	test("2. startInBackground returns at once and completes the Deferred later", async () => {
		const result = await Effect.runPromise(
			Effect.gen(function* () {
				const gate = yield* Deferred.make<void>();
				const work = Deferred.await(gate).pipe(Effect.as(42));

				const deferred = yield* startInBackground(work);
				expect(yield* Deferred.isDone(deferred)).toBe(false); // work is still blocked

				yield* Deferred.succeed(gate, undefined);
				return yield* Deferred.await(deferred);
			}),
		);
		expect(result).toBe(42);
	});

	test("3. worker handles everything in the queue, then stops when it is ended", async () => {
		const handled: Array<number> = [];
		const completed = await Effect.runPromise(
			Effect.gen(function* () {
				const queue = yield* Queue.bounded<Job, Cause.Done>(10);
				const counter = yield* Ref.make(0);
				yield* Queue.offerAll(queue, jobs(3));
				yield* Queue.end(queue);

				yield* worker(queue, counter, (job) =>
					Effect.sync(() => {
						handled.push(job.id);
					}),
				);
				return yield* Ref.get(counter);
			}),
		);
		expect(handled).toEqual([1, 2, 3]);
		expect(completed).toBe(3);
	});

	test("4. runPool completes every job with at most N concurrent workers", async () => {
		const tracker = makeTracker();
		const handled: Array<number> = [];
		const handle = (job: Job) =>
			tracked(
				tracker,
				Effect.sleep("1 second").pipe(
					Effect.andThen(
						Effect.sync(() => {
							handled.push(job.id);
						}),
					),
				),
			);

		const completed = await run(
			Effect.gen(function* () {
				const fiber = yield* Effect.forkChild(runPool(jobs(6), 3, handle));
				yield* TestClock.adjust("1 second"); // first wave: jobs 1-3
				yield* TestClock.adjust("1 second"); // second wave: jobs 4-6
				return yield* Fiber.join(fiber);
			}),
		);

		expect(completed).toBe(6);
		expect([...handled].toSorted((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
		expect(tracker.maxInFlight).toBe(3); // 3 workers => 3 at a time, not 6
	});

	test("4. runPool with a single worker is sequential", async () => {
		const tracker = makeTracker();
		const completed = await run(
			Effect.gen(function* () {
				const fiber = yield* Effect.forkChild(
					runPool(jobs(3), 1, () => tracked(tracker, Effect.sleep("1 second"))),
				);
				yield* TestClock.adjust("3 seconds");
				return yield* Fiber.join(fiber);
			}),
		);
		expect(completed).toBe(3);
		expect(tracker.maxInFlight).toBe(1);
	});

	test("4. runPool with no jobs finishes immediately", async () => {
		expect(await run(runPool([], 2, () => Effect.void))).toBe(0);
	});

	test("5. withLimit never lets more than `permits` effects run at once", async () => {
		const tracker = makeTracker();
		const effects = Array.from({ length: 6 }, (_, i) =>
			tracked(tracker, Effect.sleep("1 second").pipe(Effect.as(i))),
		);

		const results = await run(
			Effect.gen(function* () {
				const fiber = yield* Effect.forkChild(withLimit(2, effects));
				yield* TestClock.adjust("1 second");
				yield* TestClock.adjust("1 second");
				yield* TestClock.adjust("1 second");
				return yield* Fiber.join(fiber);
			}),
		);

		expect(results).toEqual([0, 1, 2, 3, 4, 5]);
		expect(tracker.maxInFlight).toBe(2);
	});
});

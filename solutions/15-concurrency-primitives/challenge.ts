import type { Cause } from "effect";
import { Deferred, Effect, Fiber, Queue, Ref, Semaphore } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export interface Job {
	readonly id: number;
	readonly title: string;
}

/** Counts how many handlers run at the same time. */
export interface Tracker {
	inFlight: number;
	maxInFlight: number;
}

export const makeTracker = (): Tracker => ({ inFlight: 0, maxInFlight: 0 });

/** Wrap an effect so the tracker sees it as "in flight" while it runs. */
export const tracked = <A, E, R>(
	tracker: Tracker,
	effect: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> =>
	Effect.sync(() => {
		tracker.inFlight += 1;
		tracker.maxInFlight = Math.max(tracker.maxInFlight, tracker.inFlight);
	}).pipe(
		Effect.andThen(effect),
		Effect.ensuring(
			Effect.sync(() => {
				tracker.inFlight -= 1;
			}),
		),
	);

// ---------------------------------------------------------------------------
// 1. Ref: a safe shared counter
// ---------------------------------------------------------------------------
// Return an id generator: every run of `next` returns 1, 2, 3, … even when
// many fibers call it at the same time. Use `Ref.modify` (or `Ref.updateAndGet`)
// — never get-then-set, which would be a race condition.

export const makeIdGenerator: Effect.Effect<{ readonly next: Effect.Effect<number> }> = Effect.gen(
	function* () {
		const ref = yield* Ref.make(0);
		return { next: Ref.updateAndGet(ref, (n) => n + 1) };
	},
);

// ---------------------------------------------------------------------------
// 2. Deferred: a one-shot promise you can complete from anywhere
// ---------------------------------------------------------------------------
// Start `work` in a background fiber and immediately return a `Deferred` that
// is completed with the result once `work` finishes.

export const startInBackground = <A>(work: Effect.Effect<A>): Effect.Effect<Deferred.Deferred<A>> =>
	Effect.gen(function* () {
		const result = yield* Deferred.make<A>();
		yield* Effect.forkChild(Effect.flatMap(work, (a) => Deferred.succeed(result, a)));
		return result;
	});

// ---------------------------------------------------------------------------
// 3. Queue: one worker
// ---------------------------------------------------------------------------
// Take jobs from `queue` one by one: run `handle(job)`, then add 1 to
// `completed`. Stop cleanly when the queue has been ended (`Queue.end` makes
// `Queue.take` fail with `Cause.Done`, tagged "Done").

export const worker = (
	queue: Queue.Queue<Job, Cause.Done>,
	completed: Ref.Ref<number>,
	handle: (job: Job) => Effect.Effect<void>,
): Effect.Effect<void> =>
	Queue.take(queue).pipe(
		Effect.flatMap((job) => handle(job)),
		Effect.andThen(Ref.update(completed, (n) => n + 1)),
		Effect.forever,
		Effect.catchTag("Done", () => Effect.void),
	);

// ---------------------------------------------------------------------------
// 4. A worker pool: Queue + Ref + Deferred + fibers
// ---------------------------------------------------------------------------
// - create a bounded queue (capacity 2) and a `completed` Ref counter
// - fork `workers` workers (task 3)
// - fork a "supervisor" that waits for every worker and then completes an
//   `allDone` Deferred
// - offer every job (the bounded queue applies back-pressure), then end the queue
// - await `allDone` and return the final value of `completed`

export const runPool = (
	jobs: ReadonlyArray<Job>,
	workers: number,
	handle: (job: Job) => Effect.Effect<void>,
): Effect.Effect<number> =>
	Effect.gen(function* () {
		const queue = yield* Queue.bounded<Job, Cause.Done>(2);
		const completed = yield* Ref.make(0);
		const allDone = yield* Deferred.make<void>();

		const fibers = yield* Effect.forEach(Array.from({ length: workers }), () =>
			Effect.forkChild(worker(queue, completed, handle)),
		);
		yield* Effect.forkChild(
			Fiber.joinAll(fibers).pipe(Effect.andThen(Deferred.succeed(allDone, undefined))),
		);

		yield* Effect.forEach(jobs, (job) => Queue.offer(queue, job), { discard: true });
		yield* Queue.end(queue);

		yield* Deferred.await(allDone);
		return yield* Ref.get(completed);
	});

// ---------------------------------------------------------------------------
// 5. Semaphore: limit a critical section
// ---------------------------------------------------------------------------
// Run all `effects` at the same time (unbounded concurrency), but let at most
// `permits` of them be inside at once. Results keep the input order.

export const withLimit = <A>(
	permits: number,
	effects: ReadonlyArray<Effect.Effect<A>>,
): Effect.Effect<ReadonlyArray<A>> =>
	Effect.gen(function* () {
		const semaphore = yield* Semaphore.make(permits);
		return yield* Effect.forEach(effects, (effect) => semaphore.withPermits(1)(effect), {
			concurrency: "unbounded",
		});
	});

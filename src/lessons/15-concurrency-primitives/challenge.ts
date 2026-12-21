import type { Cause } from "effect";
import type { Deferred, Queue, Ref } from "effect";
import { Effect } from "effect";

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

export const makeIdGenerator: Effect.Effect<{ readonly next: Effect.Effect<number> }> =
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 2. Deferred: a one-shot promise you can complete from anywhere
// ---------------------------------------------------------------------------
// Start `work` in a background fiber and immediately return a `Deferred` that
// is completed with the result once `work` finishes.

export const startInBackground = <A>(
	_work: Effect.Effect<A>,
): Effect.Effect<Deferred.Deferred<A>> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 3. Queue: one worker
// ---------------------------------------------------------------------------
// Take jobs from `queue` one by one: run `handle(job)`, then add 1 to
// `completed`. Stop cleanly when the queue has been ended (`Queue.end` makes
// `Queue.take` fail with `Cause.Done`, tagged "Done").

export const worker = (
	_queue: Queue.Queue<Job, Cause.Done>,
	_completed: Ref.Ref<number>,
	_handle: (job: Job) => Effect.Effect<void>,
): Effect.Effect<void> => Effect.die("TODO");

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
	_jobs: ReadonlyArray<Job>,
	_workers: number,
	_handle: (job: Job) => Effect.Effect<void>,
): Effect.Effect<number> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 5. Semaphore: limit a critical section
// ---------------------------------------------------------------------------
// Run all `effects` at the same time (unbounded concurrency), but let at most
// `permits` of them be inside at once. Results keep the input order.

export const withLimit = <A>(
	_permits: number,
	_effects: ReadonlyArray<Effect.Effect<A>>,
): Effect.Effect<ReadonlyArray<A>> => Effect.die("TODO");

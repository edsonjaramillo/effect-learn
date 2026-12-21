import type { Duration } from "effect";
import { Clock, Data, Effect, Schedule } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export interface Task {
	readonly id: number;
	readonly title: string;
}

/** Transient: worth retrying. */
export class NetworkError extends Data.TaggedError("NetworkError")<{
	readonly attempt: number;
}> {}

/** Permanent: retrying will never help. */
export class Unauthorized extends Data.TaggedError("Unauthorized")<{
	readonly reason: string;
}> {}

export type ApiError = NetworkError | Unauthorized;

/**
 * A flaky API client. The first `failuresBeforeSuccess` calls fail with
 * `failure` (default: a `NetworkError`), later calls succeed.
 * `attempts` lists the clock time (ms) of every call, so tests can check
 * both HOW OFTEN and WHEN you called it.
 */
export const makeFlakyClient = (
	failuresBeforeSuccess: number,
	failure: (attempt: number) => ApiError = (attempt) => new NetworkError({ attempt }),
) => {
	const attempts: Array<number> = [];
	const getTask: Effect.Effect<Task, ApiError> = Effect.gen(function* () {
		attempts.push(yield* Clock.currentTimeMillis);
		const attempt = attempts.length;
		if (attempt <= failuresBeforeSuccess) {
			return yield* failure(attempt);
		}
		return { id: 1, title: "Write lesson 14" };
	});
	return { getTask, attempts };
};

export type JobStatus = "pending" | "done";

/** A job that reports "done" from its `doneOnCall`-th poll on. */
export const makeJobEndpoint = (doneOnCall: number) => {
	const polls: Array<number> = [];
	const status: Effect.Effect<JobStatus> = Effect.gen(function* () {
		polls.push(yield* Clock.currentTimeMillis);
		return polls.length >= doneOnCall ? "done" : "pending";
	});
	return { status, polls };
};

// ---------------------------------------------------------------------------
// 1. The simplest retry
// ---------------------------------------------------------------------------
// Retry `effect` up to 3 times (so at most 4 runs in total), no delay.

export const retryThrice = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
	Effect.retry(effect, { times: 3 });

// ---------------------------------------------------------------------------
// 2. Build a schedule
// ---------------------------------------------------------------------------
// Exponential backoff starting at 100ms (100, 200, 400, 800 …) that gives up
// after 4 recurrences. With the first run that makes at most 5 tries in total.

export const backoff: Schedule.Schedule<Duration.Duration> = Schedule.exponential(
	"100 millis",
).pipe(Schedule.upTo({ times: 4 }));

// ---------------------------------------------------------------------------
// 3. A resilient client call
// ---------------------------------------------------------------------------
// Call `getTask`, retrying with `backoff`, but ONLY for `NetworkError`.
// `Unauthorized` must fail immediately (one attempt).

export const getTaskResilient = (
	getTask: Effect.Effect<Task, ApiError>,
): Effect.Effect<Task, ApiError> =>
	Effect.retry(getTask, {
		schedule: backoff,
		while: (error) => error._tag === "NetworkError",
	});

// ---------------------------------------------------------------------------
// 4. Poll until a condition holds: Effect.repeat
// ---------------------------------------------------------------------------
// Poll `status` once a second until it reports "done". Return the final status.

export const pollUntilDone = (status: Effect.Effect<JobStatus>): Effect.Effect<JobStatus> =>
	Effect.repeat(status, {
		schedule: Schedule.spaced("1 second"),
		until: (current) => current === "done",
	});

// ---------------------------------------------------------------------------
// 5. Repeat a fixed number of times
// ---------------------------------------------------------------------------
// Poll `status` — no delay — but give up after 2 extra polls (3 in total),
// even if the job is still pending. Return the last status seen.

export const pollAtMostThrice = (status: Effect.Effect<JobStatus>): Effect.Effect<JobStatus> =>
	Effect.repeat(status, {
		times: 2,
		until: (current) => current === "done",
	});

import { Cause, Data, Effect, Exit } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export interface Task {
	readonly id: number;
	readonly title: string;
	readonly done: boolean;
}

export class InvalidJson extends Data.TaggedError("InvalidJson")<{
	readonly input: string;
	readonly cause: unknown;
}> {}

export class FetchFailed extends Data.TaggedError("FetchFailed")<{
	readonly id: number;
	readonly cause: unknown;
}> {}

/** A Promise-based API that may reject (network down, 500, ...). */
export type TaskApi = (id: number) => Promise<Task>;

// ---------------------------------------------------------------------------
// 1. Effect.try: wrap code that can throw
// ---------------------------------------------------------------------------

/** `JSON.parse` the text. A throw becomes `InvalidJson` (keep `input` and the thrown `cause`). */
export const parseJson = (_text: string): Effect.Effect<unknown, InvalidJson> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 2. Effect.tryPromise: wrap a Promise that can reject
// ---------------------------------------------------------------------------

/** Call `api(id)`. A rejection becomes `FetchFailed` (keep `id` and `cause`). Lazy! */
export const fetchTask = (_api: TaskApi, _id: number): Effect.Effect<Task, FetchFailed> =>
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 3. Defects: bugs are not part of E
// ---------------------------------------------------------------------------

/**
 * Next status in the workflow: "todo" -> "doing" -> "done".
 * Any other string is a programmer error (a bug): die with an `Error` whose message
 * is `Unknown status: <status>`. The type stays `Effect<"doing" | "done">`.
 */
export const advance = (_status: string): Effect.Effect<"doing" | "done"> => Effect.die("TODO");

/**
 * The bundled default config is valid JSON by construction. If parsing fails
 * it is a bug, not something callers can handle: remove `InvalidJson` from `E`
 * by turning it into a defect.
 */
export const loadBundledConfig = (_text: string): Effect.Effect<unknown> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 4. Inspecting an Exit
// ---------------------------------------------------------------------------

/**
 * Describe how a fetch finished:
 *  - success            -> `ok:<title>`
 *  - expected error     -> `error:<_tag>`
 *  - defect (a die)     -> `defect:<message>`   (the defect is an `Error`)
 *  - interrupt         -> `interrupted`
 *  - cause with no reasons at all -> `empty`
 * If the cause has several reasons, describe the first one.
 * Use `Exit.match` and the `reasons` of the Cause.
 */
export const describeExit = (_exit: Exit.Exit<Task, FetchFailed>): string => {
	throw new Error("TODO");
};

/** Run the effect with `Effect.runPromiseExit` (it never rejects) and describe the result. */
export const runAndDescribe = (_effect: Effect.Effect<Task, FetchFailed>): Promise<string> =>
	Promise.reject(new Error("TODO"));

// ---------------------------------------------------------------------------
// 5. Recovering at the boundary: catchCause and catchDefect
// ---------------------------------------------------------------------------

/**
 * Recover from defects ONLY: a die becomes the fallback `-1`.
 * Expected failures must still fail.
 */
export const defectToMinusOne = (
	_effect: Effect.Effect<number, string>,
): Effect.Effect<number, string> => Effect.die("TODO");

/**
 * Recover from EVERYTHING (expected errors and defects). On success, the number
 * converted with `String`. On failure, succeed with
 * `recovered: ${String(Cause.squash(cause))}`. `Cause.squash` picks the most relevant
 * error or defect from the cause.
 */
export const recoverAnything = (_effect: Effect.Effect<number, string>): Effect.Effect<string> =>
	Effect.die("TODO");

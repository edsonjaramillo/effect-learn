import { Cause, Data, Effect, Exit, Schema } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export interface Task {
	readonly id: number;
	readonly title: string;
	readonly done: boolean;
}

export class NotFound extends Schema.TaggedError<NotFound, { readonly brand: unique symbol }>()(
	"NotFound",
	{ id: Schema.String },
) {}

export class InvalidJson extends Schema.TaggedError<
	InvalidJson,
	{ readonly brand: unique symbol }
>()("InvalidJson", {
	input: Schema.String,
	cause: Schema.Unknown,
}) {}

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
export const parseJson = (text: string): Effect.Effect<unknown, InvalidJson> =>
	Effect.try({
		try: () => JSON.parse(text) as unknown,
		catch: (cause) => new InvalidJson({ input: text, cause }),
	});

// ---------------------------------------------------------------------------
// 2. Effect.tryPromise: wrap a Promise that can reject
// ---------------------------------------------------------------------------

/** Call `api(id)`. A rejection becomes `FetchFailed` (keep `id` and `cause`). Lazy! */
export const fetchTask = (api: TaskApi, id: number): Effect.Effect<Task, FetchFailed> =>
	Effect.tryPromise({
		try: () => api(id),
		catch: (cause) => new FetchFailed({ id, cause }),
	});

// ---------------------------------------------------------------------------
// 3. Defects: bugs are not part of E
// ---------------------------------------------------------------------------

/**
 * Next status in the workflow: "todo" -> "doing" -> "done".
 * Any other string is a programmer error (a bug): die with an `Error` whose message
 * is `Unknown status: <status>`. The type stays `Effect<"doing" | "done">`.
 */
export const advance = (status: string) => {
	if (status === "todo") {
		return Effect.succeed("doing");
	}
	if (status === "doing") {
		return Effect.succeed("done");
	}
	return Effect.die(new Error(`Unknown status: ${status}`));
};

/**
 * The bundled default config is valid JSON by construction. If parsing fails
 * it is a bug, not something callers can handle: remove `InvalidJson` from `E`
 * by turning it into a defect.
 */
export const loadBundledConfig = (text: string): Effect.Effect<unknown> =>
	parseJson(text).pipe(Effect.orDie);

// ---------------------------------------------------------------------------
// 4. Inspecting an Exit
// ---------------------------------------------------------------------------

/**
 * Describe how a fetch finished:
 *  - success            -> `ok:<title>`
 *  - expected error     -> `error:<_tag>`
 *  - defect (a die)     -> `defect:<message>`   (the defect is an `Error`)
 * If the cause has several reasons, describe the first one.
 * Use `Exit.match` and the `reasons` of the Cause.
 */
export const describeExit = (exit: Exit.Exit<Task, FetchFailed>): string =>
	Exit.match(exit, {
		onSuccess: (task) => `ok:${task.title}`,
		onFailure: (cause) => {
			const reason = cause.reasons[0];
			if (reason === undefined) {
				return "empty";
			}
			if (Cause.isFailReason(reason)) {
				return `error:${reason.error._tag}`;
			}
			if (Cause.isDieReason(reason)) {
				return `defect:${reason.defect instanceof Error ? reason.defect.message : String(reason.defect)}`;
			}
			return "interrupted";
		},
	});

/** Run the effect with `Effect.runPromiseExit` (it never rejects) and describe the result. */
export const runAndDescribe = async (effect: Effect.Effect<Task, FetchFailed>): Promise<string> => {
	const exit = await Effect.runPromiseExit(effect);
	return describeExit(exit);
};

// ---------------------------------------------------------------------------
// 5. Recovering at the boundary: catchCause and catchDefect
// ---------------------------------------------------------------------------

/**
 * Recover from defects ONLY: a die becomes the fallback `-1`.
 * Expected failures must still fail.
 */
export const defectToMinusOne = (
	effect: Effect.Effect<number, string>,
): Effect.Effect<number, string> => effect.pipe(Effect.catchDefect(() => Effect.succeed(-1)));

/**
 * Recover from EVERYTHING (expected errors and defects): succeed with
 * `recovered: ${String(Cause.squash(cause))}`. `Cause.squash` picks the most relevant
 * error or defect from the cause.
 */
export const recoverAnything = (effect: Effect.Effect<number, string>): Effect.Effect<string> =>
	effect.pipe(
		Effect.map(String),
		Effect.catchCause((cause) => Effect.succeed(`recovered: ${String(Cause.squash(cause))}`)),
	);

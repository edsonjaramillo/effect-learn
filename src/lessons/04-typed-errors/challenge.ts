// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

import { Context, Data, Effect, Layer } from "effect";

export interface Task {
	readonly id: number;
	readonly title: string;
	readonly done: boolean;
}

export class EmptyTitle extends Data.TaggedError("EmptyTitle") {}

export class TitleTooLong extends Data.TaggedError("TitleTooLong")<{
	readonly max: number;
	readonly length: number;
}> {}

export class DuplicateTitle extends Data.TaggedError("DuplicateTitle")<{
	readonly title: string;
}> {}

export const MAX_TITLE = 20;

// ---------------------------------------------------------------------------
// 1. Define your own tagged error
// ---------------------------------------------------------------------------

/** Fix the tag: it must be "TaskNotFound". The class has a readonly `id: number` field. */
export class TaskNotFound extends Data.TaggedError("TODO")<{
	readonly id: number;
}> {}

// ---------------------------------------------------------------------------
// 2. Fail with yieldable errors
// ---------------------------------------------------------------------------

/**
 * Trim the title. Then fail with:
 *  - `EmptyTitle` when blank
 *  - `TitleTooLong` (max = MAX_TITLE, length = trimmed length) when longer than MAX_TITLE
 *  - `DuplicateTitle` when `existing` already contains it
 * Otherwise succeed with the trimmed title.
 * Use `return yield* new SomeError(...)` inside `Effect.gen`.
 */
export const validateTitle = (
	raw: string,
	existing: ReadonlyArray<string>,
): Effect.Effect<string, EmptyTitle | TitleTooLong | DuplicateTitle> => Effect.die("TODO");

/** Find a task by id, or fail with `TaskNotFound`. */
export const findTask = (
	id: number,
	tasks: ReadonlyArray<Task>,
): Effect.Effect<Task, TaskNotFound> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 3. catchTag: handle ONE error, leave the others in the type
// ---------------------------------------------------------------------------

/** A blank title becomes "Untitled". The other two errors must still fail. */
export const validateOrUntitled = (
	raw: string,
	existing: ReadonlyArray<string>,
): Effect.Effect<string, TitleTooLong | DuplicateTitle> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 4. catchTags: handle several at once
// ---------------------------------------------------------------------------

/**
 * Turn every failure into a user-facing success message:
 *  - EmptyTitle      -> "Please type a title"
 *  - TitleTooLong    -> `Title is ${length} chars, max is ${max}`
 *  - DuplicateTitle  -> `"${title}" already exists`
 * A valid title succeeds with the title itself. The error channel becomes `never`.
 */
export const validateOrMessage = (
	raw: string,
	existing: ReadonlyArray<string>,
): Effect.Effect<string> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 5. mapError: translate errors at a boundary
// ---------------------------------------------------------------------------

export interface ApiError {
	readonly status: number;
	readonly message: string;
}

/**
 * Same validation, but the error channel becomes `ApiError`:
 * DuplicateTitle -> status 409, everything else -> status 400.
 * `message` is the error's `_tag`.
 */
export const validateForApi = (
	raw: string,
	existing: ReadonlyArray<string>,
): Effect.Effect<string, ApiError> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 6. Effect.catch, orElseSucceed and isSuccess
// ---------------------------------------------------------------------------

/**
 * Recover from *any* error with `Effect.catch`: succeed with `invalid:<_tag>`
 * (for example `invalid:EmptyTitle`). The error channel becomes `never`.
 */
export const validateOrTag = (
	raw: string,
	existing: ReadonlyArray<string>,
): Effect.Effect<string> => Effect.die("TODO");

/** When you do not care which error it was: fall back to "Untitled" with `Effect.orElseSucceed`. */
export const validateOrFallback = (
	raw: string,
	existing: ReadonlyArray<string>,
): Effect.Effect<string> => Effect.die("TODO");

/** Succeed with `true` if the title is valid, `false` otherwise (hint: `Effect.isSuccess`). */
export const isValidTitle = (
	raw: string,
	existing: ReadonlyArray<string>,
): Effect.Effect<boolean> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 7. The challenge: create a task, handle each error differently
// ---------------------------------------------------------------------------

/**
 * Validate the title and build the task (id = tasks.length + 1).
 *  - EmptyTitle     -> recover: use the title "Untitled"
 *  - TitleTooLong   -> recover: truncate to MAX_TITLE characters
 *                      (you only know the length, so use `raw.trim().slice(0, MAX_TITLE)`)
 *  - DuplicateTitle -> do NOT handle: it must remain in the error channel
 * Result type: `Effect<Task, DuplicateTitle>`.
 */
export const createTask = (
	raw: string,
	tasks: ReadonlyArray<Task>,
): Effect.Effect<Task, DuplicateTitle> => Effect.die("TODO");

export class Hello extends Context.Service<Hello>()(
	"effect-learn/lessons/04-typed-errors/challenge/Hello",
	{
		make: Effect.gen(function* () {
			return {};
		}),
	},
) {}

export const HelloLayer = Layer.effect(Hello, Hello.make);

import { Data, Effect } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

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

/** Tag: "TaskNotFound", with a readonly `id: number` field. */
export class TaskNotFound extends Data.TaggedError("TaskNotFound")<{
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
export const validateTitle = (raw: string, existing: ReadonlyArray<string>) =>
	Effect.gen(function* () {
		const title = raw.trim();
		if (title === "") {
			return yield* new EmptyTitle();
		}
		if (title.length > MAX_TITLE) {
			return yield* new TitleTooLong({ max: MAX_TITLE, length: title.length });
		}
		if (existing.includes(title)) {
			return yield* new DuplicateTitle({ title });
		}
		return title;
	});

/** Find a task by id, or fail with `TaskNotFound`. */
export const findTask = (
	id: number,
	tasks: ReadonlyArray<Task>,
): Effect.Effect<Task, TaskNotFound> =>
	Effect.gen(function* () {
		const task = tasks.find((t) => t.id === id);
		if (task === undefined) {
			return yield* new TaskNotFound({ id });
		}
		return task;
	});

// ---------------------------------------------------------------------------
// 3. catchTag: handle ONE error, leave the others in the type
// ---------------------------------------------------------------------------

/** A blank title becomes "Untitled". The other two errors must still fail. */
export const validateOrUntitled = (
	raw: string,
	existing: ReadonlyArray<string>,
): Effect.Effect<string, TitleTooLong | DuplicateTitle> =>
	validateTitle(raw, existing).pipe(
		Effect.catchTag("EmptyTitle", () => Effect.succeed("Untitled")),
	);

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
): Effect.Effect<string> =>
	validateTitle(raw, existing).pipe(
		Effect.catchTags({
			EmptyTitle: () => Effect.succeed("Please type a title"),
			TitleTooLong: (e) => Effect.succeed(`Title is ${e.length} chars, max is ${e.max}`),
			DuplicateTitle: (e) => Effect.succeed(`"${e.title}" already exists`),
		}),
	);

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
): Effect.Effect<string, ApiError> =>
	validateTitle(raw, existing).pipe(
		Effect.mapError((e): ApiError => ({
			status: e._tag === "DuplicateTitle" ? 409 : 400,
			message: e._tag,
		})),
	);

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
): Effect.Effect<string> =>
	validateTitle(raw, existing).pipe(
		Effect.catch((error) => Effect.succeed(`invalid:${error._tag}`)),
	);

/** When you do not care which error it was: fall back to "Untitled" with `Effect.orElseSucceed`. */
export const validateOrFallback = (
	raw: string,
	existing: ReadonlyArray<string>,
): Effect.Effect<string> =>
	validateTitle(raw, existing).pipe(Effect.orElseSucceed(() => "Untitled"));

/** Succeed with `true` if the title is valid, `false` otherwise (hint: `Effect.isSuccess`). */
export const isValidTitle = (
	raw: string,
	existing: ReadonlyArray<string>,
): Effect.Effect<boolean> => Effect.isSuccess(validateTitle(raw, existing));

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
): Effect.Effect<Task, DuplicateTitle> =>
	validateTitle(
		raw,
		tasks.map((t) => t.title),
	).pipe(
		Effect.catchTags({
			EmptyTitle: () => Effect.succeed("Untitled"),
			TitleTooLong: () => Effect.succeed(raw.trim().slice(0, MAX_TITLE)),
		}),
		Effect.map((title): Task => ({ id: tasks.length + 1, title, done: false })),
	);

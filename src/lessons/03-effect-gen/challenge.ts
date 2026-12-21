import { Effect } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export interface Task {
	readonly id: number;
	readonly title: string;
	readonly done: boolean;
}

export interface NotFound {
	readonly reason: "not-found";
	readonly id: number;
}

export interface Deps {
	/** Yields a fresh id every time it runs. */
	readonly nextId: Effect.Effect<number>;
	/** Writes a line to some log. */
	readonly log: (message: string) => Effect.Effect<void>;
	/** Looks a task up by id. */
	readonly findTask: (id: number) => Effect.Effect<Task, NotFound>;
}

/** The async/await version, for comparison. Note: its signature says nothing about errors. */
export const createTaskAsync = async (
	raw: string,
	deps: { nextId: () => Promise<number>; log: (m: string) => Promise<void> },
): Promise<Task> => {
	const title = raw.trim();
	if (title === "") {
		throw new Error("Title cannot be empty");
	}
	const id = await deps.nextId();
	const task = { id, title, done: false };
	await deps.log(`created #${task.id}`);
	return task;
};

// ---------------------------------------------------------------------------
// 1. Rewrite the lesson-02 pipeline with Effect.gen
// ---------------------------------------------------------------------------

/** trim -> fail "Title cannot be empty" if blank (early exit) -> id -> build -> log `created #<id>` -> Task */
export const createTask = (_raw: string, _deps: Deps): Effect.Effect<Task, string> =>
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 2. More control flow: several rules, early exits
// ---------------------------------------------------------------------------

/**
 * Trim the title, then fail with:
 *  - "Title cannot be empty" if blank
 *  - "Title too long" if longer than 20 characters
 * otherwise succeed with the trimmed title. Use `if` + `return yield* Effect.fail(...)`.
 */
export const validateTitle = (_raw: string): Effect.Effect<string, string> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 3. Loops: create many tasks, one after another
// ---------------------------------------------------------------------------

/**
 * Create a task for every raw title, **in order**, using a `for...of` loop and
 * `createTask`. Stop at the first failure (later inputs must not be touched).
 */
export const createMany = (
	_raws: ReadonlyArray<string>,
	_deps: Deps,
): Effect.Effect<ReadonlyArray<Task>, string> => Effect.die("TODO");

/**
 * Keep asking `deps.nextId` until it returns an id that is NOT in `taken`.
 * Use a `while` loop.
 */
export const freshId = (_taken: ReadonlySet<number>, _deps: Deps): Effect.Effect<number> =>
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 4. Several kinds of error in one generator
// ---------------------------------------------------------------------------

/**
 * Find the task (may fail with NotFound), validate the new title with
 * `validateTitle` (may fail with string), log `renamed #<id>`, and return the updated task.
 * Once it works, delete the explicit return type and let TypeScript infer it from the
 * generator: the tests check what gets inferred.
 */
export const renameTask = (
	_id: number,
	_raw: string,
	_deps: Deps,
): Effect.Effect<Task, string | NotFound> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 5. Type-level: what did the generator infer?
// ---------------------------------------------------------------------------

export type RenameE = Effect.Error<ReturnType<typeof renameTask>>;
export type RenameA = Effect.Success<ReturnType<typeof renameTask>>;

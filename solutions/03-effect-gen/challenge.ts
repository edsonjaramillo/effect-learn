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
export const createTask = (raw: string, deps: Deps): Effect.Effect<Task, string> =>
	Effect.gen(function* () {
		const title = raw.trim();
		if (title === "") {
			return yield* Effect.fail("Title cannot be empty");
		}
		const id = yield* deps.nextId;
		const task: Task = { id, title, done: false };
		yield* deps.log(`created #${task.id}`);
		return task;
	});

// ---------------------------------------------------------------------------
// 2. More control flow: several rules, early exits
// ---------------------------------------------------------------------------

/**
 * Trim the title, then fail with:
 *  - "Title cannot be empty" if blank
 *  - "Title too long" if longer than 20 characters
 * otherwise succeed with the trimmed title. Use `if` + `return yield* Effect.fail(...)`.
 */
export const validateTitle = (raw: string): Effect.Effect<string, string> =>
	Effect.gen(function* () {
		const title = raw.trim();
		if (title === "") {
			return yield* Effect.fail("Title cannot be empty");
		}
		if (title.length > 20) {
			return yield* Effect.fail("Title too long");
		}
		return title;
	});

// ---------------------------------------------------------------------------
// 3. Loops: create many tasks, one after another
// ---------------------------------------------------------------------------

/**
 * Create a task for every raw title, **in order**, using a `for...of` loop and
 * `createTask`. Stop at the first failure (later inputs must not be touched).
 */
export const createMany = (
	raws: ReadonlyArray<string>,
	deps: Deps,
): Effect.Effect<ReadonlyArray<Task>, string> =>
	Effect.gen(function* () {
		const tasks: Array<Task> = [];
		for (const raw of raws) {
			const task = yield* createTask(raw, deps);
			tasks.push(task);
		}
		return tasks;
	});

/**
 * Keep asking `deps.nextId` until it returns an id that is NOT in `taken`.
 * Use a `while` loop.
 */
export const freshId = (taken: ReadonlySet<number>, deps: Deps): Effect.Effect<number> =>
	Effect.gen(function* () {
		let id = yield* deps.nextId;
		while (taken.has(id)) {
			id = yield* deps.nextId;
		}
		return id;
	});

// ---------------------------------------------------------------------------
// 4. Several kinds of error in one generator
// ---------------------------------------------------------------------------

/**
 * Find the task (may fail with NotFound), validate the new title with
 * `validateTitle` (may fail with string), log `renamed #<id>`, and return the updated task.
 * Do not write the return type: let it be inferred, the tests check it.
 */
export const renameTask = (id: number, raw: string, deps: Deps) =>
	Effect.gen(function* () {
		const task = yield* deps.findTask(id);
		const title = yield* validateTitle(raw);
		yield* deps.log(`renamed #${task.id}`);
		return { ...task, title };
	});

// ---------------------------------------------------------------------------
// 5. Type-level: what did the generator infer?
// ---------------------------------------------------------------------------

export type RenameE = Effect.Error<ReturnType<typeof renameTask>>;
export type RenameA = Effect.Success<ReturnType<typeof renameTask>>;

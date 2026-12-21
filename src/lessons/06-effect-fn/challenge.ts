import { Effect } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export interface Task {
	readonly id: number;
	readonly title: string;
	readonly done: boolean;
}

export interface Deps {
	/** Yields a fresh id every time it runs. */
	readonly nextId: Effect.Effect<number>;
}

/**
 * The "before" picture: a plain function returning `Effect.gen`.
 * It works, but it has no name in traces and allocates a new generator closure per call.
 */
export const createTaskPlain = (title: string, deps: Deps): Effect.Effect<Task, string> =>
	Effect.gen(function* () {
		const trimmed = title.trim();
		if (trimmed === "") {
			return yield* Effect.fail("Title cannot be empty");
		}
		const id = yield* deps.nextId;
		return { id, title: trimmed, done: false };
	});

// ---------------------------------------------------------------------------
// 1. Effect.fn: a named, traced function
// ---------------------------------------------------------------------------

/**
 * Same as `createTaskPlain`, but defined with `Effect.fn("createTask")(function* …)`
 * (annotate the return type: `function* (…): Effect.fn.Return<Task, string>`)
 * and with an extra step: `Effect.logInfo` the message `created task <id>` before returning.
 */
// TODO: replace this plain version (it has no name, no log):
export const createTask = (title: string, deps: Deps): Effect.Effect<Task, string> =>
	createTaskPlain(title, deps);

// ---------------------------------------------------------------------------
// 2. Logging levels
// ---------------------------------------------------------------------------

/**
 * Mark the task as done.
 *  - If it is already done: `Effect.logWarning` the message `task <id> is already done`
 *    and return the task unchanged.
 *  - Otherwise `Effect.logInfo` the message `completed task <id>` and return the updated task.
 * Make it a named function: `Effect.fn("completeTask")`.
 */
export const completeTask = (_task: Task): Effect.Effect<Task> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 3. Extra pipeable arguments + annotateLogs
// ---------------------------------------------------------------------------

/**
 * Create a task for each title; blank titles are skipped with a `logWarning`
 * (`skipping blank title`) instead of failing. Finish with `logInfo` `imported <n> tasks`.
 * Every log line of the call must carry the annotation `source = "import"`: pass
 * `Effect.annotateLogs("source", "import")` as an extra argument after the generator.
 * Use `createTask` from section 1.
 */
export const importTitles = (
	_titles: ReadonlyArray<string>,
	_deps: Deps,
): Effect.Effect<ReadonlyArray<Task>, string> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 4. Effect.withSpan
// ---------------------------------------------------------------------------

/**
 * Run `load` inside a span named "loadTitle" with the attribute `source: "api"`.
 * (Spans are what tracing tools show; here the test peeks at the current span.)
 */
export const loadTitle = (_load: Effect.Effect<string>): Effect.Effect<string> =>
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 5. Effect.fnUntraced
// ---------------------------------------------------------------------------

/**
 * Count the open (not done) tasks. Tiny, hot, nothing to trace: define it with
 * `Effect.fnUntraced(function* …)` and log (debug) `counting`.
 */
export const countOpen = (_tasks: ReadonlyArray<Task>): Effect.Effect<number> => Effect.die("TODO");

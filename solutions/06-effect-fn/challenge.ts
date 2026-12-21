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
 * and with an extra step: `Effect.logInfo` the message `created task <id>` before returning.
 */
export const createTask = Effect.fn("createTask")(function* (title: string, deps: Deps) {
	const trimmed = title.trim();
	if (trimmed === "") {
		return yield* Effect.fail("Title cannot be empty");
	}
	const id = yield* deps.nextId;
	yield* Effect.logInfo(`created task ${id}`);
	const task: Task = { id, title: trimmed, done: false };
	return task;
});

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
export const completeTask = Effect.fn("completeTask")(function* (task: Task) {
	if (task.done) {
		yield* Effect.logWarning(`task ${task.id} is already done`);
		return task;
	}
	yield* Effect.logInfo(`completed task ${task.id}`);
	return { ...task, done: true };
});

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
export const importTitles = Effect.fn("importTitles")(
	function* (titles: ReadonlyArray<string>, deps: Deps) {
		const tasks: Array<Task> = [];
		for (const title of titles) {
			if (title.trim() === "") {
				yield* Effect.logWarning("skipping blank title");
				continue;
			}
			const task = yield* createTask(title, deps);
			tasks.push(task);
		}
		yield* Effect.logInfo(`imported ${tasks.length} tasks`);
		return tasks;
	},
	Effect.annotateLogs("source", "import"),
);

// ---------------------------------------------------------------------------
// 4. Effect.withSpan
// ---------------------------------------------------------------------------

/**
 * Run `load` inside a span named "loadTitle" with the attribute `source: "api"`.
 * (Spans are what tracing tools show; here the test peeks at the current span.)
 */
export const loadTitle = (load: Effect.Effect<string>): Effect.Effect<string> =>
	load.pipe(Effect.withSpan("loadTitle", { attributes: { source: "api" } }));

// ---------------------------------------------------------------------------
// 5. Effect.fnUntraced
// ---------------------------------------------------------------------------

/**
 * Count the open (not done) tasks. Tiny, hot, nothing to trace: define it with
 * `Effect.fnUntraced(function* …)` and log (debug) `counting`.
 */
export const countOpen = Effect.fnUntraced(function* (tasks: ReadonlyArray<Task>) {
	yield* Effect.logDebug("counting");
	return tasks.filter((t) => !t.done).length;
});

import { Effect, pipe } from "effect";
import { dual } from "effect/Function";

// Hint: `pipe` is also exported from "effect" if you want the function form.

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export interface Task {
	readonly id: number;
	readonly title: string;
	readonly done: boolean;
}

/** From lesson 1: trims the title and fails when it is blank. */
export const validateTitle = (title: string): Effect.Effect<string, string> => {
	const trimmed = title.trim();
	return trimmed === "" ? Effect.fail("Title cannot be empty") : Effect.succeed(trimmed);
};

/** Pure function: no Effect involved. */
export const buildTask: {
	(id: number, title: string): Task;
	(title: string): (id: number) => Task;
} = dual(2, (id: number, title: string): Task => ({ id, title, done: false }));

export interface Deps {
	/** Yields a fresh id every time it runs. */
	readonly nextId: Effect.Effect<number>;
	/** Writes a line to some log. */
	readonly log: (message: string) => Effect.Effect<void>;
}

// ---------------------------------------------------------------------------
// 1. map (data-last, with .pipe): upper-case a title
// ---------------------------------------------------------------------------

export const shout = (title: string): Effect.Effect<string> =>
	Effect.succeed(title).pipe(Effect.map((f) => f.toUpperCase()));

// ---------------------------------------------------------------------------
// 2. map (data-first): same as above, but WITHOUT `.pipe` or `pipe(...)`
// ---------------------------------------------------------------------------

export const shoutDataFirst = (title: string): Effect.Effect<string> =>
	Effect.map(Effect.succeed(title), (t) => t.toUpperCase());

// ---------------------------------------------------------------------------
// 3. The nested-Effect trap: map vs flatMap
// ---------------------------------------------------------------------------

/** Given — this is what happens when you `map` with a function that returns an Effect. */
export const nested = validateTitle("Buy milk").pipe(
	Effect.map((title) => Effect.succeed(buildTask(1, title))),
);

// What is the success type of `nested`? Replace "TODO" with the real type, by hand.
export type NestedSuccess = Effect.Effect<Task>;

// ---------------------------------------------------------------------------
// 4. flatMap: validate the title, then fetch an id, then build the task
// ---------------------------------------------------------------------------

export const createTask: {
	(raw: string, deps: Deps): Effect.Effect<Task, string>;
	(deps: Deps): (raw: string) => Effect.Effect<Task, string>;
} = dual(2, (raw: string, deps: Deps): Effect.Effect<Task, string> =>
	validateTitle(raw).pipe(
		Effect.flatMap((title) => deps.nextId.pipe(Effect.map((id) => buildTask(id, title)))),
	),
);

// ---------------------------------------------------------------------------
// 5. tap + as: log the created task (without changing the result)
// ---------------------------------------------------------------------------

/** Runs `createTask`, logs `created #<id>` via `deps.log`, and returns the Task. */
export const createTaskLogged: {
	(raw: string, deps: Deps): Effect.Effect<Task, string>;
	(deps: Deps): (raw: string) => Effect.Effect<Task, string>;
} = dual(2, (raw: string, deps: Deps): Effect.Effect<Task, string> =>
	createTask(raw, deps).pipe(Effect.tap((task) => deps.log(`created #${task.id}`))),
);

/** Runs `createTask` and throws the Task away: succeed with the literal "ok". */
export const createTaskAck: {
	(raw: string, deps: Deps): Effect.Effect<"ok", string>;
	(deps: Deps): (raw: string) => Effect.Effect<"ok", string>;
} = dual(2, (raw: string, deps: Deps): Effect.Effect<"ok", string> =>
	createTask(raw, deps).pipe(Effect.as("ok" as const)),
);

// ---------------------------------------------------------------------------
// 6. Effect.all: tuple and struct (sequential)
// ---------------------------------------------------------------------------

export interface Dashboard {
	readonly total: number;
	readonly user: string;
}

/** Run `total` then `user`, return `[total, user]`. */
export const dashboardTuple: {
	(
		total: Effect.Effect<number>,
		user: Effect.Effect<string>,
	): Effect.Effect<readonly [number, string]>;
	(
		user: Effect.Effect<string>,
	): (total: Effect.Effect<number>) => Effect.Effect<readonly [number, string]>;
} = dual(
	2,
	(
		total: Effect.Effect<number>,
		user: Effect.Effect<string>,
	): Effect.Effect<readonly [number, string]> => Effect.all([total, user], { concurrency: 1 }),
);

/** Same, but as a `Dashboard` object. */
export const dashboardStruct: {
	(total: Effect.Effect<number>, user: Effect.Effect<string>): Effect.Effect<Dashboard>;
	(user: Effect.Effect<string>): (total: Effect.Effect<number>) => Effect.Effect<Dashboard>;
} = dual(2, (total: Effect.Effect<number>, user: Effect.Effect<string>): Effect.Effect<Dashboard> =>
	Effect.all({ total, user }, { concurrency: 1 }),
);

// ---------------------------------------------------------------------------
// 7. The whole pipeline
// ---------------------------------------------------------------------------

/** `#<id> [ ] <title>` or `#<id> [x] <title>` when done. */
export const formatSummary = (task: Task): string =>
	`#${task.id} [${task.done ? "x" : " "}] ${task.title}`;

/**
 * raw input -> validate -> id -> build -> log `created #<id>` -> formatted summary.
 * Use `pipe(...)` (the function form) at least once.
 */
export const processInput: {
	(raw: string, deps: Deps): Effect.Effect<string, string>;
	(deps: Deps): (raw: string) => Effect.Effect<string, string>;
} = dual(2, (raw: string, deps: Deps): Effect.Effect<string, string> =>
	pipe(createTaskLogged(raw, deps), Effect.map(formatSummary)),
);

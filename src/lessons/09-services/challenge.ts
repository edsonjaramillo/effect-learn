import { Context, Data, Effect } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export interface Task {
	readonly id: string;
	readonly title: string;
	readonly createdAt: number;
	readonly done: boolean;
}

export class TaskNotFound extends Data.TaggedError("TaskNotFound")<{
	readonly id: string;
}> {}

/** The *shape* of the id generator: what the service can do. */
export interface IdGeneratorShape {
	readonly next: Effect.Effect<string>;
}

/** The shape of the repository. */
export interface TaskRepoShape {
	readonly save: (task: Task) => Effect.Effect<void>;
	readonly findById: (id: string) => Effect.Effect<Task, TaskNotFound>;
	readonly all: Effect.Effect<ReadonlyArray<Task>>;
}

/** The shape of the clock. */
export interface TaskClockShape {
	readonly now: Effect.Effect<number>;
}

/** A service *key*: the identity under which an implementation is looked up. */
export class IdGenerator extends Context.Service<IdGenerator, IdGeneratorShape>()(
	"taskly/IdGenerator",
) {}

export class TaskRepo extends Context.Service<TaskRepo, TaskRepoShape>()("taskly/TaskRepo") {}

// ---------------------------------------------------------------------------
// 1. Define a service
// ---------------------------------------------------------------------------

// Class syntax: key "taskly/TaskClock", shape `TaskClockShape`.
export class TaskClock extends Context.Service<TaskClock, TaskClockShape>()("TODO") {}

// ---------------------------------------------------------------------------
// 2. Use services with `yield*`
// ---------------------------------------------------------------------------

// Generate an id, read the clock, build `{ id, title, createdAt, done: false }`,
// save it, and return it.
export const createTask: (
	title: string,
) => Effect.Effect<Task, never, IdGenerator | TaskClock | TaskRepo> = (_title) => // TODO: Effect.fn("createTask")(function* (title: string) { ... yield* IdGenerator ... })
	Effect.die("TODO");

// Find a task (fails with TaskNotFound), mark it done, save it, return it.
// It only needs TaskRepo, nothing else.
export const completeTask = (_id: string): Effect.Effect<Task, TaskNotFound, TaskRepo> =>
	// TODO
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 3. An implementation (a plain object matching the shape)
// ---------------------------------------------------------------------------

// A fresh in-memory repository. `save` upserts by id; `findById` fails with
// TaskNotFound; `all` lists in insertion order.
export const makeInMemoryRepo = (): TaskRepoShape => {
	// TODO: a Map<string, Task> behind `save` / `findById` / `all`
	throw new Error("TODO");
};

// ---------------------------------------------------------------------------
// 4. Providing services removes them from R
// ---------------------------------------------------------------------------

// Provide a clock that is frozen at `ms`. Only TaskClock disappears from R.
export const withFixedClock = <A, E, R>(
	self: Effect.Effect<A, E, R>,
	_ms: number,
): Effect.Effect<A, E, Exclude<R, TaskClock>> =>
	// TODO: Effect.provideService
	self as never;

// Provide all three services. Ids are `${prefix}1`, `${prefix}2`, … and the clock is frozen at `ms`.
export const withTestServices = <A, E, R>(
	self: Effect.Effect<A, E, R>,
	_options: { readonly repo: TaskRepoShape; readonly idPrefix: string; readonly ms: number },
): Effect.Effect<A, E, Exclude<R, IdGenerator | TaskClock | TaskRepo>> =>
	// TODO: provide IdGenerator (own counter!), TaskRepo and TaskClock
	// (hint: Context.make + Context.add, then Effect.provide)
	self as never;

// ---------------------------------------------------------------------------
// 5. Context.Reference: a service with a default value
// ---------------------------------------------------------------------------

// Key "taskly/MaxTasks", default value 100.
export const MaxTasks = Context.Reference<number>("TODO", {
	defaultValue: () => 0,
});

// True when `count` is below the MaxTasks limit. Needs no provided services (R = never).
export const canAddTask = (_count: number): Effect.Effect<boolean> =>
	// TODO: yield* MaxTasks
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 6. Type-level: derive the requirements
// ---------------------------------------------------------------------------

// What `createTask("x")` needs. Derive it with Effect.Services, don't hand-write it.
export type CreateTaskR = "TODO";
// What `completeTask("x")` needs.
export type CompleteTaskR = "TODO";

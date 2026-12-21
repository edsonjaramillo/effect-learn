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
export class TaskClock extends Context.Service<TaskClock, TaskClockShape>()("taskly/TaskClock") {}

// ---------------------------------------------------------------------------
// 2. Use services with `yield*`
// ---------------------------------------------------------------------------

// Generate an id, read the clock, build `{ id, title, createdAt, done: false }`,
// save it, and return it.
export const createTask: (
	title: string,
) => Effect.Effect<Task, never, IdGenerator | TaskClock | TaskRepo> = Effect.fn("createTask")(
	function* (title: string) {
		const ids = yield* IdGenerator;
		const clock = yield* TaskClock;
		const repo = yield* TaskRepo;

		const id = yield* ids.next;
		const createdAt = yield* clock.now;
		const task: Task = { id, title, createdAt, done: false };
		yield* repo.save(task);
		return task;
	},
);

// Find a task (fails with TaskNotFound), mark it done, save it, return it.
// It only needs TaskRepo, nothing else.
export const completeTask = (id: string): Effect.Effect<Task, TaskNotFound, TaskRepo> =>
	Effect.gen(function* () {
		const repo = yield* TaskRepo;
		const task = yield* repo.findById(id);
		const completed: Task = { ...task, done: true };
		yield* repo.save(completed);
		return completed;
	});

// ---------------------------------------------------------------------------
// 3. An implementation (a plain object matching the shape)
// ---------------------------------------------------------------------------

// A fresh in-memory repository. `save` upserts by id; `findById` fails with
// TaskNotFound; `all` lists in insertion order.
export const makeInMemoryRepo = (): TaskRepoShape => {
	const tasks = new Map<string, Task>();
	return {
		save: (task) =>
			Effect.sync(() => {
				tasks.set(task.id, task);
			}),
		findById: (id) => {
			const task = tasks.get(id);
			return task === undefined ? Effect.fail(new TaskNotFound({ id })) : Effect.succeed(task);
		},
		all: Effect.sync(() => Array.from(tasks.values())),
	};
};

// ---------------------------------------------------------------------------
// 4. Providing services removes them from R
// ---------------------------------------------------------------------------

// Provide a clock that is frozen at `ms`. Only TaskClock disappears from R.
export const withFixedClock = <A, E, R>(
	self: Effect.Effect<A, E, R>,
	ms: number,
): Effect.Effect<A, E, Exclude<R, TaskClock>> =>
	Effect.provideService(self, TaskClock, { now: Effect.succeed(ms) });

// Provide all three services (hint: build a Context with Context.make + Context.add, then Effect.provide it). Ids are `${prefix}1`, `${prefix}2`, … and the clock is frozen at `ms`.
export const withTestServices = <A, E, R>(
	self: Effect.Effect<A, E, R>,
	options: { readonly repo: TaskRepoShape; readonly idPrefix: string; readonly ms: number },
): Effect.Effect<A, E, Exclude<R, IdGenerator | TaskClock | TaskRepo>> => {
	let counter = 0;
	const ids: IdGeneratorShape = {
		next: Effect.sync(() => {
			counter += 1;
			return `${options.idPrefix}${counter}`;
		}),
	};
	const services = Context.make(IdGenerator, ids).pipe(
		Context.add(TaskRepo, options.repo),
		Context.add(TaskClock, { now: Effect.succeed(options.ms) }),
	);
	return Effect.provide(self, services);
};

// ---------------------------------------------------------------------------
// 5. Context.Reference: a service with a default value
// ---------------------------------------------------------------------------

// Key "taskly/MaxTasks", default value 100.
export const MaxTasks = Context.Reference<number>("taskly/MaxTasks", {
	defaultValue: () => 100,
});

// True when `count` is below the MaxTasks limit. Needs no provided services (R = never).
export const canAddTask = (count: number): Effect.Effect<boolean> =>
	Effect.gen(function* () {
		const max = yield* MaxTasks;
		return count < max;
	});

// ---------------------------------------------------------------------------
// 6. Type-level: derive the requirements
// ---------------------------------------------------------------------------

// What `createTask("x")` needs. Derive it with Effect.Services, don't hand-write it.
export type CreateTaskR = Effect.Services<ReturnType<typeof createTask>>;
// What `completeTask("x")` needs.
export type CompleteTaskR = Effect.Services<ReturnType<typeof completeTask>>;

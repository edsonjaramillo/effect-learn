import { Context, Data, Effect, Layer } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export interface Task {
	readonly id: string;
	readonly title: string;
}

export class EmptyTitle extends Data.TaggedError("EmptyTitle")<{ readonly input: string }> {}

/** Observability hooks so the tests can see what your layers did. */
export const logSink: Array<string> = [];
export const stats = { loggerBuilt: 0, dbOpened: 0 };

// Service shapes ------------------------------------------------------------

export interface LoggerShape {
	readonly log: (message: string) => Effect.Effect<void>;
}

export interface DbShape {
	readonly insert: (task: Task) => Effect.Effect<void>;
	readonly selectAll: Effect.Effect<ReadonlyArray<Task>>;
}

export interface TaskRepoShape {
	readonly add: (title: string) => Effect.Effect<Task>;
	readonly list: Effect.Effect<ReadonlyArray<Task>>;
}

export interface TaskServiceShape {
	readonly create: (title: string) => Effect.Effect<Task, EmptyTitle>;
	readonly count: Effect.Effect<number>;
}

// Service keys --------------------------------------------------------------

export class Logger extends Context.Service<Logger, LoggerShape>()("taskly/Logger") {}
export class Db extends Context.Service<Db, DbShape>()("taskly/Db") {}
export class TaskRepo extends Context.Service<TaskRepo, TaskRepoShape>()("taskly/TaskRepo") {}
export class TaskService extends Context.Service<TaskService, TaskServiceShape>()(
	"taskly/TaskService",
) {}

// ---------------------------------------------------------------------------
// 1. Layer.effect — Logger (no dependencies)
// ---------------------------------------------------------------------------

// Building the layer increments `stats.loggerBuilt` (once per build!).
// `log(message)` pushes the message onto `logSink`.
export const LoggerLive: Layer.Layer<Logger> = Layer.effect(Logger, Effect.die("TODO"));

// ---------------------------------------------------------------------------
// 2. Layer.effect — Db (needs Logger)
// ---------------------------------------------------------------------------

// Building: increments `stats.dbOpened` and logs "db:connected".
// `insert(task)` logs `db:insert <id>` and stores the task; `selectAll` lists in insertion order.
export const DbLive: Layer.Layer<Db, never, Logger> = Layer.effect(Db, Effect.die("TODO"));

// ---------------------------------------------------------------------------
// 3. TaskRepo (needs Db)
// ---------------------------------------------------------------------------

// `add(title)` creates the task with id `task-1`, `task-2`, … (per layer build) and inserts it.
// `list` delegates to the db.
export const TaskRepoLive: Layer.Layer<TaskRepo, never, Db> = Layer.effect(
	TaskRepo,
	Effect.die("TODO"),
);

// ---------------------------------------------------------------------------
// 4. TaskService (needs TaskRepo and Logger)
// ---------------------------------------------------------------------------

// `create(title)`: trim; fail with EmptyTitle when blank; otherwise log
// `service:create <trimmed>` and add it via the repo. `count` is the number of tasks.
export const TaskServiceLive: Layer.Layer<TaskService, never, TaskRepo | Logger> = Layer.effect(
	TaskService,
	Effect.die("TODO"),
);

// ---------------------------------------------------------------------------
// 5. Wire the graph: Layer.provide
// ---------------------------------------------------------------------------

// TaskService ← TaskRepo ← Db ← Logger, and TaskService also needs Logger.
// Every requirement is satisfied: R = never. Logger must be built only ONCE.
export const AppLive: Layer.Layer<TaskService> = Layer.effect(TaskService, Effect.die("TODO"));

// ---------------------------------------------------------------------------
// 6. Layer.provideMerge: keep the dependency in the output
// ---------------------------------------------------------------------------

// Same graph, but the result exposes BOTH TaskService and Logger.
export const AppWithLoggerLive: Layer.Layer<TaskService | Logger> = Layer.mergeAll(
	Layer.effect(TaskService, Effect.die("TODO")),
	Layer.effect(Logger, Effect.die("TODO")),
);

// ---------------------------------------------------------------------------
// 7. A test graph: Layer.succeed + Layer.mergeAll
// ---------------------------------------------------------------------------

// Silent logger: Layer.succeed, `log` does nothing.
export const LoggerTest: Layer.Layer<Logger> = Layer.effect(Logger, Effect.die("TODO"));

// In-memory repo with no Db at all (Layer.sync creates a fresh array per build).
export const TaskRepoTest: Layer.Layer<TaskRepo> = Layer.effect(TaskRepo, Effect.die("TODO"));

// TaskServiceLive wired to the test layers (merge them with Layer.mergeAll). R = never.
export const AppTest: Layer.Layer<TaskService> = Layer.effect(TaskService, Effect.die("TODO"));

// ---------------------------------------------------------------------------
// 8. Provide a layer to a program
// ---------------------------------------------------------------------------

// Create "Write docs" and "  Ship it  " and return the final count.
export const program: Effect.Effect<number, EmptyTitle, TaskService> = Effect.gen(function* () {
	const service = yield* TaskService;
	yield* service.create("Write docs");
	yield* service.create("  Ship it  ");
	return yield* service.count;
});

// (Effect.provide) `program` with the real graph: nothing left to provide.
export const main: Effect.Effect<number, EmptyTitle> = Effect.die("TODO");

// ---------------------------------------------------------------------------
// 9. Type-level: derive what each layer still needs
// ---------------------------------------------------------------------------

export type DbLiveR = "TODO";
export type TaskServiceLiveR = "TODO";
export type AppLiveR = "TODO";
export type AppWithLoggerOut = "TODO";

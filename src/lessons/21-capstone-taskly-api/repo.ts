import { Context, Effect, Layer } from "effect";

// NOTE: `TaskId` and `TaskNotFound` are used as *values* in task 5 (`TaskId.make(…)`,
// `new TaskNotFound(…)`): turn this `import type` into a normal `import`.
import type { Task, TaskId, TaskNotFound } from "./domain.ts";

// ===========================================================================
// repo.ts: persistence behind a service (lessons 9, 10, 15)
// ===========================================================================

// ---------------------------------------------------------------------------
// TaskRepo (given)
// ---------------------------------------------------------------------------

export interface TaskPatch {
	readonly title?: string;
	readonly done?: boolean;
}

export interface TaskRepoShape {
	readonly list: Effect.Effect<ReadonlyArray<Task>>;
	readonly get: (id: TaskId) => Effect.Effect<Task, TaskNotFound>;
	/** Assigns the next id (1, 2, 3, …), `done: false`. */
	readonly create: (title: string) => Effect.Effect<Task>;
	/** Merges the patch into the task. */
	readonly update: (id: TaskId, patch: TaskPatch) => Effect.Effect<Task, TaskNotFound>;
	readonly remove: (id: TaskId) => Effect.Effect<void, TaskNotFound>;
}

export class TaskRepo extends Context.Service<TaskRepo, TaskRepoShape>()("taskly/TaskRepo") {}

// ---------------------------------------------------------------------------
// 5. An in-memory TaskRepo
// ---------------------------------------------------------------------------
// Back it with `Ref`s: one for a `Map<TaskId, Task>` and one for the next id.
// `list` returns tasks in insertion (= id) order. Missing ids fail with
// `TaskNotFound({ id })`.
// Hints: `TaskId.make(n)` brands a plain number (and validates it). For the id
// counter, `Ref.getAndUpdate(ref, (n) => n + 1)` returns the current value and
// bumps it atomically.

export const TaskRepoMemory: Layer.Layer<TaskRepo> =
	// TODO: Layer.effect(TaskRepo, Effect.gen(function* () { ... TaskRepo.of({ ... }) }))
	Layer.effect(TaskRepo, Effect.die("TODO"));

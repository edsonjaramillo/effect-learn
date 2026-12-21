import { Context, Effect, Layer, Ref } from "effect";

import { Task, TaskId, TaskNotFound } from "./domain.ts";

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

export const TaskRepoMemory: Layer.Layer<TaskRepo> = Layer.effect(
	TaskRepo,
	Effect.gen(function* () {
		const tasks = yield* Ref.make<ReadonlyMap<TaskId, Task>>(new Map());
		const nextId = yield* Ref.make(1);

		const get = (id: TaskId): Effect.Effect<Task, TaskNotFound> =>
			Effect.flatMap(Ref.get(tasks), (all) => {
				const task = all.get(id);
				return task === undefined ? Effect.fail(new TaskNotFound({ id })) : Effect.succeed(task);
			});

		const put = (task: Task) => Ref.update(tasks, (all) => new Map(all).set(task.id, task));

		return TaskRepo.of({
			list: Effect.map(Ref.get(tasks), (all) => [...all.values()]),
			get,
			create: Effect.fn("TaskRepo.create")(function* (title) {
				const id = TaskId.make(yield* Ref.getAndUpdate(nextId, (n) => n + 1));
				const task = new Task({ id, title, done: false });
				yield* put(task);
				return task;
			}),
			update: Effect.fn("TaskRepo.update")(function* (id, patch) {
				const current = yield* get(id);
				const updated = new Task({
					id: current.id,
					title: patch.title ?? current.title,
					done: patch.done ?? current.done,
				});
				yield* put(updated);
				return updated;
			}),
			remove: Effect.fn("TaskRepo.remove")(function* (id) {
				yield* get(id);
				yield* Ref.update(tasks, (all) => {
					const next = new Map(all);
					next.delete(id);
					return next;
				});
			}),
		});
	}),
);

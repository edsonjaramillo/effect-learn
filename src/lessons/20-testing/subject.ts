/**
 * The code under test (given, do not edit).
 *
 * `TaskReminder` finds tasks that are due soon, and marks them as reminded.
 * It depends on:
 *   - `TaskRepo`      : where tasks live (a service: swap it in tests!)
 *   - the Clock       : "now" (`Clock.currentTimeMillis`) and `Effect.sleep`
 *   - retry/backoff   : reading the repo is retried 3 times, waiting 100ms, 200ms, 400ms
 */
import { Clock, Context, Data, Duration, Effect, Layer, Schedule } from "effect";

export interface Task {
	readonly id: string;
	readonly title: string;
	/** Due date, in epoch milliseconds. */
	readonly dueAt: number;
	readonly reminded: boolean;
}

/** The repository could not be reached. */
export class RepoUnavailable extends Data.TaggedError("RepoUnavailable")<{
	readonly attempt: number;
}> {}

export interface TaskRepoShape {
	readonly all: Effect.Effect<ReadonlyArray<Task>, RepoUnavailable>;
	readonly markReminded: (id: string) => Effect.Effect<void>;
}

export class TaskRepo extends Context.Service<TaskRepo, TaskRepoShape>()("taskly/TaskRepo") {}

export interface TaskReminderShape {
	/** Unreminded tasks whose `dueAt <= now + window`, ordered by `dueAt`. */
	readonly dueSoon: (window: Duration.Input) => Effect.Effect<ReadonlyArray<Task>, RepoUnavailable>;
	/** `dueSoon`, then mark every returned task as reminded. Returns those tasks. */
	readonly remind: (window: Duration.Input) => Effect.Effect<ReadonlyArray<Task>, RepoUnavailable>;
	/** Sleep for `delay`, then `remind(window)`. */
	readonly remindAfter: (
		delay: Duration.Input,
		window: Duration.Input,
	) => Effect.Effect<ReadonlyArray<Task>, RepoUnavailable>;
}

export class TaskReminder extends Context.Service<TaskReminder, TaskReminderShape>()(
	"taskly/TaskReminder",
) {}

/** Needs a `TaskRepo`. */
export const taskReminderLayer: Layer.Layer<TaskReminder, never, TaskRepo> = Layer.effect(
	TaskReminder,
	Effect.gen(function* () {
		const repo = yield* TaskRepo;

		// First attempt + up to 3 retries, backing off 100ms → 200ms → 400ms.
		const readAll = repo.all.pipe(
			Effect.retry({ schedule: Schedule.exponential("100 millis"), times: 3 }),
		);

		const dueSoon: TaskReminderShape["dueSoon"] = Effect.fn("TaskReminder.dueSoon")(
			function* (window) {
				const now = yield* Clock.currentTimeMillis;
				const limit = now + Duration.toMillis(Duration.fromInputUnsafe(window));
				const tasks = yield* readAll;
				return tasks
					.filter((task) => !task.reminded && task.dueAt <= limit)
					.toSorted((a, b) => a.dueAt - b.dueAt);
			},
		);

		const remind: TaskReminderShape["remind"] = Effect.fn("TaskReminder.remind")(
			function* (window) {
				const due = yield* dueSoon(window);
				yield* Effect.forEach(due, (task) => repo.markReminded(task.id), {
					discard: true,
					concurrency: 1,
				});
				return due;
			},
		);

		const remindAfter: TaskReminderShape["remindAfter"] = Effect.fn("TaskReminder.remindAfter")(
			function* (delay, window) {
				yield* Effect.sleep(delay);
				return yield* remind(window);
			},
		);

		return TaskReminder.of({ dueSoon, remind, remindAfter });
	}),
);

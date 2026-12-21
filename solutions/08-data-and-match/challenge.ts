import { Array as Arr, Data, Equal, Match, pipe, Result } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

/** A value class: instances with the same fields are `Equal`. */
export class Task extends Data.Class<{
	readonly id: number;
	readonly title: string;
	readonly labels: ReadonlyArray<string>;
}> {}

/** A closed union with a `_tag` discriminator. */
export type TaskStatus = Data.TaggedEnum<{
	Todo: Record<never, never>;
	InProgress: Record<never, never>;
	Done: { readonly completedAt: number };
	Archived: Record<never, never>;
}>;

/** Constructors (`TaskStatus.Todo()`), `$is` guards and `$match`. */
export const TaskStatus = Data.taggedEnum<TaskStatus>();

export type TaskEvent = Data.TaggedEnum<{
	Start: Record<never, never>;
	Complete: { readonly at: number };
	Archive: Record<never, never>;
	Reopen: Record<never, never>;
}>;

export const TaskEvent = Data.taggedEnum<TaskEvent>();

// ---------------------------------------------------------------------------
// 1. Structural equality
// ---------------------------------------------------------------------------

// True when both tasks have the same fields (including equal `labels` arrays).
export const isSameTask = (a: Task, b: Task): boolean => Equal.equals(a, b);

// ---------------------------------------------------------------------------
// 2. Dedupe by structural equality
// ---------------------------------------------------------------------------

// Remove structural duplicates, keeping the first occurrence of each.
export const dedupeTasks = (tasks: ReadonlyArray<Task>): Array<Task> => Arr.dedupe(tasks);

// ---------------------------------------------------------------------------
// 3. Exhaustive matching with Match.type
// ---------------------------------------------------------------------------

// Todo → "To do", InProgress → "In progress", Done → `Done at <completedAt>`, Archived → "Archived"
// Adding a new variant to TaskStatus must make this function fail to compile.
export const statusLabel: (status: TaskStatus) => string = Match.type<TaskStatus>().pipe(
	Match.tag("Todo", () => "To do"),
	Match.tag("InProgress", () => "In progress"),
	Match.tag("Done", ({ completedAt }) => `Done at ${completedAt}`),
	Match.tag("Archived", () => "Archived"),
	Match.exhaustive,
);

// ---------------------------------------------------------------------------
// 4. Match.tag with several tags + Match.orElse
// ---------------------------------------------------------------------------

// "Open" means Todo or InProgress.
export const isOpen: (status: TaskStatus) => boolean = Match.type<TaskStatus>().pipe(
	Match.tag("Todo", "InProgress", () => true),
	Match.orElse(() => false),
);

// ---------------------------------------------------------------------------
// 5. $is guards
// ---------------------------------------------------------------------------

// The completion timestamps of every Done status, in order.
export const completionTimes = (statuses: ReadonlyArray<TaskStatus>): Array<number> =>
	pipe(
		statuses,
		Arr.filter(TaskStatus.$is("Done")),
		Arr.map((s) => s.completedAt),
	);

// ---------------------------------------------------------------------------
// 6. A state machine
// ---------------------------------------------------------------------------

// Valid transitions (everything else fails with `Invalid transition: <status> -> <event>`):
//   Todo       --Start-->       InProgress
//   InProgress --Complete{at}-> Done{completedAt: at}
//   Done       --Archive-->     Archived
//   Done       --Reopen-->      InProgress
export const transition = (
	status: TaskStatus,
	event: TaskEvent,
): Result.Result<TaskStatus, string> =>
	Match.value({ status, event }).pipe(
		Match.when({ status: { _tag: "Todo" }, event: { _tag: "Start" } }, () =>
			Result.succeed(TaskStatus.InProgress()),
		),
		Match.when({ status: { _tag: "InProgress" }, event: { _tag: "Complete" } }, ({ event }) =>
			Result.succeed(TaskStatus.Done({ completedAt: event.at })),
		),
		Match.when({ status: { _tag: "Done" }, event: { _tag: "Archive" } }, () =>
			Result.succeed(TaskStatus.Archived()),
		),
		Match.when({ status: { _tag: "Done" }, event: { _tag: "Reopen" } }, () =>
			Result.succeed(TaskStatus.InProgress()),
		),
		Match.orElse(() => Result.fail(`Invalid transition: ${status._tag} -> ${event._tag}`)),
	);

// Apply many events in order, stopping at the first invalid one.
export const runEvents = (
	initial: TaskStatus,
	events: ReadonlyArray<TaskEvent>,
): Result.Result<TaskStatus, string> =>
	events.reduce<Result.Result<TaskStatus, string>>(
		(acc, event) => Result.flatMap(acc, (status) => transition(status, event)),
		Result.succeed(initial),
	);

// ---------------------------------------------------------------------------
// 7. Type-level
// ---------------------------------------------------------------------------

// The union of all status tags, derived from TaskStatus.
export type StatusTag = TaskStatus["_tag"];
// Just the `Done` variant, derived with Extract.
export type DoneStatus = Extract<TaskStatus, { readonly _tag: "Done" }>;

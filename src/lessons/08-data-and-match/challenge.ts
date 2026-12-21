import type { Result } from "effect";
import { Data } from "effect";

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
export const isSameTask = (_a: Task, _b: Task): boolean => {
	// TODO: Equal.equals
	throw new Error("TODO");
};

// ---------------------------------------------------------------------------
// 2. Dedupe by structural equality
// ---------------------------------------------------------------------------

// Remove structural duplicates, keeping the first occurrence of each.
export const dedupeTasks = (_tasks: ReadonlyArray<Task>): Array<Task> => {
	// TODO: Arr.dedupe (import { Array as Arr } from "effect")
	throw new Error("TODO");
};

// ---------------------------------------------------------------------------
// 3. Exhaustive matching with Match.type
// ---------------------------------------------------------------------------

// Todo → "To do", InProgress → "In progress", Done → `Done at <completedAt>`, Archived → "Archived"
// Adding a new variant to TaskStatus must make this function fail to compile.
export const statusLabel = (_status: TaskStatus): string => {
	// TODO: Match.type<TaskStatus>().pipe(Match.tag(...), ..., Match.exhaustive)
	throw new Error("TODO");
};

// ---------------------------------------------------------------------------
// 4. Match.tag with several tags + Match.orElse
// ---------------------------------------------------------------------------

// "Open" means Todo or InProgress.
export const isOpen = (_status: TaskStatus): boolean => {
	// TODO: Match.tag("Todo", "InProgress", ...) + Match.orElse
	throw new Error("TODO");
};

// ---------------------------------------------------------------------------
// 5. $is guards
// ---------------------------------------------------------------------------

// The completion timestamps of every Done status, in order.
export const completionTimes = (_statuses: ReadonlyArray<TaskStatus>): Array<number> => {
	// TODO: TaskStatus.$is("Done")
	throw new Error("TODO");
};

// ---------------------------------------------------------------------------
// 6. A state machine
// ---------------------------------------------------------------------------

// Valid transitions (everything else fails with `Invalid transition: <status> -> <event>`):
//   Todo       --Start-->       InProgress
//   InProgress --Complete{at}-> Done{completedAt: at}
//   Done       --Archive-->     Archived
//   Done       --Reopen-->      InProgress
export const transition = (
	_status: TaskStatus,
	_event: TaskEvent,
): Result.Result<TaskStatus, string> => {
	// TODO: Match.value({ status, event }) + Match.when({ status: { _tag: ... }, event: { _tag: ... } }, ...)
	throw new Error("TODO");
};

// Apply many events in order, stopping at the first invalid one.
export const runEvents = (
	_initial: TaskStatus,
	_events: ReadonlyArray<TaskEvent>,
): Result.Result<TaskStatus, string> => {
	// TODO: fold the events with `transition` (Result.flatMap)
	throw new Error("TODO");
};

// ---------------------------------------------------------------------------
// 7. Type-level
// ---------------------------------------------------------------------------

// The union of all status tags, derived from TaskStatus.
export type StatusTag = "TODO";
// Just the `Done` variant, derived with Extract.
export type DoneStatus = "TODO";

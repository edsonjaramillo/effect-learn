import { Effect, Schema } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------
// Taskly's HTTP API speaks JSON, so on the wire (the *Encoded* side):
//   ids are strings ("42"), dates are ISO strings, labels are one CSV string.
// Inside the app (the *Type* side) we want: branded numbers, `Date`s, arrays.

// ---------------------------------------------------------------------------
// 1. Branded primitives
// ---------------------------------------------------------------------------
// Email:  a string matching /^[^@\s]+@[^@\s]+\.[^@\s]+$/, branded "Email"
// TaskId: a positive integer (> 0), branded "TaskId"

export const Email = Schema.String; // TODO: pattern check + brand

export const TaskId = Schema.Int; // TODO: > 0 + brand

export type TaskId = typeof TaskId.Type;

// ---------------------------------------------------------------------------
// 2. Wire id → TaskId
// ---------------------------------------------------------------------------
// Encoded: string ("42")   Type: TaskId (a branded number).
// Hint: a built-in string → number schema, then `decodeTo(TaskId)`.

export const TaskIdFromString = Schema.Int; // TODO

// ---------------------------------------------------------------------------
// 3. A custom transformation: comma separated labels
// ---------------------------------------------------------------------------
// Encoded: "bug, ui ,, docs"   Type: ["bug", "ui", "docs"]  (trimmed, no empties)
// Encoding joins with "," (no spaces).

export const Labels = Schema.String; // TODO

// ---------------------------------------------------------------------------
// 4. A union of tagged structs
// ---------------------------------------------------------------------------
// { _tag: "Todo" }  |  { _tag: "Done", completedAt: Date (ISO string on the wire) }

export const TaskStatus = Schema.TaggedStruct("Todo", {}); // TODO: union with Done

// ---------------------------------------------------------------------------
// 5. The Task schema: wire DTO ⇄ domain
// ---------------------------------------------------------------------------
// id:        TaskIdFromString
// title:     trimmed on decode, must not be empty afterwards (hint: Schema.Trim)
// assignee:  optional key, Email
// createdAt: Date  (ISO string on the wire)
// status:    TaskStatus
// labels:    Labels

export const Task = Schema.Struct({
	// TODO
});

/** The domain type (what your code works with). */
export type Task = typeof Task.Type;
/** The wire type (what the API sends/receives). */
export type TaskDto = typeof Task.Encoded;

// ---------------------------------------------------------------------------
// 6. A schema-backed tagged error
// ---------------------------------------------------------------------------
// TaskNotFound { id: TaskId }, tag "TaskNotFound". Because it is a Schema, it can be
// encoded to JSON to send to clients — and it is yieldable in Effect.gen.

export class TaskNotFound extends Schema.TaggedError<
	TaskNotFound,
	{ readonly brand: unique symbol }
>()("TaskNotFound", {
	// TODO: id: TaskId
}) {}

/** Find a task by id, failing with `TaskNotFound`. */
export const findTask = (
	_tasks: ReadonlyArray<Task>,
	_id: TaskId,
): Effect.Effect<Task, TaskNotFound> => Effect.die("TODO");

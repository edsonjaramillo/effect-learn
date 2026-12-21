import { Schema } from "effect";

// ===========================================================================
// domain.ts: the Taskly domain as Schemas (lessons 16 + 17)
// ===========================================================================
// Schemas give us three things at once: a TypeScript type, runtime validation of
// untrusted input, and a wire format (JSON) for the HTTP API.

// ---------------------------------------------------------------------------
// 1. TaskId: a positive integer, branded "TaskId"
// ---------------------------------------------------------------------------
// It travels in URLs ("/tasks/42"), and HttpApi decodes the string for us.

// TODO: > 0 check + brand
export const TaskId = Schema.Int;
export type TaskId = typeof TaskId.Type;

// ---------------------------------------------------------------------------
// Task (given)
// ---------------------------------------------------------------------------

export class Task extends Schema.Class<Task, { readonly brand: unique symbol }>("Task")({
	id: TaskId,
	title: Schema.String,
	done: Schema.Boolean,
}) {}

// ---------------------------------------------------------------------------
// 2. Request payloads
// ---------------------------------------------------------------------------
// CreateTask: { title }  title is trimmed and must not be empty afterwards.
// UpdateTask: { title?, done? }  both keys optional (`Schema.optionalKey`);
//             when present, `title` follows the same rule as above.

// TODO: a `Title` schema: Schema.Trim + a non-empty check
const _Title = Schema.Trim;

export const CreateTask = Schema.Struct({ title: Schema.String }); // TODO: use `Title`, once defined

export const UpdateTask = Schema.Struct({}); // TODO: optional `title` and `done`

// ---------------------------------------------------------------------------
// 3. TaskNotFound: a schema-backed tagged error that means HTTP 404
// ---------------------------------------------------------------------------
// Fields: { id: TaskId }. Annotate the schema with `{ httpApiStatus: 404 }`
// (3rd argument) so HttpApi knows which status to answer with.

export class TaskNotFound extends Schema.TaggedError<
	TaskNotFound,
	{ readonly brand: unique symbol }
>()("TaskNotFound", { id: TaskId } /* TODO: , { httpApiStatus: 404 } */) {}

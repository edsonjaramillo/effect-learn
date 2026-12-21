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

export const TaskId = Schema.Int.pipe(
	Schema.check(Schema.isGreaterThan(0)),
	Schema.brand("TaskId"),
);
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

const Title = Schema.Trim.pipe(Schema.check(Schema.isNonEmpty()));

export const CreateTask = Schema.Struct({ title: Title });

export const UpdateTask = Schema.Struct({
	title: Schema.optionalKey(Title),
	done: Schema.optionalKey(Schema.Boolean),
});

// ---------------------------------------------------------------------------
// 3. TaskNotFound: a schema-backed tagged error that means HTTP 404
// ---------------------------------------------------------------------------
// Fields: { id: TaskId }. Annotate the schema with `{ httpApiStatus: 404 }`
// (3rd argument) so HttpApi knows which status to answer with.

export class TaskNotFound extends Schema.TaggedError<
	TaskNotFound,
	{ readonly brand: unique symbol }
>()("TaskNotFound", { id: TaskId }, { httpApiStatus: 404 }) {}

import { Effect, Schema, SchemaGetter } from "effect";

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

export const Email = Schema.String.pipe(
	Schema.check(Schema.isPattern(/^[^@\s]+@[^@\s]+\.[^@\s]+$/)),
	Schema.brand("Email"),
);

export const TaskId = Schema.Int.pipe(
	Schema.check(Schema.isGreaterThan(0)),
	Schema.brand("TaskId"),
);

export type TaskId = typeof TaskId.Type;

// ---------------------------------------------------------------------------
// 2. Wire id → TaskId
// ---------------------------------------------------------------------------
// Encoded: string ("42")   Type: TaskId (a branded number).
// Hint: a built-in string → number schema, then `decodeTo(TaskId)`.

export const TaskIdFromString = Schema.FiniteFromString.pipe(Schema.decodeTo(TaskId));

// ---------------------------------------------------------------------------
// 3. A custom transformation: comma separated labels
// ---------------------------------------------------------------------------
// Encoded: "bug, ui ,, docs"   Type: ["bug", "ui", "docs"]  (trimmed, no empties)
// Encoding joins with "," (no spaces).

export const Labels = Schema.String.pipe(
	Schema.decodeTo(Schema.Array(Schema.String), {
		decode: SchemaGetter.transform((csv: string) =>
			csv
				.split(",")
				.map((label) => label.trim())
				.filter((label) => label !== ""),
		),
		encode: SchemaGetter.transform((labels: ReadonlyArray<string>) => labels.join(",")),
	}),
);

// ---------------------------------------------------------------------------
// 4. A union of tagged structs
// ---------------------------------------------------------------------------
// { _tag: "Todo" }  |  { _tag: "Done", completedAt: Date (ISO string on the wire) }

export const TaskStatus = Schema.Union([
	Schema.TaggedStruct("Todo", {}),
	Schema.TaggedStruct("Done", { completedAt: Schema.DateFromString }),
]);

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
	id: TaskIdFromString,
	title: Schema.Trim.pipe(Schema.check(Schema.isNonEmpty())),
	assignee: Schema.optionalKey(Email),
	createdAt: Schema.DateFromString,
	status: TaskStatus,
	labels: Labels,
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
>()("TaskNotFound", { id: TaskId }) {}

/** Find a task by id, failing with `TaskNotFound`. */
export const findTask = (
	tasks: ReadonlyArray<Task>,
	id: TaskId,
): Effect.Effect<Task, TaskNotFound> => {
	const task = tasks.find((candidate) => candidate.id === id);
	return task === undefined ? Effect.fail(TaskNotFound.make({ id })) : Effect.succeed(task);
};

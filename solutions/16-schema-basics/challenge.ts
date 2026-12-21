import type { Effect } from "effect";
import { Result, Schema, SchemaIssue } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export const Priority = Schema.Literals(["low", "medium", "high"]);

/** What the payload of `GET /tasks/:id` should look like. */
export const exampleTask = {
	id: 1,
	title: "Write lesson 16",
	done: false,
	priority: "high",
	tags: ["docs"],
} as const;

// ---------------------------------------------------------------------------
// 1. The Task schema
// ---------------------------------------------------------------------------
// - id: integer
// - title: non-empty string
// - done: boolean
// - priority: `Priority`
// - estimateHours: OPTIONAL key, a finite number (the key may be absent)
// - tags: array of strings

export const Task = Schema.Struct({
	id: Schema.Int,
	title: Schema.NonEmptyString,
	done: Schema.Boolean,
	priority: Priority,
	estimateHours: Schema.optionalKey(Schema.Finite),
	tags: Schema.Array(Schema.String),
});

// ---------------------------------------------------------------------------
// 2. Derive the types from the schema (never write them twice!)
// ---------------------------------------------------------------------------

export type TaskType = typeof Task.Type;
export type TaskEncoded = typeof Task.Encoded;

// ---------------------------------------------------------------------------
// 3. Decode unknown input inside Effect
// ---------------------------------------------------------------------------

export const parseTask = (input: unknown): Effect.Effect<TaskType, Schema.SchemaError> =>
	Schema.decodeUnknownEffect(Task)(input);

// ---------------------------------------------------------------------------
// 4. Readable errors: every problem, as "path: message"
// ---------------------------------------------------------------------------
// Report ALL problems (not just the first) as `"<path joined with .>: <message>"`.
// For a failure at the root, the path is empty: use `"(root)"`.
// Return an empty array when the input is valid.

export const describeProblems = (input: unknown): ReadonlyArray<string> => {
	const result = Schema.decodeUnknownResult(Task)(input, { errors: "all" });
	if (Result.isSuccess(result)) {
		return [];
	}
	return SchemaIssue.makeFormatterStandardSchemaV1()(result.failure.issue).issues.map((issue) => {
		const path = (issue.path ?? []).map(String).join(".");
		return `${path === "" ? "(root)" : path}: ${issue.message}`;
	});
};

// ---------------------------------------------------------------------------
// 5. A paginated response
// ---------------------------------------------------------------------------
// { items: Task[], nextCursor?: string }  — `nextCursor` may be absent OR undefined

export const TaskPage = Schema.Struct({
	items: Schema.Array(Task),
	nextCursor: Schema.optional(Schema.String),
});

// ---------------------------------------------------------------------------
// 6. A schema-backed class
// ---------------------------------------------------------------------------
// Assignee: { name: non-empty string, email: string } with a `label` getter
// returning `"Ada <ada@example.com>"`.

export class Assignee extends Schema.Class<Assignee, { readonly brand: unique symbol }>("Assignee")(
	{
		name: Schema.NonEmptyString,
		email: Schema.String,
	},
) {
	get label(): string {
		return `${this.name} <${this.email}>`;
	}
}

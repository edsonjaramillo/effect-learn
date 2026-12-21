import { Effect, Schema } from "effect";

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
	// TODO
});

// ---------------------------------------------------------------------------
// 2. Derive the types from the schema (never write them twice!)
// ---------------------------------------------------------------------------

// TODO: replace these with `typeof Task.Type` / `typeof Task.Encoded`
export type TaskType = "TODO";
export type TaskEncoded = "TODO";

// ---------------------------------------------------------------------------
// 3. Decode unknown input inside Effect
// ---------------------------------------------------------------------------

export const parseTask = (_input: unknown): Effect.Effect<TaskType, Schema.SchemaError> =>
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 4. Readable errors: every problem, as "path: message"
// ---------------------------------------------------------------------------
// Report ALL problems (not just the first) as `"<path joined with .>: <message>"`.
// For a failure at the root, the path is empty: use `"(root)"`.
// Return an empty array when the input is valid.

export const describeProblems = (_input: unknown): ReadonlyArray<string> => {
	throw new Error("TODO");
};

// ---------------------------------------------------------------------------
// 5. A paginated response
// ---------------------------------------------------------------------------
// { items: Task[], nextCursor?: string }  — `nextCursor` may be absent OR undefined

export const TaskPage = Schema.Struct({
	// TODO
});

// ---------------------------------------------------------------------------
// 6. A schema-backed class
// ---------------------------------------------------------------------------
// Assignee: { name: non-empty string, email: string } with a `label` getter
// returning `"Ada <ada@example.com>"`.

export class Assignee extends Schema.Class<Assignee, { readonly brand: unique symbol }>("Assignee")(
	{
		// TODO: name + email fields
	},
) {
	// TODO: `label` getter
	get label(): string {
		throw new Error("TODO");
	}
}

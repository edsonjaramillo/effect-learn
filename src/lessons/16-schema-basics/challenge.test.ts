import { describe, expect, expectTypeOf, test } from "bun:test";

import { Effect, Schema } from "effect";

import type { TaskEncoded, TaskType } from "./challenge.ts";
import {
	Assignee,
	Priority,
	Task,
	TaskPage,
	describeProblems,
	exampleTask,
	parseTask,
} from "./challenge.ts";

// Pretend payloads came off the network: declaring them `unknown` is why we use
// `decodeUnknownSync` here (with typed input, `decodeSync` would be preferred).
const payload: unknown = exampleTask;
const withHours: unknown = { ...exampleTask, estimateHours: 2.5 };
const emptyPage: unknown = { items: [] };
const pageWithCursor: unknown = { items: [exampleTask], nextCursor: "abc" };
const pageWithUndefined: unknown = { items: [], nextCursor: undefined };
const pageBadItem: unknown = { items: [{ id: 1 }] };
const pageBadCursor: unknown = { items: [], nextCursor: 3 };
const adaPayload: unknown = { name: "Ada", email: "ada@example.com" };
const nameOnly: unknown = { name: "Ada" };

describe("16 — Schema basics", () => {
	test("1. Task accepts a valid payload", () => {
		const task = Schema.decodeUnknownSync(Task)(payload);
		expect(task).toStrictEqual({
			id: 1,
			title: "Write lesson 16",
			done: false,
			priority: "high",
			tags: ["docs"],
		});
	});

	test("1. estimateHours is an optional key", () => {
		const decoded = Schema.decodeUnknownSync(Task)(withHours);
		expect(decoded.estimateHours).toBe(2.5);
		const without = Schema.decodeUnknownSync(Task)(payload);
		expect("estimateHours" in without).toBe(false);
	});

	test("1. Task rejects bad payloads", () => {
		const is = Schema.is(Task);
		expect(is({ ...exampleTask, id: 1.5 })).toBe(false); // not an integer
		expect(is({ ...exampleTask, title: "" })).toBe(false);
		expect(is({ ...exampleTask, done: "yes" })).toBe(false);
		expect(is({ ...exampleTask, priority: "urgent" })).toBe(false);
		expect(is({ ...exampleTask, estimateHours: Number.POSITIVE_INFINITY })).toBe(false); // Finite
		expect(is({ ...exampleTask, tags: [1] })).toBe(false);
		expect(is(null)).toBe(false);
	});

	test("1. Priority is given", () => {
		expect(Schema.is(Priority)("low")).toBe(true);
		expect(Schema.is(Priority)("nope")).toBe(false);
	});

	test("2. derived types", () => {
		expectTypeOf<TaskType>().toEqualTypeOf<{
			readonly id: number;
			readonly title: string;
			readonly done: boolean;
			readonly priority: "low" | "medium" | "high";
			readonly estimateHours?: number;
			readonly tags: ReadonlyArray<string>;
		}>();
		// no transformations in this schema: wire format = domain format
		expectTypeOf<TaskEncoded>().toEqualTypeOf<TaskType>();
	});

	test("3. parseTask succeeds with the decoded value", async () => {
		const task = await Effect.runPromise(parseTask(exampleTask));
		expect(task.title).toBe("Write lesson 16");
	});

	test("3. parseTask fails with a SchemaError in the error channel", async () => {
		const error = await Effect.runPromise(Effect.flip(parseTask({ ...exampleTask, id: "1" })));
		expect(error._tag).toBe("SchemaError");
		expect(error.message).toContain("id");
	});

	test("4. describeProblems is empty for valid input", () => {
		expect(describeProblems(exampleTask)).toStrictEqual([]);
	});

	test("4. describeProblems reports every problem, not just the first", () => {
		const problems = describeProblems({
			id: 1.5,
			title: "",
			done: "yes",
			priority: "urgent",
			tags: ["ok", 2],
		});
		expect(problems).toHaveLength(5);
		expect(problems[0]).toStartWith("id: ");
		expect(problems[1]).toStartWith("title: ");
		expect(problems[2]).toStartWith("done: ");
		expect(problems[3]).toStartWith("priority: ");
		expect(problems[4]).toStartWith("tags.1: ");
		expect(problems[0]).toBe("id: Expected an integer");
	});

	test("4. describeProblems reports missing keys and non-objects", () => {
		expect(describeProblems({ id: 1 })).toStrictEqual([
			"title: Missing key",
			"done: Missing key",
			"priority: Missing key",
			"tags: Missing key",
		]);
		expect(describeProblems(null)).toStrictEqual(["(root): Expected object"]);
	});

	test("5. TaskPage: nextCursor may be absent or undefined", () => {
		const decode = Schema.decodeUnknownSync(TaskPage);
		expect(decode(emptyPage)).toStrictEqual({ items: [] });
		expect(decode(pageWithCursor).nextCursor).toBe("abc");
		expect(() => decode(pageWithUndefined)).not.toThrow();
		expect(() => decode(pageBadItem)).toThrow();
		expect(() => decode(pageBadCursor)).toThrow();
	});

	test("6. Assignee is a real class", () => {
		const ada = Schema.decodeUnknownSync(Assignee)(adaPayload);
		expect(ada).toBeInstanceOf(Assignee);
		expect(ada.label).toBe("Ada <ada@example.com>");
	});

	test("6. Assignee validates on construction and decoding", () => {
		expect(Assignee.make({ name: "Grace", email: "g@x.io" }).label).toBe("Grace <g@x.io>");
		expect(() => Assignee.make({ name: "", email: "g@x.io" })).toThrow();
		expect(() => Schema.decodeUnknownSync(Assignee)(nameOnly)).toThrow();
	});
});

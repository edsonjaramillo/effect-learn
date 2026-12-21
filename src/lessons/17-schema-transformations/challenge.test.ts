import { describe, expect, expectTypeOf, test } from "bun:test";

import type { Brand } from "effect";
import { Effect, Schema } from "effect";

import type { Task as TaskDomain, TaskDto } from "./challenge.ts";
import {
	Email,
	Labels,
	Task,
	TaskId,
	TaskIdFromString,
	TaskNotFound,
	TaskStatus,
	findTask,
} from "./challenge.ts";

const dto: TaskDto = {
	id: "42",
	title: "Ship lesson 17",
	assignee: "ada@example.com",
	createdAt: "2024-05-01T10:00:00.000Z",
	status: { _tag: "Done", completedAt: "2024-05-02T09:30:00.000Z" },
	labels: "docs,schema",
};

const id = (n: number) => Schema.decodeSync(TaskId)(n);

describe("17 — Schema transformations", () => {
	test("1. Email checks the shape", () => {
		const isEmail = Schema.is(Email);
		expect(isEmail("ada@example.com")).toBe(true);
		expect(isEmail("ada@")).toBe(false);
		expect(isEmail("not an email")).toBe(false);
		expect(isEmail(42)).toBe(false);
	});

	test("1. TaskId is a positive integer", () => {
		const isTaskId = Schema.is(TaskId);
		expect(isTaskId(1)).toBe(true);
		expect(isTaskId(0)).toBe(false);
		expect(isTaskId(-3)).toBe(false);
		expect(isTaskId(1.5)).toBe(false);
	});

	test("1. brands exist only in the types", () => {
		expectTypeOf<typeof Email.Type>().toEqualTypeOf<string & Brand.Brand<"Email">>();
		expectTypeOf<TaskId>().toEqualTypeOf<number & Brand.Brand<"TaskId">>();
		expectTypeOf<number>().not.toExtend<TaskId>();
		// at runtime a branded value is just the primitive
		expect<number>(id(7)).toBe(7);
	});

	test("2. TaskIdFromString decodes and encodes", () => {
		expect<number>(Schema.decodeSync(TaskIdFromString)("42")).toBe(42);
		expect(Schema.encodeSync(TaskIdFromString)(id(42))).toBe("42");
		expectTypeOf<typeof TaskIdFromString.Encoded>().toEqualTypeOf<string>();
		expectTypeOf<typeof TaskIdFromString.Type>().toEqualTypeOf<TaskId>();
	});

	test("2. TaskIdFromString rejects bad ids", () => {
		const decode = Schema.decodeSync(TaskIdFromString);
		expect(() => decode("abc")).toThrow();
		expect(() => decode("0")).toThrow();
		expect(() => decode("1.5")).toThrow();
		expect(() => decode("-4")).toThrow();
	});

	test("3. Labels decodes CSV (trim, drop empties) and encodes with a plain comma", () => {
		expect(Schema.decodeSync(Labels)("bug, ui ,, docs")).toStrictEqual(["bug", "ui", "docs"]);
		expect(Schema.decodeSync(Labels)("")).toStrictEqual([]);
		expect(Schema.encodeSync(Labels)(["a", "b"])).toBe("a,b");
		expect(Schema.encodeSync(Labels)([])).toBe("");
	});

	test("4. TaskStatus is a union of tagged structs", () => {
		const decode = Schema.decodeSync(TaskStatus);
		expect(decode({ _tag: "Todo" })).toStrictEqual({ _tag: "Todo" });
		const done = decode({ _tag: "Done", completedAt: "2024-05-02T09:30:00.000Z" });
		expect(done._tag).toBe("Done");
		if (done._tag === "Done") {
			expect(done.completedAt).toBeInstanceOf(Date);
			expect(done.completedAt.toISOString()).toBe("2024-05-02T09:30:00.000Z");
		}
		expectTypeOf<(typeof TaskStatus.Type)["_tag"]>().toEqualTypeOf<"Todo" | "Done">();
	});

	test("4. TaskStatus rejects unknown tags and missing fields", () => {
		const decodeUnknown = Schema.decodeUnknownSync(TaskStatus);
		const blocked: unknown = { _tag: "Blocked" };
		const noDate: unknown = { _tag: "Done" };
		const badDate: unknown = { _tag: "Done", completedAt: "yesterday" };
		expect(() => decodeUnknown(blocked)).toThrow();
		expect(() => decodeUnknown(noDate)).toThrow();
		expect(() => decodeUnknown(badDate)).toThrow();
	});

	test("5. Task decodes the DTO into domain values", () => {
		const task = Schema.decodeSync(Task)(dto);
		expect<number>(task.id).toBe(42);
		expect(task.title).toBe("Ship lesson 17");
		expect<string | undefined>(task.assignee).toBe("ada@example.com");
		expect(task.createdAt).toBeInstanceOf(Date);
		expect(task.createdAt.getTime()).toBe(Date.parse("2024-05-01T10:00:00.000Z"));
		expect(task.labels).toStrictEqual(["docs", "schema"]);
		expect(task.status._tag).toBe("Done");
	});

	test("5. Task round-trips: encode(decode(dto)) equals dto", () => {
		const task = Schema.decodeSync(Task)(dto);
		expect(Schema.encodeSync(Task)(task)).toStrictEqual(dto);

		const minimal: TaskDto = {
			id: "7",
			title: "Minimal",
			createdAt: "2024-01-01T00:00:00.000Z",
			status: { _tag: "Todo" },
			labels: "",
		};
		const decoded = Schema.decodeSync(Task)(minimal);
		expect("assignee" in decoded).toBe(false);
		expect(Schema.encodeSync(Task)(decoded)).toStrictEqual(minimal);
	});

	test("5. Task trims titles", () => {
		const task = Schema.decodeSync(Task)({ ...dto, title: "  Padded  " });
		expect(task.title).toBe("Padded");
	});

	test("5. Task rejects invalid DTOs", () => {
		const decode = Schema.decodeSync(Task);
		expect(() => decode({ ...dto, id: "x" })).toThrow();
		expect(() => decode({ ...dto, title: "   " })).toThrow();
		expect(() => decode({ ...dto, assignee: "nobody" })).toThrow();
		expect(() => decode({ ...dto, createdAt: "last tuesday" })).toThrow();
		expect(() => decode({ ...dto, status: { _tag: "Done", completedAt: "never" } })).toThrow();
	});

	test("5. Type vs Encoded", () => {
		expectTypeOf<TaskDomain["id"]>().toEqualTypeOf<TaskId>();
		expectTypeOf<TaskDomain["createdAt"]>().toEqualTypeOf<Date>();
		expectTypeOf<TaskDomain["labels"]>().toEqualTypeOf<ReadonlyArray<string>>();
		expectTypeOf<TaskDto["id"]>().toEqualTypeOf<string>();
		expectTypeOf<TaskDto["createdAt"]>().toEqualTypeOf<string>();
		expectTypeOf<TaskDto["labels"]>().toEqualTypeOf<string>();
	});

	test("6. TaskNotFound is a yieldable, tagged, schema-backed error", async () => {
		const program = Effect.gen(function* () {
			const missing = TaskNotFound.make({ id: id(9) });
			return yield* missing; // errors are yieldable
		});
		const error = await Effect.runPromise(program.pipe(Effect.flip));
		expect(error._tag).toBe("TaskNotFound");
		expect<number>(error.id).toBe(9);
	});

	test("6. TaskNotFound encodes to a JSON-safe wire shape", () => {
		const wire = Schema.encodeSync(TaskNotFound)(TaskNotFound.make({ id: id(9) }));
		expect(wire).toStrictEqual({ _tag: "TaskNotFound", id: 9 });
	});

	test("6. findTask succeeds or fails with TaskNotFound", async () => {
		const tasks = [Schema.decodeSync(Task)(dto)];
		expect((await Effect.runPromise(findTask(tasks, id(42)))).title).toBe("Ship lesson 17");

		const recovered = await Effect.runPromise(
			findTask(tasks, id(1)).pipe(
				Effect.catchTag("TaskNotFound", (e) => Effect.succeed(`missing ${e.id}`)),
			),
		);
		expect(recovered).toBe("missing 1");
	});
});

import { describe, expect, expectTypeOf, test } from "bun:test";

import { Effect, Exit } from "effect";

import type { Deps, NotFound, RenameA, RenameE, Task } from "./challenge.ts";
import { createMany, createTask, freshId, renameTask, validateTitle } from "./challenge.ts";

const makeDeps = (options: { readonly ids?: ReadonlyArray<number> } = {}) => {
	const events: Array<string> = [];
	let calls = 0;
	const store = new Map<number, Task>([[7, { id: 7, title: "Old title", done: false }]]);
	const deps: Deps = {
		nextId: Effect.sync(() => {
			const id = options.ids?.[calls] ?? calls + 1;
			calls += 1;
			events.push(`nextId:${id}`);
			return id;
		}),
		log: (message) =>
			Effect.sync(() => {
				events.push(`log:${message}`);
			}),
		findTask: (id) => {
			const task = store.get(id);
			return task === undefined
				? Effect.fail({ reason: "not-found", id } as const)
				: Effect.succeed(task);
		},
	};
	return { deps, events };
};

describe("03 — Effect.gen", () => {
	test("1. createTask builds, logs and returns the task", () => {
		const { deps, events } = makeDeps();
		expect(Effect.runSync(createTask("  Buy milk ", deps))).toStrictEqual({
			id: 1,
			title: "Buy milk",
			done: false,
		});
		expect(events).toStrictEqual(["nextId:1", "log:created #1"]);
	});

	test("1. createTask exits early on blank input", () => {
		const { deps, events } = makeDeps();
		expect(Effect.runSyncExit(createTask("   ", deps))).toStrictEqual(
			Exit.fail("Title cannot be empty"),
		);
		expect(events).toStrictEqual([]);
	});

	test("1. createTask is lazy", () => {
		const { deps, events } = makeDeps();
		const program = createTask("Buy milk", deps);
		expect(events).toStrictEqual([]);
		Effect.runSync(program);
		Effect.runSync(program);
		expect(events).toStrictEqual(["nextId:1", "log:created #1", "nextId:2", "log:created #2"]);
	});

	test("2. validateTitle", () => {
		expect(Effect.runSync(validateTitle("  ok  "))).toBe("ok");
		expect(Effect.runSyncExit(validateTitle(" "))).toStrictEqual(
			Exit.fail("Title cannot be empty"),
		);
		expect(Effect.runSyncExit(validateTitle("x".repeat(21)))).toStrictEqual(
			Exit.fail("Title too long"),
		);
		expect(Effect.runSync(validateTitle("x".repeat(20)))).toBe("x".repeat(20));
	});

	test("3. createMany creates in order", () => {
		const { deps } = makeDeps();
		const tasks = Effect.runSync(createMany(["a", "b", "c"], deps));
		expect(tasks.map((t) => [t.id, t.title])).toStrictEqual([
			[1, "a"],
			[2, "b"],
			[3, "c"],
		]);
	});

	test("3. createMany stops at the first failure", () => {
		const { deps, events } = makeDeps();
		const exit = Effect.runSyncExit(createMany(["a", " ", "c"], deps));
		expect(exit).toStrictEqual(Exit.fail("Title cannot be empty"));
		// "c" was never touched: only "a" consumed an id
		expect(events).toStrictEqual(["nextId:1", "log:created #1"]);
	});

	test("3. createMany of nothing", () => {
		const { deps } = makeDeps();
		expect(Effect.runSync(createMany([], deps))).toStrictEqual([]);
	});

	test("3. freshId skips taken ids", () => {
		const { deps, events } = makeDeps({ ids: [1, 2, 3, 4] });
		expect(Effect.runSync(freshId(new Set([1, 2, 3]), deps))).toBe(4);
		expect(events).toStrictEqual(["nextId:1", "nextId:2", "nextId:3", "nextId:4"]);
	});

	test("3. freshId returns the first id when it is free", () => {
		const { deps, events } = makeDeps({ ids: [9] });
		expect(Effect.runSync(freshId(new Set([1]), deps))).toBe(9);
		expect(events).toStrictEqual(["nextId:9"]);
	});

	test("4. renameTask", () => {
		const { deps, events } = makeDeps();
		expect(Effect.runSync(renameTask(7, "  New title ", deps))).toStrictEqual({
			id: 7,
			title: "New title",
			done: false,
		});
		expect(events).toStrictEqual(["log:renamed #7"]);
	});

	test("4. renameTask fails with either error", () => {
		const { deps } = makeDeps();
		expect(Effect.runSyncExit(renameTask(99, "x", deps))).toStrictEqual(
			Exit.fail({ reason: "not-found", id: 99 }),
		);
		expect(Effect.runSyncExit(renameTask(7, "  ", deps))).toStrictEqual(
			Exit.fail("Title cannot be empty"),
		);
	});

	test("5. inferred types", () => {
		expectTypeOf<RenameE>().toEqualTypeOf<string | NotFound>();
		expectTypeOf<RenameA>().toExtend<Task>();
	});
});

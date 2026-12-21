import { describe, expect, expectTypeOf, test } from "bun:test";

import { Effect, Exit } from "effect";

import type { Deps, NestedSuccess, Task } from "./challenge.ts";
import {
	createTask,
	createTaskAck,
	createTaskLogged,
	dashboardStruct,
	dashboardTuple,
	formatSummary,
	nested,
	processInput,
	shout,
	shoutDataFirst,
} from "./challenge.ts";

/** Deps that record everything that happens, in order. */
const makeDeps = () => {
	const events: Array<string> = [];
	let id = 0;
	const deps: Deps = {
		nextId: Effect.sync(() => {
			id += 1;
			events.push(`nextId:${id}`);
			return id;
		}),
		log: (message) =>
			Effect.sync(() => {
				events.push(`log:${message}`);
			}),
	};
	return { deps, events };
};

describe("02 — Composition", () => {
	test("1. shout (pipe + map)", () => {
		expect(Effect.runSync(shout("buy milk"))).toBe("BUY MILK");
	});

	test("2. shoutDataFirst", () => {
		expect(Effect.runSync(shoutDataFirst("buy milk"))).toBe("BUY MILK");
	});

	test("3. nested is Effect<Effect<Task>>", () => {
		expectTypeOf<NestedSuccess>().toEqualTypeOf<Effect.Effect<Task>>();
		expectTypeOf<Effect.Success<typeof nested>>().toEqualTypeOf<NestedSuccess>();
		// At runtime you really do get an Effect back, not a Task:
		const inner = Effect.runSync(nested);
		expect(Effect.isEffect(inner)).toBe(true);
	});

	test("4. createTask builds a task with a fresh id", () => {
		const { deps } = makeDeps();
		expect(Effect.runSync(createTask("  Buy milk ", deps))).toStrictEqual({
			id: 1,
			title: "Buy milk",
			done: false,
		});
		expectTypeOf(createTask).returns.toEqualTypeOf<Effect.Effect<Task, string>>();
	});

	test("4. createTask does not consume an id when validation fails", () => {
		const { deps, events } = makeDeps();
		const exit = Effect.runSyncExit(createTask("   ", deps));
		expect(exit).toStrictEqual(Exit.fail("Title cannot be empty"));
		expect(events).toStrictEqual([]);
	});

	test("5. createTaskLogged taps without changing the result", () => {
		const { deps, events } = makeDeps();
		const task = Effect.runSync(createTaskLogged("Buy milk", deps));
		expect(task).toStrictEqual({ id: 1, title: "Buy milk", done: false });
		expect(events).toStrictEqual(["nextId:1", "log:created #1"]);
	});

	test("5. createTaskLogged does not log on failure", () => {
		const { deps, events } = makeDeps();
		const exit = Effect.runSyncExit(createTaskLogged("", deps));
		expect(Exit.isFailure(exit)).toBe(true);
		expect(events).toStrictEqual([]);
	});

	test("5. createTaskAck replaces the value", () => {
		const { deps } = makeDeps();
		expect(Effect.runSync(createTaskAck("Buy milk", deps))).toBe("ok");
		expectTypeOf(createTaskAck).returns.toEqualTypeOf<Effect.Effect<"ok", string>>();
	});

	test("6. dashboardTuple runs sequentially, in order", () => {
		const events: Array<string> = [];
		const total = Effect.sync(() => {
			events.push("total");
			return 3;
		});
		const user = Effect.sync(() => {
			events.push("user");
			return "ada";
		});
		expect(Effect.runSync(dashboardTuple(total, user))).toStrictEqual([3, "ada"]);
		expect(events).toStrictEqual(["total", "user"]);
	});

	test("6. dashboardStruct", () => {
		const result = Effect.runSync(dashboardStruct(Effect.succeed(3), Effect.succeed("ada")));
		expect(result).toStrictEqual({ total: 3, user: "ada" });
	});

	test("7. formatSummary", () => {
		expect(formatSummary({ id: 2, title: "Ship", done: true })).toBe("#2 [x] Ship");
	});

	test("7. processInput runs the full pipeline", () => {
		const { deps, events } = makeDeps();
		expect(Effect.runSync(processInput("  Buy milk  ", deps))).toBe("#1 [ ] Buy milk");
		expect(events).toStrictEqual(["nextId:1", "log:created #1"]);
	});

	test("7. processInput fails on blank input", () => {
		const { deps } = makeDeps();
		expect(Effect.runSyncExit(processInput("  ", deps))).toStrictEqual(
			Exit.fail("Title cannot be empty"),
		);
	});
});

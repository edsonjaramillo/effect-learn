import { describe, expect, expectTypeOf, test } from "bun:test";

import { Effect, Exit } from "effect";

import type { LoadTasksR, Task, ValidateE, WelcomeA } from "./challenge.ts";
import { fakeApi, loadTasks, main, makeIdGenerator, validateTitle, welcome } from "./challenge.ts";

describe("01 — What is an Effect?", () => {
	test("1. welcome", () => {
		expect(Effect.runSync(welcome)).toBe("Welcome to Taskly");
	});

	test("2. id generator is lazy and re-runnable", () => {
		const gen = makeIdGenerator();
		expect(gen.peek()).toBe(0); // building it did nothing
		expect(Effect.runSync(gen.next)).toBe(1);
		expect(Effect.runSync(gen.next)).toBe(2);
		expect(Effect.runSync(gen.next)).toBe(3);
		expect(gen.peek()).toBe(3);
	});

	test("3. validateTitle succeeds with trimmed title", () => {
		expect(Effect.runSync(validateTitle("  Buy milk  "))).toBe("Buy milk");
	});

	test("3. validateTitle fails on blank title", () => {
		const exit = Effect.runSyncExit(validateTitle("   "));
		expect(exit).toStrictEqual(Exit.fail("Title cannot be empty"));
	});

	test("4. loadTasks is lazy", async () => {
		const before = fakeApi.calls;
		const program = loadTasks; // referencing it is not running it
		expect(fakeApi.calls).toBe(before);
		const tasks = await Effect.runPromise(program);
		expect(tasks).toHaveLength(2);
		expect(fakeApi.calls).toBe(before + 1);
		await Effect.runPromise(program);
		expect(fakeApi.calls).toBe(before + 2);
	});

	test("5. type-level", () => {
		expectTypeOf<WelcomeA>().toEqualTypeOf<string>();
		expectTypeOf<ValidateE>().toEqualTypeOf<string>();
		expectTypeOf<LoadTasksR>().toEqualTypeOf<never>();
		expectTypeOf<Effect.Success<typeof loadTasks>>().toEqualTypeOf<ReadonlyArray<Task>>();
	});

	test("6. main", async () => {
		expect(await main()).toBe(2);
	});
});

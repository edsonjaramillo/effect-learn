import { describe, expect, expectTypeOf, test } from "bun:test";

import type { Cause } from "effect";
import { Effect, Exit, Option, Result } from "effect";

import type { Priority, ReprioritizeA, ReprioritizeE, Task } from "./challenge.ts";
import {
	findTask,
	findUser,
	getTask,
	ownerName,
	parsePriority,
	priorityMessage,
	reprioritize,
	reprioritizeResult,
	titleOrUnknown,
} from "./challenge.ts";

describe("07 — Option and Result", () => {
	test("1. findTask / findUser return Options", () => {
		expect(Option.isSome(findTask(1))).toBe(true);
		expect(Option.isNone(findTask(404))).toBe(true);
		expect(Option.map(findUser(10), (u) => u.name)).toStrictEqual(Option.some("Ada"));
		expect(Option.isNone(findUser(99))).toBe(true);
	});

	test("2. titleOrUnknown", () => {
		expect(titleOrUnknown(2)).toBe("Build Taskly");
		expect(titleOrUnknown(404)).toBe("(unknown task)");
	});

	test("3. ownerName short-circuits on the first missing piece", () => {
		expect(ownerName(1)).toStrictEqual(Option.some("Ada"));
		expect(Option.isNone(ownerName(2))).toBe(true); // no ownerId
		expect(Option.isNone(ownerName(3))).toBe(true); // owner does not exist
		expect(Option.isNone(ownerName(404))).toBe(true); // no task
	});

	test("4. parsePriority", () => {
		expect(parsePriority("high")).toStrictEqual(Result.succeed("high"));
		expect(parsePriority("  MeDiUm ")).toStrictEqual(Result.succeed("medium"));
		expect(parsePriority(" urgent ")).toStrictEqual(Result.fail('Unknown priority: "urgent"'));
		expect(Result.isFailure(parsePriority(""))).toBe(true);
	});

	test("5. priorityMessage", () => {
		expect(priorityMessage("low")).toBe("Priority set to low");
		expect(priorityMessage("nope")).toBe('Unknown priority: "nope"');
	});

	test("6. getTask fails with NoSuchElementError", () => {
		expect(Effect.runSync(getTask(1)).title).toBe("Learn Effect");
		const error = Effect.runSync(Effect.flip(getTask(404)));
		expect(error._tag).toBe("NoSuchElementError");
	});

	test("7. reprioritize", () => {
		const updated = Effect.runSync(reprioritize(1, "LOW"));
		expect(updated).toStrictEqual({ id: 1, title: "Learn Effect", priority: "low", ownerId: 10 });

		expect(Effect.runSyncExit(reprioritize(1, "urgent"))).toStrictEqual(
			Exit.fail('Unknown priority: "urgent"'),
		);

		const missing = Effect.runSync(Effect.flip(reprioritize(404, "low")));
		expect(typeof missing === "string" ? missing : missing._tag).toBe("NoSuchElementError");
	});

	test("8. reprioritizeResult never fails, it returns a Result", () => {
		const ok = Effect.runSync(reprioritizeResult(2, "high"));
		expect(Result.isSuccess(ok) && ok.success.priority).toBe("high");

		const bad = Effect.runSync(reprioritizeResult(2, "x"));
		expect(bad).toStrictEqual(Result.fail('Unknown priority: "x"'));

		const missing = Effect.runSync(reprioritizeResult(404, "low"));
		expect(Result.isFailure(missing)).toBe(true);
	});

	test("9. type-level", () => {
		expectTypeOf<ReprioritizeA>().toEqualTypeOf<Task>();
		expectTypeOf<ReprioritizeE>().toEqualTypeOf<string | Cause.NoSuchElementError>();
		expectTypeOf(parsePriority("x")).toEqualTypeOf<Result.Result<Priority, string>>();
		expectTypeOf(reprioritizeResult(1, "x")).toEqualTypeOf<
			Effect.Effect<Result.Result<Task, string | Cause.NoSuchElementError>>
		>();
	});
});

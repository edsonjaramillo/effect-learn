import { describe, expect, expectTypeOf, test } from "bun:test";

import { Cause, Effect, Exit } from "effect";

import type { ApiError, Task } from "./challenge.ts";
import {
	createTask,
	DuplicateTitle,
	EmptyTitle,
	findTask,
	isValidTitle,
	MAX_TITLE,
	TaskNotFound,
	TitleTooLong,
	validateForApi,
	validateOrFallback,
	validateOrTag,
	validateOrMessage,
	validateOrUntitled,
	validateTitle,
} from "./challenge.ts";

/** Run and return the typed error (fails the test if it did not fail with one). */
const errorOf = <A, E>(effect: Effect.Effect<A, E>): E => {
	const exit = Effect.runSyncExit(effect);
	if (Exit.isSuccess(exit)) {
		throw new Error("expected a failure, got success");
	}
	const error = Cause.findErrorOption(exit.cause);
	if (error._tag === "None") {
		throw new Error("expected a typed error");
	}
	return error.value;
};

const tasks: ReadonlyArray<Task> = [
	{ id: 1, title: "Buy milk", done: false },
	{ id: 2, title: "Write docs", done: true },
];

describe("04 — Typed errors", () => {
	test("1. TaskNotFound", () => {
		const e = new TaskNotFound({ id: 5 });
		expect(e._tag).toBe("TaskNotFound");
		expect(e.id).toBe(5);
		expect(e).toBeInstanceOf(Error);
	});

	test("2. validateTitle success", () => {
		expect(Effect.runSync(validateTitle("  Ship it ", []))).toBe("Ship it");
	});

	test("2. validateTitle fails with each error", () => {
		expect(errorOf(validateTitle("  ", []))).toBeInstanceOf(EmptyTitle);
		const tooLong = errorOf(validateTitle("x".repeat(MAX_TITLE + 1), []));
		expect(tooLong).toBeInstanceOf(TitleTooLong);
		expect(tooLong).toMatchObject({ _tag: "TitleTooLong", max: MAX_TITLE, length: MAX_TITLE + 1 });
		const dup = errorOf(validateTitle(" Buy milk", ["Buy milk"]));
		expect(dup).toBeInstanceOf(DuplicateTitle);
		expect(dup).toMatchObject({ title: "Buy milk" });
	});

	test("2. validateTitle error type is the union", () => {
		expectTypeOf<Effect.Error<ReturnType<typeof validateTitle>>>().toEqualTypeOf<
			EmptyTitle | TitleTooLong | DuplicateTitle
		>();
	});

	test("2. findTask", () => {
		expect(Effect.runSync(findTask(2, tasks)).title).toBe("Write docs");
		const e = errorOf(findTask(9, tasks));
		expect(e).toBeInstanceOf(TaskNotFound);
		expect(e.id).toBe(9);
	});

	test("3. validateOrUntitled handles only EmptyTitle", () => {
		expect(Effect.runSync(validateOrUntitled("  ", []))).toBe("Untitled");
		expect(Effect.runSync(validateOrUntitled("ok", []))).toBe("ok");
		expect(errorOf(validateOrUntitled("x".repeat(30), []))).toBeInstanceOf(TitleTooLong);
		expect(errorOf(validateOrUntitled("a", ["a"]))).toBeInstanceOf(DuplicateTitle);
		expectTypeOf<Effect.Error<ReturnType<typeof validateOrUntitled>>>().toEqualTypeOf<
			TitleTooLong | DuplicateTitle
		>();
	});

	test("4. validateOrMessage handles all three", () => {
		expect(Effect.runSync(validateOrMessage("ok", []))).toBe("ok");
		expect(Effect.runSync(validateOrMessage("", []))).toBe("Please type a title");
		expect(Effect.runSync(validateOrMessage("x".repeat(25), []))).toBe(
			"Title is 25 chars, max is 20",
		);
		expect(Effect.runSync(validateOrMessage("a", ["a"]))).toBe('"a" already exists');
		expectTypeOf<Effect.Error<ReturnType<typeof validateOrMessage>>>().toEqualTypeOf<never>();
	});

	test("5. validateForApi maps errors", () => {
		expect(Effect.runSync(validateForApi("ok", []))).toBe("ok");
		expect(errorOf(validateForApi("", []))).toStrictEqual({ status: 400, message: "EmptyTitle" });
		expect(errorOf(validateForApi("x".repeat(30), []))).toStrictEqual({
			status: 400,
			message: "TitleTooLong",
		});
		expect(errorOf(validateForApi("a", ["a"]))).toStrictEqual({
			status: 409,
			message: "DuplicateTitle",
		});
		expectTypeOf<Effect.Error<ReturnType<typeof validateForApi>>>().toEqualTypeOf<ApiError>();
	});

	test("6. validateOrTag uses Effect.catch", () => {
		expect(Effect.runSync(validateOrTag("", []))).toBe("invalid:EmptyTitle");
		expect(Effect.runSync(validateOrTag("a", ["a"]))).toBe("invalid:DuplicateTitle");
		expect(Effect.runSync(validateOrTag("fine", []))).toBe("fine");
		expectTypeOf<Effect.Error<ReturnType<typeof validateOrTag>>>().toEqualTypeOf<never>();
	});

	test("6. validateOrFallback and isValidTitle", () => {
		expect(Effect.runSync(validateOrFallback("", []))).toBe("Untitled");
		expect(Effect.runSync(validateOrFallback("a", ["a"]))).toBe("Untitled");
		expect(Effect.runSync(validateOrFallback("fine", []))).toBe("fine");
		expect(Effect.runSync(isValidTitle("fine", []))).toBe(true);
		expect(Effect.runSync(isValidTitle("", []))).toBe(false);
		expect(Effect.runSync(isValidTitle("Buy milk", ["Buy milk"]))).toBe(false);
		expectTypeOf<Effect.Error<ReturnType<typeof isValidTitle>>>().toEqualTypeOf<never>();
	});

	test("7. createTask handles each error differently", () => {
		expect(Effect.runSync(createTask("  Ship it ", tasks))).toStrictEqual({
			id: 3,
			title: "Ship it",
			done: false,
		});
		expect(Effect.runSync(createTask("   ", tasks)).title).toBe("Untitled");
		expect(Effect.runSync(createTask("x".repeat(MAX_TITLE + 10), tasks)).title).toBe(
			"x".repeat(MAX_TITLE),
		);
		const e = errorOf(createTask("Buy milk", tasks));
		expect(e).toBeInstanceOf(DuplicateTitle);
		expect(e._tag).toBe("DuplicateTitle");
	});

	test("7. createTask leaves only DuplicateTitle in E", () => {
		expectTypeOf<Effect.Error<ReturnType<typeof createTask>>>().toEqualTypeOf<DuplicateTitle>();
		expectTypeOf<Effect.Success<ReturnType<typeof createTask>>>().toEqualTypeOf<Task>();
	});
});

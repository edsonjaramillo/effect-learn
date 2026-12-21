import { describe, expect, expectTypeOf, test } from "bun:test";

import { Cause, Effect, Exit } from "effect";

import type { Task } from "./challenge.ts";
import {
	advance,
	defectToMinusOne,
	describeExit,
	fetchTask,
	FetchFailed,
	InvalidJson,
	loadBundledConfig,
	parseJson,
	recoverAnything,
	runAndDescribe,
} from "./challenge.ts";

const task: Task = { id: 1, title: "Buy milk", done: false };

describe("05 — Errors vs defects", () => {
	test("1. parseJson succeeds", () => {
		expect(Effect.runSync(parseJson('{"a":1}'))).toStrictEqual({ a: 1 });
	});

	test("1. parseJson maps a throw to InvalidJson", () => {
		const exit = Effect.runSyncExit(parseJson("{nope"));
		expect(Exit.isFailure(exit)).toBe(true);
		if (Exit.isFailure(exit)) {
			const error = Cause.findErrorOption(exit.cause);
			expect(error._tag).toBe("Some");
			const value = error._tag === "Some" ? error.value : undefined;
			expect(value).toBeInstanceOf(InvalidJson);
			expect(value).toMatchObject({
				_tag: "InvalidJson",
				input: "{nope",
				cause: expect.any(SyntaxError),
			});
		}
		expectTypeOf<Effect.Error<ReturnType<typeof parseJson>>>().toEqualTypeOf<InvalidJson>();
	});

	test("2. fetchTask is lazy and succeeds", async () => {
		let calls = 0;
		const api = (id: number) => {
			calls += 1;
			return Promise.resolve({ ...task, id });
		};
		const program = fetchTask(api, 7);
		expect(calls).toBe(0);
		expect(await Effect.runPromise(program)).toStrictEqual({ ...task, id: 7 });
		expect(calls).toBe(1);
	});

	test("2. fetchTask maps a rejection to FetchFailed", async () => {
		const boom = new Error("network down");
		const exit = await Effect.runPromiseExit(fetchTask(() => Promise.reject(boom), 3));
		expect(Exit.isFailure(exit)).toBe(true);
		if (Exit.isFailure(exit)) {
			const error = Cause.findErrorOption(exit.cause);
			const value = error._tag === "Some" ? error.value : undefined;
			expect(value).toBeInstanceOf(FetchFailed);
			expect(value).toMatchObject({ _tag: "FetchFailed", id: 3, cause: boom });
		}
		expectTypeOf<Effect.Error<ReturnType<typeof fetchTask>>>().toEqualTypeOf<FetchFailed>();
	});

	test("3. advance", () => {
		expect(Effect.runSync(advance("todo"))).toBe("doing");
		expect(Effect.runSync(advance("doing"))).toBe("done");
	});

	test("3. advance dies on unknown status (a defect, not an error)", () => {
		const exit = Effect.runSyncExit(advance("archived"));
		expect(Exit.isFailure(exit)).toBe(true);
		if (Exit.isFailure(exit)) {
			expect(Cause.hasDies(exit.cause)).toBe(true);
			expect(Cause.hasFails(exit.cause)).toBe(false);
			expect(String(Cause.squash(exit.cause))).toContain("Unknown status: archived");
		}
		expectTypeOf<Effect.Error<ReturnType<typeof advance>>>().toEqualTypeOf<never>();
	});

	test("3. loadBundledConfig turns InvalidJson into a defect", () => {
		expect(Effect.runSync(loadBundledConfig('{"ok":true}'))).toStrictEqual({ ok: true });
		const exit = Effect.runSyncExit(loadBundledConfig("{bad"));
		expect(Exit.isFailure(exit)).toBe(true);
		if (Exit.isFailure(exit)) {
			expect(Cause.hasDies(exit.cause)).toBe(true);
			expect(Cause.hasFails(exit.cause)).toBe(false);
		}
		expectTypeOf<Effect.Error<ReturnType<typeof loadBundledConfig>>>().toEqualTypeOf<never>();
	});

	test("4. describeExit", () => {
		expect(describeExit(Exit.succeed(task))).toBe("ok:Buy milk");
		expect(describeExit(Exit.fail(new FetchFailed({ id: 1, cause: "x" })))).toBe(
			"error:FetchFailed",
		);
		expect(describeExit(Exit.die(new Error("kaboom")))).toBe("defect:kaboom");
	});

	test("4. runAndDescribe never rejects", async () => {
		expect(await runAndDescribe(Effect.succeed(task))).toBe("ok:Buy milk");
		expect(await runAndDescribe(fetchTask(() => Promise.reject(new Error("x")), 1))).toBe(
			"error:FetchFailed",
		);
		expect(await runAndDescribe(Effect.die(new Error("bug")))).toBe("defect:bug");
	});

	test("5. defectToMinusOne only recovers defects", () => {
		expect(Effect.runSync(defectToMinusOne(Effect.die("bug")))).toBe(-1);
		expect(Effect.runSync(defectToMinusOne(Effect.succeed(5)))).toBe(5);
		expect(Effect.runSyncExit(defectToMinusOne(Effect.fail("nope")))).toStrictEqual(
			Exit.fail("nope"),
		);
	});

	test("5. recoverAnything recovers errors and defects", () => {
		expect(Effect.runSync(recoverAnything(Effect.succeed(5)))).toBe("5");
		expect(Effect.runSync(recoverAnything(Effect.fail("nope")))).toBe("recovered: nope");
		expect(Effect.runSync(recoverAnything(Effect.die("boom")))).toBe("recovered: boom");
		expectTypeOf<Effect.Error<ReturnType<typeof recoverAnything>>>().toEqualTypeOf<never>();
	});
});

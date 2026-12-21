import { describe, expect, expectTypeOf, test } from "bun:test";

import { Equal, Hash, Result } from "effect";

import type { DoneStatus, StatusTag } from "./challenge.ts";
import {
	completionTimes,
	dedupeTasks,
	isOpen,
	isSameTask,
	runEvents,
	statusLabel,
	Task,
	TaskEvent,
	TaskStatus,
	transition,
} from "./challenge.ts";

const t = (id: number, title: string, labels: ReadonlyArray<string> = []) =>
	new Task({ id, title, labels });

describe("08 — Data and Match", () => {
	test("1. Data.Class gives structural equality (and hashing)", () => {
		const a = t(1, "Write", ["docs"]);
		const b = t(1, "Write", ["docs"]);
		expect(a === b).toBe(false);
		expect(isSameTask(a, b)).toBe(true);
		expect(Hash.hash(a)).toBe(Hash.hash(b));
		expect(isSameTask(a, t(1, "Write", ["code"]))).toBe(false);
		expect(isSameTask(a, t(2, "Write", ["docs"]))).toBe(false);
	});

	test("2. dedupeTasks keeps the first of each structural duplicate", () => {
		const first = t(1, "A");
		const result = dedupeTasks([first, t(2, "B"), t(1, "A"), t(2, "B", ["x"]), t(1, "A")]);
		expect(result).toHaveLength(3);
		expect(result[0]).toBe(first);
		expect(result.map((x) => x.id)).toStrictEqual([1, 2, 2]);
	});

	test("3. statusLabel", () => {
		expect(statusLabel(TaskStatus.Todo())).toBe("To do");
		expect(statusLabel(TaskStatus.InProgress())).toBe("In progress");
		expect(statusLabel(TaskStatus.Done({ completedAt: 42 }))).toBe("Done at 42");
		expect(statusLabel(TaskStatus.Archived())).toBe("Archived");
	});

	test("4. isOpen", () => {
		expect(isOpen(TaskStatus.Todo())).toBe(true);
		expect(isOpen(TaskStatus.InProgress())).toBe(true);
		expect(isOpen(TaskStatus.Done({ completedAt: 1 }))).toBe(false);
		expect(isOpen(TaskStatus.Archived())).toBe(false);
	});

	test("5. completionTimes", () => {
		expect(
			completionTimes([
				TaskStatus.Todo(),
				TaskStatus.Done({ completedAt: 5 }),
				TaskStatus.Archived(),
				TaskStatus.Done({ completedAt: 9 }),
			]),
		).toStrictEqual([5, 9]);
	});

	test("6. transition: valid moves", () => {
		expect(transition(TaskStatus.Todo(), TaskEvent.Start())).toStrictEqual(
			Result.succeed(TaskStatus.InProgress()),
		);
		const done = transition(TaskStatus.InProgress(), TaskEvent.Complete({ at: 100 }));
		expect(
			Result.isSuccess(done) && Equal.equals(done.success, TaskStatus.Done({ completedAt: 100 })),
		).toBe(true);
		expect(transition(TaskStatus.Done({ completedAt: 1 }), TaskEvent.Archive())).toStrictEqual(
			Result.succeed(TaskStatus.Archived()),
		);
		expect(transition(TaskStatus.Done({ completedAt: 1 }), TaskEvent.Reopen())).toStrictEqual(
			Result.succeed(TaskStatus.InProgress()),
		);
	});

	test("6. transition: invalid moves", () => {
		expect(transition(TaskStatus.Todo(), TaskEvent.Complete({ at: 1 }))).toStrictEqual(
			Result.fail("Invalid transition: Todo -> Complete"),
		);
		expect(transition(TaskStatus.Archived(), TaskEvent.Reopen())).toStrictEqual(
			Result.fail("Invalid transition: Archived -> Reopen"),
		);
		expect(transition(TaskStatus.InProgress(), TaskEvent.Start())).toStrictEqual(
			Result.fail("Invalid transition: InProgress -> Start"),
		);
	});

	test("6. runEvents stops at the first invalid event", () => {
		const ok = runEvents(TaskStatus.Todo(), [
			TaskEvent.Start(),
			TaskEvent.Complete({ at: 7 }),
			TaskEvent.Archive(),
		]);
		expect(ok).toStrictEqual(Result.succeed(TaskStatus.Archived()));

		const bad = runEvents(TaskStatus.Todo(), [
			TaskEvent.Start(),
			TaskEvent.Archive(),
			TaskEvent.Complete({ at: 7 }),
		]);
		expect(bad).toStrictEqual(Result.fail("Invalid transition: InProgress -> Archive"));
	});

	test("7. type-level", () => {
		expectTypeOf<StatusTag>().toEqualTypeOf<"Todo" | "InProgress" | "Done" | "Archived">();
		expectTypeOf<DoneStatus>().toEqualTypeOf<{
			readonly _tag: "Done";
			readonly completedAt: number;
		}>();
	});
});

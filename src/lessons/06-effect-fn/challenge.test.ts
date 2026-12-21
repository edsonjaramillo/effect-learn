import { describe, expect, expectTypeOf, test } from "bun:test";

import { Context, Effect, Exit, Logger, References, Tracer } from "effect";

import type { Deps, Task } from "./challenge.ts";
import {
	completeTask,
	countOpen,
	createTask,
	createTaskPlain,
	importTitles,
	loadTitle,
} from "./challenge.ts";

interface Entry {
	readonly level: string;
	readonly message: string;
	readonly source: string | undefined;
	/** Name of the span the log line was emitted in (if any). */
	readonly span: string | undefined;
}

const sourceOf = (annotations: object): string | undefined => {
	const source = Object.entries(annotations).find(([key]) => key === "source")?.[1];
	return typeof source === "string" ? source : undefined;
};

const spanNameOf = (context: Context.Context<never>): string | undefined => {
	const parent = Context.getOption(context, Tracer.ParentSpan);
	return parent._tag === "Some" && parent.value._tag === "Span" ? parent.value.name : undefined;
};

/** The typed error of a failed Exit. (`Exit.fail(...)` comparisons do not work here: see README.) */
const errorOf = <A, E>(exit: Exit.Exit<A, E>): E | undefined => {
	const error = Exit.findErrorOption(exit);
	return error._tag === "Some" ? error.value : undefined;
};

/** Runs an effect with a custom Logger that records every log line instead of printing. */
const withLogs = <A, E>(effect: Effect.Effect<A, E>) => {
	const logs: Array<Entry> = [];
	const logger = Logger.make<unknown, void>(({ message, logLevel, fiber }) => {
		logs.push({
			level: logLevel,
			message: Array.isArray(message) ? message.join(" ") : String(message),
			source: sourceOf(fiber.getRef(References.CurrentLogAnnotations)),
			span: spanNameOf(fiber.context),
		});
	});
	const exit = Effect.runSyncExit(
		effect.pipe(
			Effect.provideService(References.MinimumLogLevel, "Debug"),
			Effect.provide(Logger.layer([logger])),
		),
	);
	return { exit, logs };
};

/** Deps whose `nextId` also records the name of the span it runs in. */
const makeDeps = () => {
	const spans: Array<string | undefined> = [];
	let id = 0;
	const deps: Deps = {
		nextId: Effect.gen(function* () {
			const span = yield* Effect.option(Effect.currentSpan);
			spans.push(span._tag === "Some" ? span.value.name : undefined);
			id += 1;
			return id;
		}),
	};
	return { deps, spans };
};

describe("06 — Effect.fn and logging", () => {
	test("1. createTask behaves like createTaskPlain", () => {
		const { deps } = makeDeps();
		const { exit, logs } = withLogs(createTask("  Buy milk ", deps));
		expect(exit).toStrictEqual(Exit.succeed({ id: 1, title: "Buy milk", done: false }));
		expect(logs).toHaveLength(1);
		expect(Effect.runSync(createTaskPlain("  x ", makeDeps().deps)).title).toBe("x");
	});

	test("1. createTask fails on blank titles without logging", () => {
		const { deps } = makeDeps();
		const { exit, logs } = withLogs(createTask("  ", deps));
		expect(errorOf(exit)).toBe("Title cannot be empty");
		expect(logs).toHaveLength(0);
	});

	test("1. createTask logs at info level", () => {
		const { deps } = makeDeps();
		const { logs } = withLogs(createTask("Buy milk", deps));
		expect(logs.map((l) => [l.level, l.message])).toStrictEqual([["Info", "created task 1"]]);
	});

	test("1. createTask runs inside a span named createTask", () => {
		const { deps, spans } = makeDeps();
		withLogs(createTask("Buy milk", deps));
		expect(spans).toStrictEqual(["createTask"]);
		expectTypeOf(createTask).returns.toExtend<Effect.Effect<Task, string>>();
	});

	test("2. completeTask", () => {
		const open: Task = { id: 4, title: "Ship", done: false };
		const first = withLogs(completeTask(open));
		expect(first.exit).toStrictEqual(Exit.succeed({ ...open, done: true }));
		expect(first.logs.map((l) => [l.level, l.message])).toStrictEqual([
			["Info", "completed task 4"],
		]);

		const again = withLogs(completeTask({ ...open, done: true }));
		expect(again.exit).toStrictEqual(Exit.succeed({ ...open, done: true }));
		expect(again.logs.map((l) => [l.level, l.message])).toStrictEqual([
			["Warn", "task 4 is already done"],
		]);
		expectTypeOf(completeTask).returns.toEqualTypeOf<Effect.Effect<Task>>();
	});

	test("3. importTitles skips blanks and annotates every line", () => {
		const { deps, spans } = makeDeps();
		const { exit, logs } = withLogs(importTitles(["a", " ", "b"], deps));
		expect(exit).toStrictEqual(
			Exit.succeed([
				{ id: 1, title: "a", done: false },
				{ id: 2, title: "b", done: false },
			]),
		);
		expect(logs.map((l) => [l.level, l.message])).toStrictEqual([
			["Info", "created task 1"],
			["Warn", "skipping blank title"],
			["Info", "created task 2"],
			["Info", "imported 2 tasks"],
		]);
		expect(logs.every((l) => l.source === "import")).toBe(true);
		// nested Effect.fn calls nest their spans: nextId ran in `createTask`
		expect(spans).toStrictEqual(["createTask", "createTask"]);
	});

	test("4. loadTitle runs inside a span with an attribute", () => {
		const probe = Effect.gen(function* () {
			const span = yield* Effect.orDie(Effect.currentSpan);
			return `${span.name}:${String(span.attributes.get("source"))}`;
		});
		expect(Effect.runSync(loadTitle(probe))).toBe("loadTitle:api");
	});

	test("5. countOpen", () => {
		const tasks: ReadonlyArray<Task> = [
			{ id: 1, title: "a", done: false },
			{ id: 2, title: "b", done: true },
			{ id: 3, title: "c", done: false },
		];
		const { exit, logs } = withLogs(countOpen(tasks));
		expect(exit).toStrictEqual(Exit.succeed(2));
		expect(logs.map((l) => [l.level, l.message])).toStrictEqual([["Debug", "counting"]]);
		expectTypeOf(countOpen).returns.toEqualTypeOf<Effect.Effect<number>>();
	});

	test("5. countOpen creates no span (unlike a named Effect.fn)", () => {
		const { logs } = withLogs(countOpen([]));
		expect(logs.map((l) => [l.message, l.span])).toStrictEqual([["counting", undefined]]);
		// sanity check: a named Effect.fn does log inside its own span
		const { deps } = makeDeps();
		expect(withLogs(createTask("x", deps)).logs.map((l) => l.span)).toStrictEqual(["createTask"]);
	});
});

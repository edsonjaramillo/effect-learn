import { beforeEach, describe, expect, expectTypeOf, test } from "bun:test";

import { Effect, Layer } from "effect";

import type { AppLiveR, AppWithLoggerOut, DbLiveR, TaskServiceLiveR } from "./challenge.ts";
import {
	AppLive,
	AppTest,
	AppWithLoggerLive,
	Db,
	DbLive,
	EmptyTitle,
	Logger,
	LoggerLive,
	LoggerTest,
	logSink,
	main,
	program,
	stats,
	TaskRepo,
	TaskRepoLive,
	TaskRepoTest,
	TaskService,
	TaskServiceLive,
} from "./challenge.ts";

// Captured at module load, before any hook resets the counters: defining the layers must build nothing.
const loggerBuiltAtImport = stats.loggerBuilt;

beforeEach(() => {
	logSink.length = 0;
	stats.loggerBuilt = 0;
	stats.dbOpened = 0;
});

describe("10 — Layers", () => {
	test("1. LoggerLive builds lazily, once per use, and writes to logSink", () => {
		expect(loggerBuiltAtImport).toBe(0); // defining the layer built nothing
		const prog = Logger.use((l) => l.log("hello"));
		Effect.runSync(Effect.provide(prog, LoggerLive));
		expect(logSink).toStrictEqual(["hello"]);
		expect(stats.loggerBuilt).toBe(1);
	});

	test("2. DbLive needs Logger, connects once, keeps insertion order", () => {
		const prog = Effect.gen(function* () {
			const db = yield* Db;
			yield* db.insert({ id: "a", title: "A" });
			yield* db.insert({ id: "b", title: "B" });
			return yield* db.selectAll;
		});
		const tasks = Effect.runSync(Effect.provide(prog, DbLive.pipe(Layer.provide(LoggerLive))));
		expect(tasks.map((t) => t.id)).toStrictEqual(["a", "b"]);
		expect(logSink).toStrictEqual(["db:connected", "db:insert a", "db:insert b"]);
		expect(stats.dbOpened).toBe(1);
	});

	test("3. TaskRepoLive numbers tasks and goes through the db", () => {
		const prog = Effect.gen(function* () {
			const repo = yield* TaskRepo;
			const first = yield* repo.add("One");
			const second = yield* repo.add("Two");
			return [first, second, yield* repo.list] as const;
		});
		const [first, second, all] = Effect.runSync(
			Effect.provide(prog, TaskRepoLive.pipe(Layer.provide(DbLive), Layer.provide(LoggerLive))),
		);
		expect(first).toStrictEqual({ id: "task-1", title: "One" });
		expect(second.id).toBe("task-2");
		expect(all).toHaveLength(2);
		expect(logSink).toContain("db:insert task-2");
	});

	test("4. TaskServiceLive validates titles and logs", () => {
		const prog = Effect.gen(function* () {
			const service = yield* TaskService;
			const task = yield* service.create("  Write docs ");
			const failure = yield* Effect.flip(service.create("   "));
			return [task, failure, yield* service.count] as const;
		});
		const [task, failure, count] = Effect.runSync(Effect.provide(prog, AppLive));
		expect(task.title).toBe("Write docs");
		expect(failure).toBeInstanceOf(EmptyTitle);
		expect(count).toBe(1);
		expect(logSink).toContain("service:create Write docs");
	});

	test("5. AppLive shares ONE Logger and ONE Db across the whole graph", () => {
		Effect.runSync(Effect.provide(program, AppLive));
		expect(stats.loggerBuilt).toBe(1);
		expect(stats.dbOpened).toBe(1);
		expect(logSink).toStrictEqual([
			"db:connected",
			"service:create Write docs",
			"db:insert task-1",
			"service:create Ship it",
			"db:insert task-2",
		]);
	});

	test("5. each Effect.provide builds the layer afresh", () => {
		Effect.runSync(Effect.provide(program, AppLive));
		Effect.runSync(Effect.provide(program, AppLive));
		expect(stats.loggerBuilt).toBe(2);
		expect(stats.dbOpened).toBe(2);
	});

	test("6. AppWithLoggerLive also exposes the Logger", () => {
		const prog = Effect.gen(function* () {
			const service = yield* TaskService;
			const logger = yield* Logger;
			yield* service.create("X");
			yield* logger.log("from outside");
			return yield* service.count;
		});
		expect(Effect.runSync(Effect.provide(prog, AppWithLoggerLive))).toBe(1);
		expect(logSink.at(-1)).toBe("from outside");
		expect(stats.loggerBuilt).toBe(1);
	});

	test("7. AppTest touches no real infrastructure", () => {
		expect(Effect.runSync(Effect.provide(program, AppTest))).toBe(2);
		expect(logSink).toHaveLength(0);
		expect(stats.loggerBuilt).toBe(0);
		expect(stats.dbOpened).toBe(0);
	});

	test("7. TaskRepoTest / LoggerTest are standalone layers", () => {
		const prog = Effect.gen(function* () {
			const repo = yield* TaskRepo;
			const logger = yield* Logger;
			yield* logger.log("ignored");
			return yield* repo.add("T");
		});
		const task = Effect.runSync(Effect.provide(prog, Layer.mergeAll(TaskRepoTest, LoggerTest)));
		expect(task).toStrictEqual({ id: "test-1", title: "T" });
		expect(logSink).toHaveLength(0);
	});

	test("8. main is the program with the live graph", () => {
		expectTypeOf(main).toEqualTypeOf<Effect.Effect<number, EmptyTitle>>();
		expect(Effect.runSync(main)).toBe(2);
	});

	test("9. type-level", () => {
		expectTypeOf<DbLiveR>().toEqualTypeOf<Logger>();
		expectTypeOf<TaskServiceLiveR>().toEqualTypeOf<TaskRepo | Logger>();
		expectTypeOf<AppLiveR>().toEqualTypeOf<never>();
		expectTypeOf<AppWithLoggerOut>().toEqualTypeOf<TaskService | Logger>();
		expectTypeOf(AppLive).toEqualTypeOf<Layer.Layer<TaskService>>();
		expectTypeOf(TaskServiceLive).toEqualTypeOf<
			Layer.Layer<TaskService, never, TaskRepo | Logger>
		>();
	});
});

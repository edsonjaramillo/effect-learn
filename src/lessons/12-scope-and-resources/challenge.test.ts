import { describe, expect, test } from "bun:test";

import { Deferred, Effect, Exit, Fiber } from "effect";

import type { Log } from "./challenge.ts";
import {
	TaskDb,
	audited,
	connect,
	makeTaskDbLayer,
	openBoth,
	withConnection,
	withFlush,
} from "./challenge.ts";

describe("12 — Scope & resources", () => {
	test("1. connect opens on acquire and closes when the scope closes", async () => {
		const log: Log = [];
		const program = Effect.scoped(
			Effect.gen(function* () {
				const connection = yield* connect(log, "db");
				expect(log).toEqual(["open:db"]); // still open inside the scope
				return connection.name;
			}),
		);
		expect(log).toEqual([]); // lazy
		expect(await Effect.runPromise(program)).toBe("db");
		expect(log).toEqual(["open:db", "close:db"]);
	});

	test("2. withConnection closes on success", async () => {
		const log: Log = [];
		const rows = await Effect.runPromise(withConnection(log, (c) => c.query("SELECT 1")));
		expect(rows).toEqual(["main: SELECT 1"]);
		expect(log).toEqual(["open:main", "close:main"]);
	});

	test("2. withConnection closes on failure", async () => {
		const log: Log = [];
		const exit = await Effect.runPromiseExit(withConnection(log, () => Effect.fail("boom")));
		expect(exit).toStrictEqual(Exit.fail("boom"));
		expect(log).toEqual(["open:main", "close:main"]);
	});

	test("2. withConnection closes on interruption", async () => {
		const log: Log = [];
		const program = Effect.gen(function* () {
			const started = yield* Deferred.make<void>();
			const fiber = yield* Effect.forkChild(
				withConnection(log, () =>
					Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never)),
				),
			);
			yield* Deferred.await(started);
			expect(log).toEqual(["open:main"]);
			yield* Fiber.interrupt(fiber);
		});
		await Effect.runPromise(program);
		expect(log).toEqual(["open:main", "close:main"]);
	});

	test("3. openBoth releases in reverse order", async () => {
		const log: Log = [];
		await Effect.runPromise(Effect.scoped(openBoth(log)));
		expect(log).toEqual(["open:primary", "open:replica", "close:replica", "close:primary"]);
	});

	test("3. openBoth gives the caller control over the scope", async () => {
		const log: Log = [];
		const program = Effect.scoped(
			Effect.gen(function* () {
				const [primary, replica] = yield* openBoth(log);
				expect(log).toEqual(["open:primary", "open:replica"]);
				return [primary.name, replica.name];
			}),
		);
		expect(await Effect.runPromise(program)).toEqual(["primary", "replica"]);
	});

	test("4. audited records ok on success and passes the value through", async () => {
		const log: Log = [];
		expect(await Effect.runPromise(audited(log, "sync", Effect.succeed(42)))).toBe(42);
		expect(log).toEqual(["sync:ok"]);
	});

	test("4. audited records not-ok on failure and keeps the error", async () => {
		const log: Log = [];
		const exit = await Effect.runPromiseExit(audited(log, "sync", Effect.fail("nope")));
		expect(exit).toStrictEqual(Exit.fail("nope"));
		expect(log).toEqual(["sync:not-ok"]);
	});

	test("4. audited records not-ok on interruption", async () => {
		const log: Log = [];
		const program = Effect.gen(function* () {
			const started = yield* Deferred.make<void>();
			const fiber = yield* Effect.forkChild(
				audited(
					log,
					"job",
					Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never)),
				),
			);
			yield* Deferred.await(started);
			yield* Fiber.interrupt(fiber);
		});
		await Effect.runPromise(program);
		expect(log).toEqual(["job:not-ok"]);
	});

	test("5. withFlush always flushes", async () => {
		const log: Log = [];
		await Effect.runPromise(withFlush(log, Effect.succeed(1)));
		await Effect.runPromiseExit(withFlush(log, Effect.fail("x")));
		await Effect.runPromiseExit(withFlush(log, Effect.die("bug")));
		expect(log).toEqual(["flushed", "flushed", "flushed"]);
	});

	test("6. the TaskDb layer opens when built and closes with the scope", async () => {
		const log: Log = [];
		const program = Effect.gen(function* () {
			const db = yield* TaskDb;
			log.push("use");
			return yield* db.listTitles;
		}).pipe(Effect.provide(makeTaskDbLayer(log)));

		expect(log).toEqual([]); // lazy
		expect(await Effect.runPromise(program)).toEqual(["Buy milk"]);
		expect(log).toEqual(["db:open", "use", "db:close"]);
	});

	test("6. the layer is released even when the program fails", async () => {
		const log: Log = [];
		const program = Effect.gen(function* () {
			yield* TaskDb;
			return yield* Effect.fail("boom");
		}).pipe(Effect.provide(makeTaskDbLayer(log)));

		const exit = await Effect.runPromiseExit(program);
		expect(exit).toStrictEqual(Exit.fail("boom"));
		expect(log).toEqual(["db:open", "db:close"]);
	});
});

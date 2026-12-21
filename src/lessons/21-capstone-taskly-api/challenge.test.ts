import { describe, expect, test } from "bun:test";

import { BunHttpServer } from "@effect/platform-bun";
import { Effect, Exit, Layer, Schema } from "effect";
import { HttpApiClient } from "effect/http-api";

import { TasklyApi } from "./api.ts";
import { CreateTask, TaskId, TaskNotFound, UpdateTask } from "./domain.ts";
import { TaskRepo, TaskRepoMemory } from "./repo.ts";
import { ServerLive, makeWebHandler } from "./server.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const taskId = (n: number) => TaskId.make(n);

/** Run an Effect that needs a fresh in-memory repo. */
const withRepo = <A, E>(f: Effect.Effect<A, E, TaskRepo>) =>
	Effect.runPromise(f.pipe(Effect.provide(TaskRepoMemory)));

/** An in-process app: `call("POST", "/tasks", { title: "x" })` → `{ status, body }`. */
const withApp = async (run: (call: Call) => Promise<void>) => {
	const app = makeWebHandler();
	const call: Call = async (method, path, body) => {
		const response = await app.handler(
			new Request(`http://taskly.test${path}`, {
				method,
				headers: body === undefined ? {} : { "content-type": "application/json" },
				body: body === undefined ? undefined : JSON.stringify(body),
			}),
		);
		const text = await response.text();
		return { status: response.status, body: text === "" ? undefined : JSON.parse(text) };
	};
	try {
		await run(call);
	} finally {
		await app.dispose();
	}
};

type Call = (
	method: string,
	path: string,
	body?: unknown,
) => Promise<{ readonly status: number; readonly body: unknown }>;

// ---------------------------------------------------------------------------

describe("21 — Capstone: Taskly API", () => {
	// 1. domain.ts ----------------------------------------------------------

	test("1. TaskId is a branded positive integer", () => {
		const isTaskId = Schema.is(TaskId);
		expect(isTaskId(1)).toBe(true);
		expect(isTaskId(0)).toBe(false);
		expect(isTaskId(-3)).toBe(false);
		expect(isTaskId(1.5)).toBe(false);
	});

	test("2. CreateTask trims the title and rejects blank ones", () => {
		const decode = Schema.decodeUnknownExit(CreateTask);
		expect(Schema.decodeSync(CreateTask)({ title: "  Buy milk " })).toEqual({
			title: "Buy milk",
		});
		expect(Exit.isFailure(decode({ title: "   " }))).toBe(true);
		expect(Exit.isFailure(decode({}))).toBe(true);
	});

	test("2. UpdateTask has optional title and done, validated when present", () => {
		const decode = Schema.decodeUnknownExit(UpdateTask);
		expect(Schema.decodeSync(UpdateTask)({})).toEqual({});
		expect(Schema.decodeSync(UpdateTask)({ done: true })).toEqual({ done: true });
		expect(Schema.decodeSync(UpdateTask)({ title: " x " })).toEqual({ title: "x" });
		expect(Exit.isFailure(decode({ title: "" }))).toBe(true);
		expect(Exit.isFailure(decode({ done: "yes" }))).toBe(true);
	});

	test("3. TaskNotFound is a tagged, yieldable, encodable error", async () => {
		const error = await Effect.runPromise(Effect.flip(new TaskNotFound({ id: taskId(7) })));
		expect(error._tag).toBe("TaskNotFound");
		expect(Schema.encodeSync(TaskNotFound)(error)).toEqual({ _tag: "TaskNotFound", id: 7 });
	});

	// 4. api.ts -------------------------------------------------------------

	test("4. the tasks group declares the five endpoints", () => {
		const endpoints = Object.values(TasklyApi.groups.tasks.endpoints);
		expect(endpoints.map((e) => `${e.identifier} ${e.method} ${e.path}`)).toEqual([
			"list GET /tasks",
			"get GET /tasks/:id",
			"create POST /tasks",
			"update PATCH /tasks/:id",
			"remove DELETE /tasks/:id",
		]);

		// ...and the schemas: params, payload, success and error are declared.
		const [list, get, create, update, remove] = Object.values(TasklyApi.groups.tasks.endpoints);
		expect([list?.params, create?.params].map((p) => p === undefined)).toEqual([true, true]);
		expect([get?.params, update?.params, remove?.params].map((p) => p !== undefined)).toEqual([
			true,
			true,
			true,
		]);
		expect([create?.payload.size, update?.payload.size, get?.payload.size]).toEqual([1, 1, 0]);
		expect([get?.error.size, update?.error.size, remove?.error.size]).toEqual([1, 1, 1]);
		expect([list?.error.size, create?.error.size]).toEqual([0, 0]);
		// 201 for create, 200 + a body for the others
		expect(create?.success.size).toBe(1);
		expect([...(create?.success ?? [])][0]).not.toBe([...(get?.success ?? [])][0]);
	});

	// 5. repo.ts ------------------------------------------------------------

	test("5. repo: create assigns increasing ids; list keeps insertion order", async () => {
		const tasks = await withRepo(
			Effect.gen(function* () {
				const repo = yield* TaskRepo;
				const a = yield* repo.create("A");
				const b = yield* repo.create("B");
				expect([a.id, b.id]).toEqual([taskId(1), taskId(2)]);
				expect(a.done).toBe(false);
				return yield* repo.list;
			}),
		);
		expect(tasks.map((t) => t.title)).toEqual(["A", "B"]);
	});

	test("5. repo: get / update / remove", async () => {
		await withRepo(
			Effect.gen(function* () {
				const repo = yield* TaskRepo;
				const { id } = yield* repo.create("Write tests");

				expect((yield* repo.get(id)).title).toBe("Write tests");

				const done = yield* repo.update(id, { done: true });
				expect(done.done).toBe(true);
				expect(done.title).toBe("Write tests"); // untouched

				const renamed = yield* repo.update(id, { title: "Write more tests" });
				expect(renamed).toMatchObject({ id, title: "Write more tests", done: true });

				yield* repo.remove(id);
				expect(yield* repo.list).toEqual([]);
			}),
		);
	});

	test("5. repo: unknown ids fail with TaskNotFound", async () => {
		await withRepo(
			Effect.gen(function* () {
				const repo = yield* TaskRepo;
				const missing = taskId(99);
				expect(yield* Effect.flip(repo.get(missing))).toEqual(new TaskNotFound({ id: missing }));
				expect(yield* Effect.flip(repo.update(missing, { done: true }))).toBeInstanceOf(
					TaskNotFound,
				);
				expect(yield* Effect.flip(repo.remove(missing))).toBeInstanceOf(TaskNotFound);
			}),
		);
	});

	// 6 + 7. handlers + wiring, in-process (no socket) -----------------------

	test("6. GET /tasks starts empty", () =>
		withApp(async (call) => {
			expect(await call("GET", "/tasks")).toEqual({ status: 200, body: [] });
		}));

	test("6. POST /tasks creates (201), trims the title, and the task is listed", () =>
		withApp(async (call) => {
			const created = await call("POST", "/tasks", { title: "  Buy milk  " });
			expect(created).toEqual({ status: 201, body: { id: 1, title: "Buy milk", done: false } });
			expect(await call("GET", "/tasks")).toEqual({
				status: 200,
				body: [{ id: 1, title: "Buy milk", done: false }],
			});
		}));

	test("6. GET /tasks/:id returns the task", () =>
		withApp(async (call) => {
			await call("POST", "/tasks", { title: "One" });
			await call("POST", "/tasks", { title: "Two" });
			expect(await call("GET", "/tasks/2")).toEqual({
				status: 200,
				body: { id: 2, title: "Two", done: false },
			});
		}));

	test("6. PATCH /tasks/:id toggles done and renames", () =>
		withApp(async (call) => {
			await call("POST", "/tasks", { title: "Draft" });
			expect(await call("PATCH", "/tasks/1", { done: true })).toEqual({
				status: 200,
				body: { id: 1, title: "Draft", done: true },
			});
			expect(await call("PATCH", "/tasks/1", { title: "Final" })).toEqual({
				status: 200,
				body: { id: 1, title: "Final", done: true },
			});
		}));

	test("6. DELETE /tasks/:id answers 204 and removes the task", () =>
		withApp(async (call) => {
			await call("POST", "/tasks", { title: "Temp" });
			expect(await call("DELETE", "/tasks/1")).toEqual({ status: 204, body: undefined });
			expect(await call("GET", "/tasks")).toEqual({ status: 200, body: [] });
		}));

	test("6. unknown ids answer 404 with a TaskNotFound body (GET, PATCH, DELETE)", () =>
		withApp(async (call) => {
			const notFound = { status: 404, body: { _tag: "TaskNotFound", id: 42 } };
			expect(await call("GET", "/tasks/42")).toEqual(notFound);
			expect(await call("PATCH", "/tasks/42", { done: true })).toEqual(notFound);
			expect(await call("DELETE", "/tasks/42")).toEqual(notFound);
		}));

	test("6. invalid input answers 400", () =>
		withApp(async (call) => {
			expect((await call("POST", "/tasks", { title: "   " })).status).toBe(400); // blank title
			expect((await call("POST", "/tasks", {})).status).toBe(400); // missing title
			expect((await call("POST", "/tasks", { title: 42 })).status).toBe(400); // wrong type
			expect((await call("GET", "/tasks/abc")).status).toBe(400); // not a number
			expect((await call("GET", "/tasks/0")).status).toBe(400); // not a TaskId
			await call("POST", "/tasks", { title: "ok" });
			expect((await call("PATCH", "/tasks/1", { done: "yes" })).status).toBe(400);
			// nothing was created or changed by the invalid requests
			expect((await call("GET", "/tasks")).body).toEqual([{ id: 1, title: "ok", done: false }]);
		}));

	// 7. the real server + the typed client ---------------------------------

	test("7. a real server on an ephemeral port, driven by the typed HttpApiClient", async () => {
		// `BunHttpServer.layerTest` = a Bun server on port 0 + an HttpClient pointed at it.
		const TestServer = ServerLive.pipe(Layer.provideMerge(BunHttpServer.layerTest));

		const outcome = await Effect.runPromise(
			Effect.gen(function* () {
				const client = yield* HttpApiClient.make(TasklyApi);

				const created = yield* client.tasks.create({ payload: { title: "From the client" } });
				const updated = yield* client.tasks.update({
					params: { id: created.id },
					payload: { done: true },
				});
				const list = yield* client.tasks.list();
				yield* client.tasks.remove({ params: { id: created.id } });
				const missing = yield* Effect.flip(client.tasks.get({ params: { id: created.id } }));

				return { created, updated, list, missing };
			}).pipe(Effect.scoped, Effect.provide(TestServer)),
		);

		expect(outcome.created).toMatchObject({ id: 1, title: "From the client", done: false });
		expect(outcome.updated.done).toBe(true);
		expect(outcome.list).toHaveLength(1);
		expect(outcome.missing).toBeInstanceOf(TaskNotFound);
	});
});

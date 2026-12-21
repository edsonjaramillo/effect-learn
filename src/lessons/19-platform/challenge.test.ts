import { describe, expect, test } from "bun:test";

import { BunFileSystem, BunPath } from "@effect/platform-bun";
import type { Scope } from "effect";
import { Effect, FileSystem, Layer, Path, Schema } from "effect";
import { FetchHttpClient, HttpClient, HttpClientResponse } from "effect/http";

import type { Task } from "./challenge.ts";
import {
	TaskApiClient,
	TaskFileStore,
	TaskNotFound,
	TaskStoreError,
	listTasks,
	loadTask,
	saveTask,
	taskApiClientLayer,
	taskFileStoreLayer,
	taskFilePath,
} from "./challenge.ts";

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

/** The real Bun implementations of the platform-agnostic services. */
const PlatformLive = Layer.mergeAll(BunFileSystem.layer, BunPath.layer);

/** Run a test program with a fresh temp directory that is deleted afterwards. */
const withTempDir = <A, E>(
	f: (dir: string) => Effect.Effect<A, E, FileSystem.FileSystem | Path.Path | Scope.Scope>,
) =>
	Effect.runPromise(
		Effect.gen(function* () {
			const fs = yield* FileSystem.FileSystem;
			const dir = yield* fs.makeTempDirectoryScoped({ prefix: "taskly-" });
			return yield* f(dir);
		}).pipe(Effect.scoped, Effect.provide(PlatformLive)),
	);

const buy: Task = { id: "a", title: "Buy milk", done: false };
const ship: Task = { id: "b", title: "Ship lesson 19", done: true };

/** A fake HttpClient: no network, records "METHOD /path?query" for every request. */
const fakeHttp = (respond: (url: URL) => Response) => {
	const requests: Array<string> = [];
	const layer = Layer.succeed(
		HttpClient.HttpClient,
		HttpClient.make((request, url) => {
			requests.push(`${request.method} ${url.pathname}`);
			return Effect.succeed(HttpClientResponse.fromWeb(request, respond(url)));
		}),
	);
	return { layer, requests };
};

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// ---------------------------------------------------------------------------

describe("19 — Platform", () => {
	test("1. taskFilePath joins dir and `<id>.json`", async () => {
		const file = await Effect.runPromise(
			taskFilePath("/data/tasks", "abc").pipe(Effect.provide(BunPath.layer)),
		);
		expect(file).toBe("/data/tasks/abc.json");
	});

	test("2. saveTask writes JSON and creates the directory", () =>
		withTempDir((dir) =>
			Effect.gen(function* () {
				const fs = yield* FileSystem.FileSystem;
				const path = yield* Path.Path;
				const nested = path.join(dir, "deeply", "nested");

				yield* saveTask(nested, buy);

				const raw = yield* fs.readFileString(path.join(nested, "a.json"));
				expect(JSON.parse(raw)).toEqual(buy);
			}),
		));

	test("3. loadTask round-trips a saved task", () =>
		withTempDir((dir) =>
			Effect.gen(function* () {
				yield* saveTask(dir, ship);
				expect(yield* loadTask(dir, "b")).toEqual(ship);
			}),
		));

	test("3. loadTask fails with TaskNotFound for a missing file", () =>
		withTempDir((dir) =>
			Effect.gen(function* () {
				const error = yield* Effect.flip(loadTask(dir, "nope"));
				expect(error).toEqual(new TaskNotFound({ id: "nope" }));
			}),
		));

	test("3. loadTask fails with TaskStoreError for a corrupt file", () =>
		withTempDir((dir) =>
			Effect.gen(function* () {
				const fs = yield* FileSystem.FileSystem;
				const path = yield* Path.Path;
				yield* fs.writeFileString(path.join(dir, "bad.json"), '{"id":"bad","title":42}');

				const error = yield* Effect.flip(loadTask(dir, "bad"));
				expect(error).toBeInstanceOf(TaskStoreError);
			}),
		));

	test("4. listTasks returns tasks sorted by id and ignores other files", () =>
		withTempDir((dir) =>
			Effect.gen(function* () {
				const fs = yield* FileSystem.FileSystem;
				const path = yield* Path.Path;
				yield* saveTask(dir, ship);
				yield* saveTask(dir, buy);
				yield* fs.writeFileString(path.join(dir, "notes.txt"), "not a task");

				expect(yield* listTasks(dir)).toEqual([buy, ship]);
			}),
		));

	test("4. listTasks of a missing directory is empty", () =>
		withTempDir((dir) =>
			Effect.gen(function* () {
				const path = yield* Path.Path;
				expect(yield* listTasks(path.join(dir, "does-not-exist"))).toEqual([]);
			}),
		));

	test("5. TaskFileStore layer persists tasks and hides FileSystem/Path", () =>
		withTempDir((dir) =>
			Effect.gen(function* () {
				// No FileSystem | Path requirement on the methods: only the *layer* needs them.
				const store = yield* TaskFileStore;
				yield* store.save(buy);
				yield* store.save(ship);

				expect(yield* store.load("a")).toEqual(buy);
				expect(yield* store.list).toEqual([buy, ship]);
				expect(yield* Effect.flip(store.load("zzz"))).toEqual(new TaskNotFound({ id: "zzz" }));
			}).pipe(Effect.provide(taskFileStoreLayer(dir))),
		));

	test("6. TaskApiClient.list prepends the base URL and decodes the body", async () => {
		const http = fakeHttp(() => json([buy, ship]));
		const tasks = await Effect.runPromise(
			Effect.gen(function* () {
				const api = yield* TaskApiClient;
				return yield* api.list;
			}).pipe(
				Effect.provide(
					taskApiClientLayer("http://taskly.test/api").pipe(Layer.provide(http.layer)),
				),
			),
		);
		expect(tasks).toEqual([buy, ship]);
		expect(http.requests).toEqual(["GET /api/tasks"]);
	});

	test("6. TaskApiClient.get maps 404 to TaskNotFound", async () => {
		const http = fakeHttp(() => json({ error: "nope" }, 404));
		const error = await Effect.runPromise(
			Effect.gen(function* () {
				const api = yield* TaskApiClient;
				return yield* Effect.flip(api.get("missing"));
			}).pipe(
				Effect.provide(taskApiClientLayer("http://taskly.test").pipe(Layer.provide(http.layer))),
			),
		);
		expect(error).toEqual(new TaskNotFound({ id: "missing" }));
		expect(http.requests).toEqual(["GET /tasks/missing"]);
	});

	test("6. TaskApiClient turns other bad statuses into an HttpClientError", async () => {
		const http = fakeHttp(() => json({ error: "boom" }, 500));
		const error = await Effect.runPromise(
			Effect.gen(function* () {
				const api = yield* TaskApiClient;
				return yield* Effect.flip(api.list);
			}).pipe(
				Effect.provide(taskApiClientLayer("http://taskly.test").pipe(Layer.provide(http.layer))),
			),
		);
		expect(error._tag).toBe("HttpClientError");
	});

	test("6. TaskApiClient rejects bodies that do not match the schema", async () => {
		const http = fakeHttp(() => json([{ id: "a", title: "Missing done flag" }]));
		const error = await Effect.runPromise(
			Effect.gen(function* () {
				const api = yield* TaskApiClient;
				return yield* Effect.flip(api.list);
			}).pipe(
				Effect.provide(taskApiClientLayer("http://taskly.test").pipe(Layer.provide(http.layer))),
			),
		);
		expect(Schema.isSchemaError(error)).toBe(true);
	});

	test("6. TaskApiClient works against a real server with FetchHttpClient", async () => {
		const server = Bun.serve({
			port: 0,
			fetch: (request) =>
				new URL(request.url).pathname === "/tasks/b" ? json(ship) : json({}, 404),
		});
		try {
			const task = await Effect.runPromise(
				Effect.gen(function* () {
					const api = yield* TaskApiClient;
					return yield* api.get("b");
				}).pipe(
					Effect.provide(
						taskApiClientLayer(`http://localhost:${server.port}`).pipe(
							Layer.provide(FetchHttpClient.layer),
						),
					),
				),
			);
			expect(task).toEqual(ship);
		} finally {
			await server.stop(true);
		}
	});
});

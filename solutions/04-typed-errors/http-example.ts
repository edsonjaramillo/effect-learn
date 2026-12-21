import { Effect } from "effect";
import { type Task, TaskNotFound, findTask, validateTitle } from "./challenge.ts";

// In-memory "database"
const tasks: Array<Task> = [{ id: 1, title: "Buy milk", done: false }];

// ---------------------------------------------------------------------------
// Business logic: just Effects with typed errors. No HTTP knowledge here.
// ---------------------------------------------------------------------------

// Effect<Task, EmptyTitle | TitleTooLong | DuplicateTitle>
// The compiler infers the error union from validateTitle.
const createTask = (raw: string) =>
	Effect.gen(function* () {
		const title = yield* validateTitle(
			raw,
			tasks.map((t) => t.title),
		);
		const task: Task = { id: tasks.length + 1, title, done: false };
		tasks.push(task);
		return task;
	});

// ---------------------------------------------------------------------------
// HTTP boundary: turn every typed error into a precise HTTP response.
// ---------------------------------------------------------------------------

const json = (status: number, body: unknown) => Response.json(body, { status });

// POST /tasks  { "title": "..." }
const postTask = (body: { title?: string }) =>
	createTask(body.title ?? "").pipe(
		Effect.map((task) => json(201, task)),
		// Each tag gets its own status code and payload. The fields on the error
		// (max, length, title) are typed, so the client gets useful details.
		Effect.catchTags({
			EmptyTitle: () =>
				Effect.succeed(json(400, { error: "EmptyTitle", message: "Title is required" })),
			TitleTooLong: (e) =>
				Effect.succeed(
					json(400, {
						error: "TitleTooLong",
						message: `Title is ${e.length} chars, max is ${e.max}`,
						max: e.max,
						length: e.length,
					}),
				),
			DuplicateTitle: (e) =>
				Effect.succeed(
					json(409, { error: "DuplicateTitle", message: `"${e.title}" already exists` }),
				),
		}),
	);
// The type is now Effect<Response, never>. If you remove one of the handlers
// above, the type becomes Effect<Response, ThatError>, and the
// `Effect.runPromise` call below still compiles. So keep an eye on the type:
// `never` tells you every error case is handled.

// GET /tasks/:id
const getTask = (id: number) =>
	findTask(id, tasks).pipe(
		Effect.map((task) => json(200, task)),
		Effect.catchTag("TaskNotFound", (e: TaskNotFound) =>
			Effect.succeed(json(404, { error: "TaskNotFound", id: e.id })),
		),
	);

// ---------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------

const server = Bun.serve({
	port: 3000,
	async fetch(req) {
		const url = new URL(req.url);

		if (req.method === "POST" && url.pathname === "/tasks") {
			const body = (await req.json()) as { title?: string };
			return Effect.runPromise(postTask(body));
		}

		const match = url.pathname.match(/^\/tasks\/(\d+)$/);
		if (req.method === "GET" && match) {
			return Effect.runPromise(getTask(Number(match[1])));
		}

		return json(404, { error: "NotFound" });
	},
});

console.log(`Listening on http://localhost:${server.port}`);

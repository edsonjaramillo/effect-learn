# 21 — Capstone: the Taskly HTTP API

## Overview

Time to put it all together: a real HTTP API for Taskly, with typed errors,
validated input, an injectable repository, and a Bun server, all built from
the pieces you already know. The new part is `effect/http-api`: you describe
the API as **data** (groups, endpoints, schemas), and Effect derives the
server, a typed client and OpenAPI docs from that one description.

```
GET    /tasks        → 200 Task[]
GET    /tasks/:id    → 200 Task | 404 TaskNotFound
POST   /tasks        → 201 Task                    (body: { title })
PATCH  /tasks/:id    → 200 Task | 404 TaskNotFound (body: { title?, done? })
DELETE /tasks/:id    → 204      | 404 TaskNotFound
(anything invalid)   → 400
```

## Plain TS vs Effect

```ts
// Plain TS (Express-ish): types, validation, docs and client drift apart
app.post("/tasks", async (req, res) => {
	const { title } = req.body; // any
	if (typeof title !== "string" || title.trim() === "") return res.sendStatus(400);
	res.status(201).json(await repo.create(title)); // does the response match any type?
});
```

```ts
// Effect: ONE Schema-based contract → validation, status codes, typed handlers, client
HttpApiEndpoint.post("create", "/tasks", {
	payload: CreateTask, // invalid body → 400 automatically
	success: Task.pipe(HttpApiSchema.status(201)),
});
// handler: ({ payload }) => repo.create(payload.title)   (payload is typed AND validated)
```

## Quick lesson

### The files (read them in this order)

| File          | Role                                       | Status                      | Lessons    |
| ------------- | ------------------------------------------ | --------------------------- | ---------- |
| `domain.ts`   | `TaskId`, `Task`, payloads, `TaskNotFound` | **TODO** 1–3                | 16, 17, 4  |
| `api.ts`      | the contract: group + endpoints            | **TODO** 4                  | 16, 17     |
| `repo.ts`     | `TaskRepo` service + in-memory layer       | given interface, **TODO** 5 | 9, 10, 15  |
| `handlers.ts` | endpoint implementations                   | **TODO** 6                  | 3, 6, 9    |
| `server.ts`   | wiring layers, serving                     | **TODO** 7 (rest given)     | 10, 12, 19 |
| `main.ts`     | entry point (not tested)                   | given                       | 19         |

### Building blocks

```ts
import {
	HttpApi,
	HttpApiBuilder,
	HttpApiEndpoint,
	HttpApiGroup,
	HttpApiSchema,
} from "effect/http-api";

class TasksGroup extends HttpApiGroup.make("tasks").add(
	HttpApiEndpoint.get("get", "/tasks/:id", {
		params: { id: TaskId }, // :id decoded from the URL string
		success: Task,
		error: TaskNotFound, // declared error → its schema + status
	}),
) {}
const Api = HttpApi.make("taskly").add(TasksGroup);

const TasksLive = HttpApiBuilder.group(Api, "tasks", (handlers) =>
	Effect.gen(function* () {
		const repo = yield* TaskRepo; // services, as always
		return handlers.handle("get", ({ params }) => repo.get(params.id));
	}),
);
```

- **Status codes live on schemas**: `HttpApiSchema.status(201)` for successes,
  `{ httpApiStatus: 404 }` as the 3rd argument of `Schema.TaggedError` for errors.
- **400 is automatic**: if params, query, headers or payload fail their schema, the
  request is rejected with an empty `400` before your handler runs. Your handlers only
  ever see valid data.
- `handlers.handle(...)` must be called for every endpoint, and the compiler checks
  each handler's success and error types against the contract.

### Wiring layers

```
HttpApiBuilder.layer(Api)        needs: group implementations, a router, platform services
  ← Layer.provide(TasksLive)     needs: TaskRepo
  ← Layer.provide(TaskRepoMemory)
HttpRouter.serve(ApiLive)        needs: an HttpServer
  ← BunHttpServer.layer({ port })           (production, main.ts)
  ← BunHttpServer.layerTest                 (tests: port 0 + a client pointed at it)
```

`Layer.launch(layer)` turns a layer into a never-ending Effect, and
`BunRuntime.runMain` runs it with Ctrl-C support (see `main.ts`).

### Testing it, three ways

1. **Repo**: provide `TaskRepoMemory` and call the service (lesson 20).
2. **In-process**: `HttpRouter.toWebHandler(layer)` gives `Request => Promise<Response>`.
   No socket, perfect for checking status codes and JSON bodies.
3. **Real server + typed client**: `HttpApiClient.make(Api)` gives
   `client.tasks.create({ payload })`, with success and error types from the contract.

> ⚠️ Two endpoints with the same method and path fail when the router is built
> ("has the same method and path…"), not at compile time.

> ⚠️ `Schema.Trim` also constrains the _encoded_ side: the typed client refuses to send `" x "`.

## Challenge

Work through the files in order. Each TODO is marked in a banner comment.

1. **`TaskId`**: positive integer, branded.
2. **`CreateTask` / `UpdateTask`**: trimmed non-empty `title`; optional keys on update.
3. **`TaskNotFound`**: `Schema.TaggedError` with `{ id }` and status 404.
4. **`api.ts`**: add `params`, `payload`, `success` and `error` to the five endpoints.
5. **`TaskRepoMemory`**: `Ref`-backed `TaskRepo` (ids start at 1; failures are `TaskNotFound`).
6. **`TasksLive`**: implement the five handlers with `TaskRepo`.
7. **`ApiLive`**: provide the handlers and the repo to `HttpApiBuilder.layer`.

> ℹ️ The HTTP tests (6.x) call the real app, so they only pass once task 7 wires
> `ApiLive` (and tasks 4–6 are done). Expect them to fail until then.

Then run it for real:

```sh
bun src/lessons/21-capstone-taskly-api/main.ts
curl -i -X POST localhost:3000/tasks -H 'content-type: application/json' -d '{"title":"Ship it"}'
curl -i localhost:3000/tasks/99      # 404
curl -i -X POST localhost:3000/tasks -H 'content-type: application/json' -d '{"title":"  "}'   # 400
```

```sh
bun run check 21
```

> The unsolved skeleton fails typecheck in tests (the typed client has no endpoints yet).
> That is the compiler telling you the contract is incomplete.

### Bonus questions

- Why can `TaskRepoMemory` be swapped for a database-backed layer without touching `handlers.ts`?
- Where would you add a `title` uniqueness rule that returns `409 Conflict`? (Which files change?)
- What does the `404` body look like on the wire, and which line of code decides that?
- Map each lesson 1–20 to a place in this project. Which concept is the glue?

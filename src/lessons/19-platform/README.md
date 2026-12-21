# 19 — Platform: FileSystem, Path, HttpClient

## Overview

Real programs touch the outside world: files, paths, HTTP. In Effect v4 the
**abstractions** for these live in the core `effect` package, as ordinary
services (lesson 9): `FileSystem`, `Path` and `HttpClient`. Your code asks for
the _interface_; a **platform package** (`@effect/platform-bun` here) provides
the _implementation_ as a layer (lesson 10).

That split is the whole trick: business code stays portable and trivially
testable (swap in a temp dir, or a fake `HttpClient`), and the real platform is
chosen exactly once, at the edge of the program.

## Plain TS vs Effect

```ts
// Plain TS — hard-wired to Node/Bun APIs and global fetch
import { readFile } from "node:fs/promises";
const raw = await readFile("tasks/1.json", "utf8"); // throws anything
const task = JSON.parse(raw) as Task; // unchecked cast
const res = await fetch(url); // global, can't be swapped
```

```ts
// Effect — capabilities are requirements in the type
const loadTask = Effect.gen(function* () {
	const fs = yield* FileSystem.FileSystem; // R = FileSystem
	const raw = yield* fs.readFileString("tasks/1.json"); // E = PlatformError
	return yield* Schema.decodeEffect(TaskJson)(raw); // E |= SchemaError
});
```

The type `Effect<Task, PlatformError | SchemaError, FileSystem>` tells you what
it does, how it fails and what it needs. Nothing hidden.

## Quick lesson

### Platform-agnostic services live in `effect`

```ts
import { FileSystem, Path } from "effect";
import {
	HttpClient,
	HttpClientRequest,
	HttpClientResponse,
	HttpIncomingMessage,
} from "effect/http";
```

| Service      | Typical operations                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------------- |
| `FileSystem` | `readFileString`, `writeFileString`, `exists`, `readDirectory`, `makeDirectory`, `remove`, `makeTempDirectoryScoped` |
| `Path`       | `join`, `basename`, `dirname`, `resolve`, … (a service, so it can be faked too)                                      |
| `HttpClient` | `get`, `post`, `execute(request)`; combinators `mapRequest`, `filterStatusOk`, `retry`                               |

All `FileSystem` failures are a `PlatformError` (check `error.reason`).

### Providing the Bun implementations

```ts
import { BunFileSystem, BunHttpClient, BunPath, BunServices } from "@effect/platform-bun";
import { FetchHttpClient } from "effect/http";

BunServices.layer; // FileSystem + Path + Stdio + Terminal + ChildProcessSpawner in one go
BunFileSystem.layer; // just FileSystem
BunPath.layer; // just Path
FetchHttpClient.layer; // HttpClient built on global fetch (BunHttpClient re-exports it)
```

Provide them **once**, at the edge, with `Layer.provide` / `Effect.provide`:

```ts
const storeLayer = taskFileStoreLayer(dir).pipe(Layer.provide(BunServices.layer));
```

### Don't leak platform requirements from service methods

Build the service by capturing the context at layer-construction time, so
callers see `Effect<Task, TaskStoreError>` instead of `… , FileSystem | Path>`:

```ts
const makeStore = Effect.gen(function* () {
	const context = yield* Effect.context<FileSystem.FileSystem | Path.Path>();
	const load = (id: string) => Effect.provideContext(loadTask(dir, id), context);
	return { load };
});
```

### HttpClient in four moves

```ts
const listTasks = Effect.gen(function* () {
	const client = (yield* HttpClient.HttpClient).pipe(
		HttpClient.mapRequest(HttpClientRequest.prependUrl(baseUrl)), // 1. configure
		HttpClient.filterStatusOk, // 2. non-2xx → HttpClientError
	);
	const response = yield* client.get("/tasks"); // 3. execute
	return yield* HttpIncomingMessage.schemaBodyJson(Schema.Array(Task))(response); // 4. decode
});
```

> ⚠️ Without `filterStatusOk` a 500 is a _successful_ response. Without Schema
> decoding the body is `unknown`. Do both.

### Turning a status into a domain error (404)

`HttpClient.filterStatusOk` on the client would turn a 404 into a generic
`HttpClientError` before you can look at it. To map one status to your own error,
inspect the **response** first, and only then apply the response-level
`HttpClientResponse.filterStatusOk`:

```ts
const getProject = (slug: string) =>
	Effect.gen(function* () {
		const client = yield* HttpClient.HttpClient; // note: no client-level filterStatusOk
		const response = yield* client.get(`/projects/${slug}`);
		if (response.status === 404) {
			return yield* new ProjectNotFound({ slug });
		}
		const ok = yield* HttpClientResponse.filterStatusOk(response); // other non-2xx → HttpClientError
		return yield* HttpIncomingMessage.schemaBodyJson(Project)(ok);
	});
```

`HttpClientResponse.matchStatus` is an alternative that dispatches on the status
in one expression.

### Testing: temp dirs and fake clients

- Files: `fs.makeTempDirectoryScoped()` creates a directory that is deleted when
  the scope closes. Run those tests against the **real** Bun layer.
- HTTP: `HttpClient.make((request, url) => Effect.succeed(HttpClientResponse.fromWeb(request, new Response(...))))`
  is a complete fake client, wrapped with `Layer.succeed(HttpClient.HttpClient, fake)`. No network,
  no ports. The test file also has one real-server test using `Bun.serve({ port: 0 })`.

### Entry points: `BunRuntime.runMain`

`Effect.runPromise` is fine for tests. For a real program use
`BunRuntime.runMain` (see `main.ts`, not tested): it reports failures, sets the
exit code, and turns Ctrl-C into **interruption** so scopes and finalizers run.

```ts
program.pipe(Effect.provide(BunServices.layer), BunRuntime.runMain);
```

## Challenge

Open `challenge.ts` and replace every `Effect.die("TODO")`.
(`encodeTask`, `decodeTask`, `toStoreError` and the types are given.)

1. **`taskFilePath`**: `<dir>/<id>.json`, built with the `Path` service.
2. **`saveTask`**: create `dir` (recursively), encode, write. Errors → `TaskStoreError`.
3. **`loadTask`**: missing file → `TaskNotFound`; anything else → `TaskStoreError`.
4. **`listTasks`**: all `*.json` files, decoded, sorted by id; a missing directory is `[]`.
5. **`makeTaskFileStore`**: wrap 2–4 as a service whose methods require **nothing**.
6. **`makeTaskApiClient`**: `list` (`GET /tasks`) and `get(id)` (`GET /tasks/:id`,
   404 → `TaskNotFound`) on top of `HttpClient`, with the base URL prepended and
   bodies decoded with the `Task` schema.

Then try `bun src/lessons/19-platform/main.ts` and look at `.taskly-data/`.

```sh
bun run check 19
```

### Bonus questions

- Why does `makeTaskApiClient` need `HttpClient` but `taskApiClientLayer(...)` still
  doesn't mention `FetchHttpClient`? Who decides which one is used?
- What would break if the service methods kept `FileSystem | Path` in their `R`?
- Why is `BunRuntime.runMain` better than `Effect.runPromise` for a server?

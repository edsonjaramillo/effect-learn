// NOTE: `FileSystem`, `Path` and `HttpClient` are imported as types only, because the
// skeleton does not use them as values yet. Once you do (e.g. `yield* Path.Path`),
// switch them to normal imports.
import { Context, Data, Effect, Layer, Schema } from "effect";
import type { FileSystem, Path } from "effect";
import type { HttpClient, HttpClientError } from "effect/http";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export const Task = Schema.Struct({
	id: Schema.String,
	title: Schema.String,
	done: Schema.Boolean,
});
export type Task = typeof Task.Type;

export class TaskNotFound extends Data.TaggedError("TaskNotFound")<{
	readonly id: string;
}> {}

/** Anything that went wrong while touching the disk or decoding a file. */
export class TaskStoreError extends Data.TaggedError("TaskStoreError")<{
	readonly cause: unknown;
}> {}

/** Everything that can go wrong when talking to the Taskly HTTP API. */
export type TaskApiError = HttpClientError.HttpClientError | Schema.SchemaError;

/** Wrap anything in a `TaskStoreError`: handy for `Effect.mapError`. */
export const toStoreError = (cause: unknown): TaskStoreError => new TaskStoreError({ cause });

/** A `Task` <-> JSON text codec: decoding parses + validates, encoding stringifies. */
const TaskJson = Schema.fromJsonString(Task);

export const encodeTask = (task: Task): Effect.Effect<string, TaskStoreError> =>
	Schema.encodeEffect(TaskJson)(task).pipe(Effect.mapError(toStoreError));

export const decodeTask = (json: string): Effect.Effect<Task, TaskStoreError> =>
	Schema.decodeEffect(TaskJson)(json).pipe(Effect.mapError(toStoreError));

// ---------------------------------------------------------------------------
// 1. Build a file path with the `Path` service
// ---------------------------------------------------------------------------
// `<dir>/<id>.json`. Do NOT use string concatenation or `node:path`: ask the
// platform-agnostic `Path` service (from "effect").

export const taskFilePath: (
	dir: string,
	id: string,
) => Effect.Effect<string, never, Path.Path> = () => Effect.die("TODO"); // TODO: Effect.fn("taskFilePath")(function* (dir, id) { ... yield* Path.Path ... })

// ---------------------------------------------------------------------------
// 2. Save a task
// ---------------------------------------------------------------------------
// Make sure `dir` exists (recursively), encode the task and write it to
// `taskFilePath(dir, task.id)`. Any PlatformError becomes a TaskStoreError.

export const saveTask: (
	dir: string,
	task: Task,
) => Effect.Effect<void, TaskStoreError, FileSystem.FileSystem | Path.Path> = () =>
	// TODO: yield* FileSystem.FileSystem, makeDirectory, encodeTask, writeFileString
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 3. Load a task
// ---------------------------------------------------------------------------
// Missing file -> `TaskNotFound({ id })`. Other disk or decoding problems ->
// `TaskStoreError`.

export const loadTask: (
	dir: string,
	id: string,
) => Effect.Effect<Task, TaskNotFound | TaskStoreError, FileSystem.FileSystem | Path.Path> = () =>
	// TODO: exists / readFileString / decodeTask
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 4. List all tasks
// ---------------------------------------------------------------------------
// Read every `*.json` file in `dir`, decode them, and return them sorted by id.
// A directory that does not exist yet means "no tasks" (an empty array).

export const listTasks: (
	dir: string,
) => Effect.Effect<ReadonlyArray<Task>, TaskStoreError, FileSystem.FileSystem | Path.Path> = () =>
	// TODO: exists / readDirectory / Effect.forEach(loadTask)
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 5. The TaskFileStore service
// ---------------------------------------------------------------------------
// Service methods should NOT leak `FileSystem | Path` to their callers. Capture
// the context once when the layer is built, then provide it to every method.

export interface TaskFileStoreShape {
	readonly save: (task: Task) => Effect.Effect<void, TaskStoreError>;
	readonly load: (id: string) => Effect.Effect<Task, TaskNotFound | TaskStoreError>;
	readonly list: Effect.Effect<ReadonlyArray<Task>, TaskStoreError>;
}

export class TaskFileStore extends Context.Service<TaskFileStore, TaskFileStoreShape>()(
	"taskly/TaskFileStore",
) {}

export const makeTaskFileStore = (
	_dir: string,
): Effect.Effect<TaskFileStoreShape, never, FileSystem.FileSystem | Path.Path> =>
	// TODO: capture `Effect.context<FileSystem | Path>()` and use Effect.provideContext in each method
	Effect.die("TODO");

/** Still requires FileSystem | Path: the *platform* decides how they are implemented. */
export const taskFileStoreLayer = (
	dir: string,
): Layer.Layer<TaskFileStore, never, FileSystem.FileSystem | Path.Path> =>
	Layer.effect(TaskFileStore, makeTaskFileStore(dir));

// ---------------------------------------------------------------------------
// 6. The TaskApiClient service (HttpClient)
// ---------------------------------------------------------------------------
// GET {baseUrl}/tasks      -> 200 + JSON array of tasks
// GET {baseUrl}/tasks/:id  -> 200 + JSON task, or 404 -> TaskNotFound
// Any other non-2xx status is an HttpClientError. Check for 404 on the response
// first, then apply `HttpClientResponse.filterStatusOk` (a client-level
// `HttpClient.filterStatusOk` would hide the 404 before you can map it).
// Prepend `baseUrl` to every request with `HttpClient.mapRequest`.
// Decode bodies with a Schema (HttpIncomingMessage.schemaBodyJson).

export interface TaskApiClientShape {
	readonly list: Effect.Effect<ReadonlyArray<Task>, TaskApiError>;
	readonly get: (id: string) => Effect.Effect<Task, TaskNotFound | TaskApiError>;
}

export class TaskApiClient extends Context.Service<TaskApiClient, TaskApiClientShape>()(
	"taskly/TaskApiClient",
) {}

export const makeTaskApiClient = (
	_baseUrl: string,
): Effect.Effect<TaskApiClientShape, never, HttpClient.HttpClient> =>
	// TODO: yield* HttpClient.HttpClient, mapRequest(prependUrl), filterStatusOk, schemaBodyJson
	Effect.die("TODO");

/** Requires an `HttpClient`: the real one in prod (FetchHttpClient), a fake in tests. */
export const taskApiClientLayer = (
	baseUrl: string,
): Layer.Layer<TaskApiClient, never, HttpClient.HttpClient> =>
	Layer.effect(TaskApiClient, makeTaskApiClient(baseUrl));

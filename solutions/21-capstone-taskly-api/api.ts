import { Schema } from "effect";
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";

import { CreateTask, Task, TaskId, TaskNotFound, UpdateTask } from "./domain.ts";

// ===========================================================================
// api.ts: the contract (TODO 4)
// ===========================================================================
// The API is *data*: no handlers here, just a description. The same value
// drives the server, a typed client, and OpenAPI docs.
//
//   GET    /tasks       -> 200 Task[]
//   GET    /tasks/:id   -> 200 Task          | 404 TaskNotFound
//   POST   /tasks       -> 201 Task          (payload: CreateTask)
//   PATCH  /tasks/:id   -> 200 Task          | 404 TaskNotFound (payload: UpdateTask)
//   DELETE /tasks/:id   -> 204 (no content)  | 404 TaskNotFound
//
// Endpoint options: `params` (path), `payload` (body), `success`, `error`.
// `HttpApiSchema.status(201)` sets a non-default success status.
// `params` for ":id" is `{ id: TaskId }`: the string from the URL is decoded for you.

const idParams = { id: TaskId };

export class TasksGroup extends HttpApiGroup.make("tasks").add(
	HttpApiEndpoint.get("list", "/tasks", {
		success: Schema.Array(Task),
	}),
	HttpApiEndpoint.get("get", "/tasks/:id", {
		params: idParams,
		success: Task,
		error: TaskNotFound,
	}),
	HttpApiEndpoint.post("create", "/tasks", {
		payload: CreateTask,
		success: Task.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.patch("update", "/tasks/:id", {
		params: idParams,
		payload: UpdateTask,
		success: Task,
		error: TaskNotFound,
	}),
	HttpApiEndpoint.delete("remove", "/tasks/:id", {
		params: idParams,
		error: TaskNotFound,
	}),
) {}

export const TasklyApi = HttpApi.make("taskly").add(TasksGroup);

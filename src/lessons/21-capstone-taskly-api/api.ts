import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";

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
//
// The endpoints below only have names and paths: add the schemas. You will need
// `Schema` from "effect", `HttpApiSchema`, and the schemas from "./domain.ts".

export class TasksGroup extends HttpApiGroup.make("tasks").add(
	HttpApiEndpoint.get("list", "/tasks"),
	HttpApiEndpoint.get("get", "/tasks/:id"),
	HttpApiEndpoint.post("create", "/tasks"),
	HttpApiEndpoint.patch("update", "/tasks/:id"),
	HttpApiEndpoint.delete("remove", "/tasks/:id"),
) {}

export const TasklyApi = HttpApi.make("taskly").add(TasksGroup);

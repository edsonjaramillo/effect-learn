import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { TasklyApi } from "./api.ts";

// ===========================================================================
// handlers.ts: implementing the contract (TODO 6)
// ===========================================================================
// `HttpApiBuilder.group(api, "tasks", build)` returns a Layer providing the
// implementation of one group. In `build` you get a `handlers` builder; call
// `.handle("endpointName", (request) => Effect)` for EVERY endpoint
// (the compiler checks you did, and that success/error types match the contract).
//
// `request` has the decoded `params`, `payload`, (and `query`, `headers`).
// Handlers fail with the errors declared on the endpoint (TaskNotFound).
// `build` may itself be an Effect: use it to grab services like `TaskRepo` once
// (import it from "./repo.ts").

export const TasksLive = HttpApiBuilder.group(TasklyApi, "tasks", (handlers) =>
	Effect.succeed(
		handlers
			.handle("list", () => Effect.die("TODO"))
			.handle("get", () => Effect.die("TODO"))
			.handle("create", () => Effect.die("TODO"))
			.handle("update", () => Effect.die("TODO"))
			.handle("remove", () => Effect.die("TODO")),
	),
);

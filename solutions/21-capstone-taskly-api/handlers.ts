import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { TasklyApi } from "./api.ts";
import { TaskRepo } from "./repo.ts";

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
// `build` may itself be an Effect: use it to grab services like `TaskRepo` once.

export const TasksLive = HttpApiBuilder.group(TasklyApi, "tasks", (handlers) =>
	Effect.gen(function* () {
		const repo = yield* TaskRepo;
		return handlers
			.handle("list", () => repo.list)
			.handle("get", ({ params }) => repo.get(params.id))
			.handle("create", ({ payload }) => repo.create(payload.title))
			.handle("update", ({ params, payload }) => repo.update(params.id, payload))
			.handle("remove", ({ params }) => repo.remove(params.id));
	}),
);

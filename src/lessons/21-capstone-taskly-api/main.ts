/**
 * The entry point (NOT tested). Run it with:
 *
 *   bun src/lessons/21-capstone-taskly-api/main.ts
 *   curl -X POST localhost:3000/tasks -H 'content-type: application/json' -d '{"title":"Ship it"}'
 *   curl localhost:3000/tasks
 *
 * `Layer.launch` turns a layer into a long-running Effect: build it, then
 * keep it alive until interrupted. `BunRuntime.runMain` handles Ctrl-C by
 * interrupting that Effect, which closes the server gracefully (lesson 12).
 */
import { BunRuntime } from "@effect/platform-bun";
import { Layer } from "effect";

import { BunServerLive } from "./server.ts";

Layer.launch(BunServerLive(3000)).pipe(BunRuntime.runMain);

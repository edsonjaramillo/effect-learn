/**
 * An entry point (NOT tested). Run it with:
 *
 *   bun src/lessons/19-platform/main.ts
 *
 * This is the "edge of the world" from lesson 1, done properly for a real app:
 *   1. build the program as an Effect that still *requires* platform services,
 *   2. provide the Bun implementations (`BunServices.layer`) once, at the edge,
 *   3. hand the result to `BunRuntime.runMain` (never `Effect.runPromise`) so you
 *      get Ctrl-C → interruption → finalizers, exit codes and error reporting.
 */
import { BunRuntime, BunServices } from "@effect/platform-bun";
import { Effect, Layer } from "effect";

import { TaskFileStore, taskFileStoreLayer } from "./challenge.ts";

const program = Effect.gen(function* () {
	const store = yield* TaskFileStore;

	yield* store.save({ id: "1", title: "Read the platform lesson", done: false });
	yield* store.save({ id: "2", title: "Persist tasks as JSON", done: true });

	const tasks = yield* store.list;
	yield* Effect.log(`Taskly has ${tasks.length} tasks on disk`);
});

// The store needs FileSystem | Path ... which Bun provides.
const storeLayer = taskFileStoreLayer("./.taskly-data").pipe(Layer.provide(BunServices.layer));

program.pipe(Effect.provide(storeLayer), BunRuntime.runMain);

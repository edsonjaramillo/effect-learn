// NOTE: the skeleton has unused imports (Exit, Fiber, TestClock, …). They disappear
// from the lint output as you use them.
import { assert, describe, it, layer } from "@effect/vitest";
import { Effect, Exit, Fiber, Layer, Option, Ref } from "effect";
import { TestClock } from "effect/testing";

import type { Task } from "./subject.ts";
import { RepoUnavailable, TaskRepo, TaskReminder, taskReminderLayer } from "./subject.ts";

// ---------------------------------------------------------------------------
// Test data (given)
// ---------------------------------------------------------------------------
// The TestClock starts at time 0, so "now" is 0 unless you call `TestClock.setTime`.

export const soon: Task = { id: "soon", title: "Pay rent", dueAt: 1000, reminded: false };
export const sooner: Task = { id: "sooner", title: "Call mum", dueAt: 500, reminded: false };
export const later: Task = { id: "later", title: "Plan holiday", dueAt: 60_000, reminded: false };
export const done: Task = { id: "done", title: "Already reminded", dueAt: 100, reminded: true };

// ---------------------------------------------------------------------------
// 1. A test TaskRepo layer
// ---------------------------------------------------------------------------
// An in-memory `TaskRepo` seeded with `tasks`, backed by a `Ref`.
//   - `markReminded(id)` flips `reminded` to true for that task.
//   - `all` fails with `RepoUnavailable({ attempt })` for its first
//     `options.failFirst` calls (default 0), then succeeds.
// Hint: Layer.effect(TaskRepo, Effect.gen(...)) with one Ref for the tasks and
// one for the call counter.

export const makeTaskRepoLayer = (
	_tasks: ReadonlyArray<Task>,
	_options: { readonly failFirst?: number } = {},
): Layer.Layer<TaskRepo> =>
	// TODO: Layer.effect(TaskRepo, Effect.gen(...)) with a Ref for the tasks and a Ref counting `all` calls
	Layer.effect(TaskRepo, Effect.die("TODO"));

/** `TaskReminder` wired to a test repo. Provides both `TaskReminder` and `TaskRepo`. */
export const makeTestLayer = (
	tasks: ReadonlyArray<Task>,
	options: { readonly failFirst?: number } = {},
): Layer.Layer<TaskReminder | TaskRepo> =>
	taskReminderLayer.pipe(Layer.provideMerge(makeTaskRepoLayer(tasks, options)));

// ---------------------------------------------------------------------------
// 2. it.effect: plain tests
// ---------------------------------------------------------------------------

describe("20 — Testing", () => {
	it.effect("2. dueSoon returns unreminded tasks within the window, ordered by dueAt", () =>
		// TODO: seed [later, soon, done, sooner]; dueSoon("1 second") → ids ["sooner", "soon"]
		Effect.sync(() => assert.fail("TODO")),
	);

	it.effect("2. dueSoon follows the (test) clock", () =>
		// TODO: seed [later]; empty at time 0; after TestClock.setTime(59_000) → ["later"]
		Effect.sync(() => assert.fail("TODO")),
	);

	it.effect("2. remind marks tasks as reminded, so a second call returns nothing", () =>
		// TODO: seed [soon, sooner, later]; remind twice; second is []; the repo says which are reminded
		Effect.sync(() => assert.fail("TODO")),
	);

	// -----------------------------------------------------------------------
	// 3. TestClock: retries without waiting
	// -----------------------------------------------------------------------
	// Backoff is 100ms, 200ms, 400ms. A real test would wait 700ms; with the
	// TestClock it takes none. Pattern: fork → adjust the clock → join.

	it.effect("3. dueSoon recovers after two failures (retry with backoff)", () =>
		// TODO: failFirst: 2; Effect.forkChild, TestClock.adjust (100ms, then 200ms), Fiber.join
		Effect.sync(() => assert.fail("TODO")),
	);

	it.effect("3. dueSoon does not retry before the backoff has elapsed", () =>
		// TODO: failFirst: 2; adjust 99ms → fiber.pollUnsafe() is undefined; adjust the rest → it is done
		Effect.sync(() => assert.fail("TODO")),
	);

	it.effect("3. remindAfter sleeps for the delay before reminding", () =>
		// TODO: fork remindAfter("5 minutes", ...); adjust 4 minutes → not done; adjust 1 more → 1 reminded task
		Effect.sync(() => assert.fail("TODO")),
	);

	// -----------------------------------------------------------------------
	// 4. Testing failures: Effect.flip and Effect.exit
	// -----------------------------------------------------------------------

	it.effect("4. dueSoon fails with RepoUnavailable once the retries are exhausted", () =>
		// TODO: failFirst: 4; fork `Effect.flip(...)`, adjust 700ms, join → RepoUnavailable({ attempt: 4 })
		Effect.sync(() => assert.fail("TODO")),
	);

	it.effect("4. a failed remind marks nothing as reminded", () =>
		// TODO: failFirst: 4; fork `Effect.exit(...)`, adjust, join; check Exit.isFailure and the error inside,
		// then read `TaskRepo.all` (it succeeds from the 5th call on) and check no task is reminded
		Effect.sync(() => assert.fail("TODO")),
	);

	// -----------------------------------------------------------------------
	// 5. it.live: the real clock
	// -----------------------------------------------------------------------

	it.live("5. remindAfter really waits with the live clock", () =>
		// TODO: it.live: no TestClock, real time. remindAfter("20 millis", "1 hour") on [later]
		Effect.sync(() => assert.fail("TODO")),
	);
});

// ---------------------------------------------------------------------------
// 6. layer(...): share one layer between several tests
// ---------------------------------------------------------------------------
// The layer is built once for the whole block (use `buildPerTest: true` for a
// fresh one per test). Tests inside get `it.effect` with the layer's services
// already provided. Beware: shared state is shared between tests!

layer(makeTestLayer([soon, later]))("20 — Testing: shared layer", (it) => {
	it.effect("6. the shared layer provides TaskReminder", () =>
		// TODO: the layer comes from `layer(...)`: no Effect.provide needed
		Effect.sync(() => assert.fail("TODO")),
	);

	it.effect("6. ...and the same TaskRepo that the reminder uses", () =>
		// TODO: remind via TaskReminder, then look at TaskRepo.all
		Effect.sync(() => assert.fail("TODO")),
	);
});

layer(makeTestLayer([soon]), { buildPerTest: true })("20 — Testing: layer per test", (it) => {
	it.effect("6. a fresh layer: mutating state here...", () =>
		// TODO: remind, then dueSoon is []
		Effect.sync(() => assert.fail("TODO")),
	);

	it.effect("6. ...does not leak into this test", () =>
		// TODO: dueSoon still finds the task
		Effect.sync(() => assert.fail("TODO")),
	);
});

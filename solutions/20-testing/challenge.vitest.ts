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
	tasks: ReadonlyArray<Task>,
	options: { readonly failFirst?: number } = {},
): Layer.Layer<TaskRepo> =>
	Layer.effect(
		TaskRepo,
		Effect.gen(function* () {
			const store = yield* Ref.make(tasks);
			const calls = yield* Ref.make(0);
			return TaskRepo.of({
				all: Effect.gen(function* () {
					const attempt = yield* Ref.updateAndGet(calls, (n) => n + 1);
					if (attempt <= (options.failFirst ?? 0)) {
						return yield* new RepoUnavailable({ attempt });
					}
					return yield* Ref.get(store);
				}),
				markReminded: (id) =>
					Ref.update(store, (all) =>
						all.map((task) => (task.id === id ? { ...task, reminded: true } : task)),
					),
			});
		}),
	);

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
		Effect.gen(function* () {
			const reminder = yield* TaskReminder;
			// now = 0, window = 1 second: `soon` and `sooner` qualify, not `later`/`done`
			const due = yield* reminder.dueSoon("1 second");
			assert.deepStrictEqual(
				due.map((task) => task.id),
				["sooner", "soon"],
			);
		}).pipe(Effect.provide(makeTestLayer([later, soon, done, sooner]))),
	);

	it.effect("2. dueSoon follows the (test) clock", () =>
		Effect.gen(function* () {
			const reminder = yield* TaskReminder;
			assert.deepStrictEqual(yield* reminder.dueSoon("1 second"), []);

			yield* TestClock.setTime(59_000); // now `later` is within a 1 second window
			const due = yield* reminder.dueSoon("1 second");
			assert.deepStrictEqual(
				due.map((task) => task.id),
				["later"],
			);
		}).pipe(Effect.provide(makeTestLayer([later]))),
	);

	it.effect("2. remind marks tasks as reminded, so a second call returns nothing", () =>
		Effect.gen(function* () {
			const reminder = yield* TaskReminder;
			const repo = yield* TaskRepo;

			const first = yield* reminder.remind("1 second");
			assert.strictEqual(first.length, 2);

			assert.deepStrictEqual(yield* reminder.remind("1 second"), []);
			const stored = yield* repo.all;
			assert.deepStrictEqual(
				stored.filter((task) => task.reminded).map((task) => task.id),
				["soon", "sooner"],
			);
		}).pipe(Effect.provide(makeTestLayer([soon, sooner, later]))),
	);

	// -----------------------------------------------------------------------
	// 3. TestClock: retries without waiting
	// -----------------------------------------------------------------------
	// Backoff is 100ms, 200ms, 400ms. A real test would wait 700ms; with the
	// TestClock it takes none. Pattern: fork → adjust the clock → join.

	it.effect("3. dueSoon recovers after two failures (retry with backoff)", () =>
		Effect.gen(function* () {
			const reminder = yield* TaskReminder;
			const fiber = yield* Effect.forkChild(reminder.dueSoon("1 second"));

			yield* TestClock.adjust("100 millis"); // 1st retry
			yield* TestClock.adjust("200 millis"); // 2nd retry
			const due = yield* Fiber.join(fiber);

			assert.deepStrictEqual(
				due.map((task) => task.id),
				["soon"],
			);
		}).pipe(Effect.provide(makeTestLayer([soon], { failFirst: 2 }))),
	);

	it.effect("3. dueSoon does not retry before the backoff has elapsed", () =>
		Effect.gen(function* () {
			const reminder = yield* TaskReminder;
			const fiber = yield* Effect.forkChild(reminder.dueSoon("1 second"));

			yield* TestClock.adjust("99 millis");
			assert.isUndefined(fiber.pollUnsafe()); // still waiting for the first backoff

			yield* TestClock.adjust("1 millis");
			yield* TestClock.adjust("200 millis");
			assert.isDefined(fiber.pollUnsafe()); // finished
		}).pipe(Effect.provide(makeTestLayer([soon], { failFirst: 2 }))),
	);

	it.effect("3. remindAfter sleeps for the delay before reminding", () =>
		Effect.gen(function* () {
			const reminder = yield* TaskReminder;
			const fiber = yield* Effect.forkChild(reminder.remindAfter("5 minutes", "1 second"));

			yield* TestClock.adjust("4 minutes");
			assert.isUndefined(fiber.pollUnsafe());

			yield* TestClock.adjust("1 minute");
			const reminded = yield* Fiber.join(fiber);
			assert.strictEqual(reminded.length, 1);
		}).pipe(Effect.provide(makeTestLayer([soon]))),
	);

	// -----------------------------------------------------------------------
	// 4. Testing failures: Effect.flip and Effect.exit
	// -----------------------------------------------------------------------

	it.effect("4. dueSoon fails with RepoUnavailable once the retries are exhausted", () =>
		Effect.gen(function* () {
			const reminder = yield* TaskReminder;
			// 4 failures = the first attempt + 3 retries → give up
			const fiber = yield* Effect.forkChild(Effect.flip(reminder.dueSoon("1 second")));
			yield* TestClock.adjust("700 millis");

			const error = yield* Fiber.join(fiber);
			assert.deepStrictEqual(error, new RepoUnavailable({ attempt: 4 }));
		}).pipe(Effect.provide(makeTestLayer([soon], { failFirst: 4 }))),
	);

	it.effect("4. a failed remind marks nothing as reminded", () =>
		Effect.gen(function* () {
			const reminder = yield* TaskReminder;
			const fiber = yield* Effect.forkChild(Effect.exit(reminder.remind("1 second")));
			yield* TestClock.adjust("700 millis");

			const exit = yield* Fiber.join(fiber);
			assert.isTrue(Exit.isFailure(exit));
			assert.deepStrictEqual(
				Exit.findErrorOption(exit),
				Option.some(new RepoUnavailable({ attempt: 4 })),
			);

			// The repo has used up its failures now: nothing may have been marked.
			const repo = yield* TaskRepo;
			const tasks = yield* repo.all;
			assert.deepStrictEqual(
				tasks.map((task) => task.reminded),
				[false],
			);
		}).pipe(Effect.provide(makeTestLayer([soon], { failFirst: 4 }))),
	);

	// -----------------------------------------------------------------------
	// 5. it.live: the real clock
	// -----------------------------------------------------------------------

	it.live("5. remindAfter really waits with the live clock", () =>
		Effect.gen(function* () {
			const reminder = yield* TaskReminder;
			const start = Date.now();
			const reminded = yield* reminder.remindAfter("20 millis", "1 hour");
			assert.strictEqual(reminded.length, 1);
			assert.isAtLeast(Date.now() - start, 15);
		}).pipe(Effect.provide(makeTestLayer([later]))),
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
		Effect.gen(function* () {
			const reminder = yield* TaskReminder;
			const due = yield* reminder.dueSoon("1 second");
			assert.deepStrictEqual(
				due.map((task) => task.id),
				["soon"],
			);
		}),
	);

	it.effect("6. ...and the same TaskRepo that the reminder uses", () =>
		Effect.gen(function* () {
			const reminder = yield* TaskReminder;
			const repo = yield* TaskRepo;
			yield* reminder.remind("1 second");
			const stored = yield* repo.all;
			assert.strictEqual(stored.find((task) => task.id === "soon")?.reminded, true);
		}),
	);
});

layer(makeTestLayer([soon]), { buildPerTest: true })("20 — Testing: layer per test", (it) => {
	it.effect("6. a fresh layer: mutating state here...", () =>
		Effect.gen(function* () {
			const reminder = yield* TaskReminder;
			yield* reminder.remind("1 second");
			assert.deepStrictEqual(yield* reminder.dueSoon("1 second"), []);
		}),
	);

	it.effect("6. ...does not leak into this test", () =>
		Effect.gen(function* () {
			const reminder = yield* TaskReminder;
			assert.strictEqual((yield* reminder.dueSoon("1 second")).length, 1);
		}),
	);
});

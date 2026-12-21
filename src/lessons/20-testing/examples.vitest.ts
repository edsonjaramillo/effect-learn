/**
 * Worked examples (given, already passing). Read these, then write your own
 * tests in `challenge.vitest.ts`. They use a toy `Counter`, not the Taskly subject.
 */
import { assert, describe, it, layer } from "@effect/vitest";
import { Context, Data, Effect, Exit, Fiber, Layer, Ref } from "effect";
import { TestClock } from "effect/testing";

class Counter extends Context.Service<Counter, { readonly next: Effect.Effect<number> }>()(
	"examples/Counter",
) {}

/** A fresh, deterministic counter: the "test double" for a real id generator. */
const CounterTest = Layer.effect(
	Counter,
	Effect.gen(function* () {
		const ref = yield* Ref.make(0);
		return Counter.of({ next: Ref.updateAndGet(ref, (n) => n + 1) });
	}),
);

class Boom extends Data.TaggedError("Boom")<{ readonly at: number }> {}

describe("examples", () => {
	// 1. `it.effect` takes a function returning an Effect. It is run for you, with
	//    a TestClock + TestConsole. `assert` is vitest's chai `assert`.
	it.effect("it.effect runs an Effect", () =>
		Effect.gen(function* () {
			const counter = yield* Counter;
			assert.strictEqual(yield* counter.next, 1);
			assert.strictEqual(yield* counter.next, 2);
		}).pipe(Effect.provide(CounterTest)),
	);

	// 2. Failures are values: `Effect.flip` swaps error and success channels,
	//    so the *error* becomes what you assert on. (No try/catch, no `rejects`.)
	it.effect("Effect.flip turns the error into the success value", () =>
		Effect.gen(function* () {
			const error = yield* Effect.flip(new Boom({ at: 3 }));
			assert.deepStrictEqual(error, new Boom({ at: 3 }));
		}),
	);

	// 3. `Effect.exit` captures the whole outcome (failure, defect, interruption).
	it.effect("Effect.exit captures success and failure", () =>
		Effect.gen(function* () {
			assert.deepStrictEqual(yield* Effect.exit(Effect.succeed(1)), Exit.succeed(1));
			const exit = yield* Effect.exit(Effect.die("bug"));
			assert.isTrue(Exit.hasDies(exit)); // a defect, not a typed error
		}),
	);

	// 4. TestClock: time only moves when you say so. `Effect.sleep("1 hour")` is instant.
	it.effect("TestClock.adjust releases sleepers", () =>
		Effect.gen(function* () {
			const fiber = yield* Effect.forkChild(Effect.sleep("1 hour").pipe(Effect.as("woke up")));
			yield* TestClock.adjust("59 minutes");
			assert.isUndefined(fiber.pollUnsafe()); // still asleep
			yield* TestClock.adjust("1 minute");
			assert.strictEqual(yield* Fiber.join(fiber), "woke up");
		}),
	);

	// 5. `it.live` uses the real clock (and real console).
	it.live("it.live uses the real clock", () =>
		Effect.gen(function* () {
			const before = Date.now();
			yield* Effect.sleep("10 millis");
			assert.isAtLeast(Date.now() - before, 5);
		}),
	);
});

// 6. `layer(...)` builds a layer once and provides it to every test in the block.
layer(CounterTest)("examples with a shared layer", (it) => {
	it.effect("first test sees 1", () =>
		Effect.gen(function* () {
			const counter = yield* Counter;
			assert.strictEqual(yield* counter.next, 1);
		}),
	);

	it.effect("second test shares the state: sees 2", () =>
		Effect.gen(function* () {
			const counter = yield* Counter;
			assert.strictEqual(yield* counter.next, 2);
		}),
	);
});

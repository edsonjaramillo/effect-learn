import { describe, expect, expectTypeOf, test } from "bun:test";

import { Effect } from "effect";

import type { CompleteTaskR, CreateTaskR, Task, TaskRepoShape } from "./challenge.ts";
import {
	canAddTask,
	completeTask,
	createTask,
	IdGenerator,
	makeInMemoryRepo,
	MaxTasks,
	TaskClock,
	TaskNotFound,
	TaskRepo,
	withFixedClock,
	withTestServices,
} from "./challenge.ts";

const task = (id: string, done: boolean): Task => ({ id, title: id, createdAt: 0, done });

const setup = () => {
	const repo = makeInMemoryRepo();
	const provide = <A, E, R>(self: Effect.Effect<A, E, R>) =>
		withTestServices(self, { repo, idPrefix: "t-", ms: 1000 });
	return { repo, provide };
};

describe("09 — Services", () => {
	test("1. TaskClock is a service key with the right identity", () => {
		expect(TaskClock.key).toBe("taskly/TaskClock");
		const program = TaskClock.use((c) => c.now);
		expect(
			Effect.runSync(Effect.provideService(program, TaskClock, { now: Effect.succeed(5) })),
		).toBe(5);
	});

	test("2. createTask uses IdGenerator, TaskClock and TaskRepo", () => {
		const { repo, provide } = setup();
		const program = Effect.gen(function* () {
			const first = yield* createTask("Write docs");
			const second = yield* createTask("Ship");
			return [first, second] as const;
		});
		const [first, second] = Effect.runSync(provide(program));
		expect(first).toStrictEqual({ id: "t-1", title: "Write docs", createdAt: 1000, done: false });
		expect(second.id).toBe("t-2");
		expect(Effect.runSync(repo.all).map((t) => t.id)).toStrictEqual(["t-1", "t-2"]);
	});

	test("2. createTask is lazy: nothing is saved until it runs", () => {
		const { repo, provide } = setup();
		const program = provide(createTask("Lazy"));
		expect(Effect.runSync(repo.all)).toHaveLength(0);
		Effect.runSync(program);
		expect(Effect.runSync(repo.all)).toHaveLength(1);
	});

	test("2. completeTask marks the task done and persists it", () => {
		const { repo, provide } = setup();
		const done = Effect.runSync(
			provide(
				Effect.gen(function* () {
					const task = yield* createTask("Finish");
					return yield* completeTask(task.id);
				}),
			),
		);
		expect(done.done).toBe(true);
		expect(Effect.runSync(repo.findById("t-1")).done).toBe(true);
	});

	test("2. completeTask fails with TaskNotFound", () => {
		const { provide } = setup();
		const error = Effect.runSync(Effect.flip(provide(completeTask("nope"))));
		expect(error).toBeInstanceOf(TaskNotFound);
		expect(error.id).toBe("nope");
	});

	test("3. in-memory repo upserts and preserves insertion order", () => {
		const repo = makeInMemoryRepo();
		Effect.runSync(repo.save(task("a", false)));
		Effect.runSync(repo.save(task("b", false)));
		Effect.runSync(repo.save(task("a", true)));
		const all = Effect.runSync(repo.all);
		expect(all.map((t) => `${t.id}:${t.done}`)).toStrictEqual(["a:true", "b:false"]);
		expect(Effect.runSync(Effect.flip(repo.findById("zzz"))).id).toBe("zzz");
	});

	test("4. withFixedClock only removes TaskClock", () => {
		const program = Effect.gen(function* () {
			const clock = yield* TaskClock;
			const repo = yield* TaskRepo;
			return [yield* clock.now, repo] as const;
		});
		const provided = withFixedClock(program, 42);
		expectTypeOf(provided).toEqualTypeOf<
			Effect.Effect<readonly [number, TaskRepoShape], never, TaskRepo>
		>();
		const repo = makeInMemoryRepo();
		const [now, got] = Effect.runSync(Effect.provideService(provided, TaskRepo, repo));
		expect(now).toBe(42);
		expect(got).toBe(repo);
	});

	test("4. withTestServices provides everything: ids count up, clock is frozen", () => {
		const { provide } = setup();
		const program = provide(
			Effect.gen(function* () {
				const ids = yield* IdGenerator;
				return [yield* ids.next, yield* ids.next] as const;
			}),
		);
		expectTypeOf(program).toEqualTypeOf<Effect.Effect<readonly [string, string]>>();
		expect(Effect.runSync(program)).toStrictEqual(["t-1", "t-2"]);
	});

	// The counter is created once per `withTestServices` call (not once per run), so
	// running the same provided program twice keeps counting up.
	test("4. the id counter belongs to one withTestServices call", () => {
		const { provide } = setup();
		const once = provide(createTask("x"));
		expect(Effect.runSync(once).id).toBe("t-1");
		// Same provided program, run again: its counter keeps going…
		expect(Effect.runSync(once).id).toBe("t-2");
		// …but a second withTestServices call starts from scratch
		expect(Effect.runSync(setup().provide(createTask("y"))).id).toBe("t-1");
	});

	test("5. MaxTasks is a Reference: usable without providing, overridable", () => {
		expectTypeOf(canAddTask(1)).toEqualTypeOf<Effect.Effect<boolean>>();
		expect(MaxTasks.key).toBe("taskly/MaxTasks");
		expect(Effect.runSync(canAddTask(99))).toBe(true);
		expect(Effect.runSync(canAddTask(100))).toBe(false);
		expect(Effect.runSync(Effect.provideService(canAddTask(3), MaxTasks, 3))).toBe(false);
		expect(Effect.runSync(Effect.provideService(canAddTask(2), MaxTasks, 3))).toBe(true);
	});

	test("6. type-level", () => {
		expectTypeOf<CreateTaskR>().toEqualTypeOf<IdGenerator | TaskClock | TaskRepo>();
		expectTypeOf<CompleteTaskR>().toEqualTypeOf<TaskRepo>();
		const provided = withTestServices(createTask("x"), {
			repo: makeInMemoryRepo(),
			idPrefix: "",
			ms: 0,
		});
		expectTypeOf<Effect.Services<typeof provided>>().toEqualTypeOf<never>();
	});
});

import { Effect } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export interface Task {
	readonly id: number;
	readonly title: string;
	readonly done: boolean;
}

/** A fake API. `calls` lets the tests check you are lazy. */
export const fakeApi = {
	calls: 0,
	fetchTasks(): Promise<ReadonlyArray<Task>> {
		this.calls++;
		return Promise.resolve([
			{ id: 1, title: "Learn Effect", done: false },
			{ id: 2, title: "Build Taskly", done: false },
		]);
	},
};

// ---------------------------------------------------------------------------
// 1. Succeed with "Welcome to Taskly"
// ---------------------------------------------------------------------------

export const welcome: Effect.Effect<string> = Effect.succeed("Welcome to Taskly");

// ---------------------------------------------------------------------------
// 2. A lazy id generator
// ---------------------------------------------------------------------------

export const makeIdGenerator = () => {
	let current = 0;

	// TODO: each run increments `current` and returns the new value.
	const next: Effect.Effect<number> = Effect.sync(() => {
		current += 1;
		return current;
	});
	return { next, peek: () => current };
};

// ---------------------------------------------------------------------------
// 3. Validate a title (a function that returns an Effect)
// ---------------------------------------------------------------------------

export const validateTitle = (title: string): Effect.Effect<string, string> => {
	const trimmed = title.trim();

	if (trimmed === "") {
		return Effect.fail("Title cannot be empty");
	}

	return Effect.succeed(trimmed);
};

// ---------------------------------------------------------------------------
// 4. Wrap the Promise-based API
// ---------------------------------------------------------------------------

export const loadTasks: Effect.Effect<ReadonlyArray<Task>> = Effect.promise(async () => {
	const tasks = await fakeApi.fetchTasks();
	return tasks;
});

// ---------------------------------------------------------------------------
// 5. Type-level: derive these with Effect.Success / Effect.Error / Effect.Services
// ---------------------------------------------------------------------------

export type WelcomeA = Effect.Success<typeof welcome>;
export type ValidateE = Effect.Error<ReturnType<typeof validateTitle>>;
export type LoadTasksR = Effect.Services<typeof loadTasks>;

// ---------------------------------------------------------------------------
// 6. Run it at the edge
// ---------------------------------------------------------------------------

export const main = async (): Promise<number> => {
	// TODO: run `loadTasks` and return how many tasks there are
	const tasks = await Effect.runPromise(loadTasks);
	return tasks.length;
};

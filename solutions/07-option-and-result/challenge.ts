import type { Cause } from "effect";
import { Effect, Option, Result } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export type Priority = "low" | "medium" | "high";

export interface Task {
	readonly id: number;
	readonly title: string;
	readonly priority: Priority;
	/** Optional on purpose: not every task has an owner. */
	readonly ownerId?: number;
}

export interface User {
	readonly id: number;
	readonly name: string;
}

export const tasks: ReadonlyArray<Task> = [
	{ id: 1, title: "Learn Effect", priority: "high", ownerId: 10 },
	{ id: 2, title: "Build Taskly", priority: "medium" },
	{ id: 3, title: "Ship it", priority: "low", ownerId: 99 }, // owner 99 does not exist
];

export const users: ReadonlyArray<User> = [
	{ id: 10, name: "Ada" },
	{ id: 11, name: "Linus" },
];

// ---------------------------------------------------------------------------
// 1. Option: a safe lookup
// ---------------------------------------------------------------------------

export const findTask = (id: number): Option.Option<Task> =>
	Option.fromNullishOr(tasks.find((t) => t.id === id));

export const findUser = (id: number): Option.Option<User> =>
	Option.fromNullishOr(users.find((u) => u.id === id));

// ---------------------------------------------------------------------------
// 2. Option: transform and unwrap
// ---------------------------------------------------------------------------

// Title of the task, or "(unknown task)" when it does not exist.
export const titleOrUnknown = (id: number): string =>
	findTask(id).pipe(
		Option.map((t) => t.title),
		Option.getOrElse(() => "(unknown task)"),
	);

// ---------------------------------------------------------------------------
// 3. Option.gen: chain several lookups that may each be missing
// ---------------------------------------------------------------------------

// Name of the task's owner. None if the task, its ownerId, or the user is missing.
export const ownerName = (taskId: number): Option.Option<string> =>
	Option.gen(function* () {
		const task = yield* findTask(taskId);
		const ownerId = yield* Option.fromUndefinedOr(task.ownerId);
		const user = yield* findUser(ownerId);
		return user.name;
	});

// ---------------------------------------------------------------------------
// 4. Result: parse, don't validate
// ---------------------------------------------------------------------------

// "low" | "medium" | "high" (case-insensitive, surrounding whitespace ignored) → success.
// Anything else → failure with `Unknown priority: "<trimmed input>"`.
export const parsePriority = (input: string): Result.Result<Priority, string> => {
	const normalized = input.trim().toLowerCase();
	switch (normalized) {
		case "low":
		case "medium":
		case "high":
			return Result.succeed(normalized);
		default:
			return Result.fail(`Unknown priority: "${input.trim()}"`);
	}
};

// ---------------------------------------------------------------------------
// 5. Result: fold it into a message
// ---------------------------------------------------------------------------

// Success → `Priority set to <p>`; failure → the error message itself.
export const priorityMessage = (input: string): string =>
	Result.match(parsePriority(input), {
		onFailure: (message) => message,
		onSuccess: (p) => `Priority set to ${p}`,
	});

// ---------------------------------------------------------------------------
// 6. Option → Effect
// ---------------------------------------------------------------------------

// Fail with NoSuchElementError when the task does not exist.
export const getTask = (id: number): Effect.Effect<Task, Cause.NoSuchElementError> =>
	Effect.fromOption(findTask(id));

// ---------------------------------------------------------------------------
// 7. Result → Effect, inside Effect.gen
// ---------------------------------------------------------------------------

// Look up the task (must exist), parse `rawPriority` (must be valid), and succeed with
// the task updated to the new priority. The error channel is `string | NoSuchElementError`.
// Hint: Option and Result are NOT yieldable in Effect.gen — convert them first.
export const reprioritize = (
	id: number,
	rawPriority: string,
): Effect.Effect<Task, string | Cause.NoSuchElementError> =>
	Effect.gen(function* () {
		const task = yield* getTask(id);
		const priority = yield* Effect.fromResult(parsePriority(rawPriority));
		return { ...task, priority };
	});

// ---------------------------------------------------------------------------
// 8. Effect → Result / Option (never fails)
// ---------------------------------------------------------------------------

// Turn the failure channel into a value: the Effect cannot fail anymore.
export const reprioritizeResult = (
	id: number,
	rawPriority: string,
): Effect.Effect<Result.Result<Task, string | Cause.NoSuchElementError>> =>
	Effect.result(reprioritize(id, rawPriority));

// ---------------------------------------------------------------------------
// 9. Type-level
// ---------------------------------------------------------------------------

// The success and error types of `reprioritize`, derived (not hand-written).
export type ReprioritizeA = Effect.Success<ReturnType<typeof reprioritize>>;
export type ReprioritizeE = Effect.Error<ReturnType<typeof reprioritize>>;

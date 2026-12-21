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

export const findTask = (_id: number): Option.Option<Task> => {
	// TODO: Option.fromNullishOr(tasks.find(...))
	throw new Error("TODO");
};

export const findUser = (_id: number): Option.Option<User> => {
	// TODO
	throw new Error("TODO");
};

// ---------------------------------------------------------------------------
// 2. Option: transform and unwrap
// ---------------------------------------------------------------------------

// Title of the task, or "(unknown task)" when it does not exist.
export const titleOrUnknown = (_id: number): string => {
	// TODO: Option.map + Option.getOrElse
	throw new Error("TODO");
};

// ---------------------------------------------------------------------------
// 3. Option.gen: chain several lookups that may each be missing
// ---------------------------------------------------------------------------

// Name of the task's owner. None if the task, its ownerId, or the user is missing.
export const ownerName = (_taskId: number): Option.Option<string> => {
	// TODO: Option.gen with three `yield*`s (task, ownerId, user)
	throw new Error("TODO");
};

// ---------------------------------------------------------------------------
// 4. Result: parse, don't validate
// ---------------------------------------------------------------------------

// "low" | "medium" | "high" (case-insensitive, surrounding whitespace ignored) → success.
// Anything else → failure with `Unknown priority: "<trimmed input>"`.
export const parsePriority = (_input: string): Result.Result<Priority, string> => {
	// TODO: Result.succeed / Result.fail
	throw new Error("TODO");
};

// ---------------------------------------------------------------------------
// 5. Result: fold it into a message
// ---------------------------------------------------------------------------

// Success → `Priority set to <p>`; failure → the error message itself.
export const priorityMessage = (_input: string): string => {
	// TODO: Result.match
	throw new Error("TODO");
};

// ---------------------------------------------------------------------------
// 6. Option → Effect
// ---------------------------------------------------------------------------

// Fail with NoSuchElementError when the task does not exist.
export const getTask = (_id: number): Effect.Effect<Task, Cause.NoSuchElementError> =>
	// TODO: Effect.fromOption
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 7. Result → Effect, inside Effect.gen
// ---------------------------------------------------------------------------

// Look up the task (must exist), parse `rawPriority` (must be valid), and succeed with
// the task updated to the new priority. The error channel is `string | NoSuchElementError`.
// Hint: Option and Result are NOT yieldable in Effect.gen — convert them first.
export const reprioritize = (
	_id: number,
	_rawPriority: string,
): Effect.Effect<Task, string | Cause.NoSuchElementError> =>
	// TODO: Effect.gen + Effect.fromResult
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 8. Effect → Result / Option (never fails)
// ---------------------------------------------------------------------------

// Turn the failure channel into a value: the Effect cannot fail anymore.
export const reprioritizeResult = (
	_id: number,
	_rawPriority: string,
): Effect.Effect<Result.Result<Task, string | Cause.NoSuchElementError>> =>
	// TODO: Effect.result
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 9. Type-level
// ---------------------------------------------------------------------------

// The success and error types of `reprioritize`, derived (not hand-written).
export type ReprioritizeA = "TODO";
export type ReprioritizeE = "TODO";

import type { Scope } from "effect";
import { Context, Effect, Layer } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

/** Every open/close/cleanup is recorded here so tests can inspect it. */
export type Log = Array<string>;

/** Append an entry to the log (as an Effect, so it is lazy). */
export const record = (log: Log, entry: string): Effect.Effect<void> =>
	Effect.sync(() => {
		log.push(entry);
	});

/** A fake database connection. */
export interface Connection {
	readonly name: string;
	readonly query: (sql: string) => Effect.Effect<ReadonlyArray<string>>;
}

export const makeConnection = (name: string): Connection => ({
	name,
	query: (sql) => Effect.succeed([`${name}: ${sql}`]),
});

/** A service for the layer exercise (services were covered in lesson 9). */
export class TaskDb extends Context.Service<
	TaskDb,
	{ readonly listTitles: Effect.Effect<ReadonlyArray<string>> }
>()("TaskDb") {}

// ---------------------------------------------------------------------------
// 1. A scoped resource: acquireRelease
// ---------------------------------------------------------------------------
// Acquire: record `open:<name>` and return `makeConnection(name)`.
// Release: record `close:<name>`.

export const connect = (_log: Log, _name: string): Effect.Effect<Connection, never, Scope.Scope> =>
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 2. Close the scope: Effect.scoped
// ---------------------------------------------------------------------------
// Connect to "main", run `use` with the connection, and make sure the
// connection is closed afterwards — on success, failure AND interruption.
// Note the return type: `Scope` is gone from the requirements.

export const withConnection = <A, E>(
	_log: Log,
	_use: (connection: Connection) => Effect.Effect<A, E>,
): Effect.Effect<A, E> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 3. Finalizer order
// ---------------------------------------------------------------------------
// Connect to "primary" first, then "replica", both in the *caller's* scope.
// (No `Effect.scoped` here — the caller decides when to close.)

export const openBoth = (
	_log: Log,
): Effect.Effect<readonly [Connection, Connection], never, Scope.Scope> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 4. Inspect the exit: Effect.onExit
// ---------------------------------------------------------------------------
// Run `job`; afterwards record `<label>:ok` if it succeeded, otherwise
// `<label>:not-ok` (failure, defect and interruption all count as not ok).
// The result/failure of `job` must be passed through unchanged.

export const audited = <A, E, R>(
	_log: Log,
	_label: string,
	_job: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 5. Always run something: Effect.ensuring
// ---------------------------------------------------------------------------
// Run `job`, then ALWAYS record "flushed" (no matter how `job` ended).

export const withFlush = <A, E, R>(
	_log: Log,
	_job: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 6. Resources inside a Layer: Effect.addFinalizer
// ---------------------------------------------------------------------------
// Build a `TaskDb` layer. When the layer is built record `db:open`; when the
// layer's scope closes record `db:close`. `listTitles` succeeds with
// ["Buy milk"]. Use `Effect.addFinalizer` — a Layer's constructor effect runs
// in the layer's own scope, so you do NOT call `Effect.scoped`.

export const makeTaskDbLayer = (_log: Log): Layer.Layer<TaskDb> =>
	Layer.effect(TaskDb, Effect.die("TODO"));

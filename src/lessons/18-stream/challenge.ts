import { Data, Effect, Schema, Stream } from "effect";

// ---------------------------------------------------------------------------
// Domain (given)
// ---------------------------------------------------------------------------

export class SourceError extends Data.TaggedError("SourceError")<{
	readonly message: string;
}> {}

export class RowError extends Data.TaggedError("RowError")<{
	readonly line: string;
	readonly message: string;
}> {}

/**
 * A CSV row as it arrives: every column is a string. NOTE: this schema takes an
 * **object** `{ id, title, status, hours }`, not an array of columns.
 */
export const TaskRowFromColumns = Schema.Struct({
	id: Schema.FiniteFromString.check(Schema.isInt()),
	title: Schema.NonEmptyString,
	status: Schema.Literals(["todo", "done"]),
	hours: Schema.FiniteFromString.check(Schema.isGreaterThanOrEqualTo(0)),
});

export type TaskRow = typeof TaskRowFromColumns.Type;

export interface Stats {
	readonly count: number;
	readonly done: number;
	readonly totalHours: number;
}

export interface CsvSource {
	/** The raw bytes of the file, in awkwardly-cut chunks (rows span chunks!). */
	readonly bytes: Stream.Stream<Uint8Array, SourceError>;
	/** How many chunks the consumer has pulled so far. */
	readonly pulled: () => number;
}

/**
 * A fake "huge file": `rows` data rows after a header, produced lazily in
 * 16-character chunks. Every `badEvery`-th row is corrupt. If `failAfter` is
 * set the source breaks after that many chunks.
 */
export const makeCsvSource = (options: {
	readonly rows: number;
	readonly badEvery?: number;
	readonly failAfter?: number;
}): CsvSource => {
	let pulled = 0;
	const encoder = new TextEncoder();

	async function* chunks(): AsyncGenerator<Uint8Array> {
		let buffer = "id,title,status,hours\n";
		for (let i = 1; i <= options.rows; i++) {
			const bad = options.badEvery !== undefined && i % options.badEvery === 0;
			buffer += bad
				? "oops,,maybe,-1\n"
				: `${i},Task ${i},${i % 3 === 0 ? "done" : "todo"},${(i % 5) + 1}\n`;
			while (buffer.length >= 16) {
				if (options.failAfter !== undefined && pulled >= options.failAfter) {
					throw new Error("disk on fire");
				}
				pulled += 1;
				yield encoder.encode(buffer.slice(0, 16));
				buffer = buffer.slice(16);
			}
		}
		if (buffer.length > 0) {
			pulled += 1;
			yield encoder.encode(buffer);
		}
	}

	return {
		// `suspend`: every run starts a fresh generator, so `bytes` can be run again.
		// (`pulled` keeps counting across runs.)
		bytes: Stream.suspend(() =>
			Stream.fromAsyncIterable(chunks(), (cause) => new SourceError({ message: String(cause) })),
		),
		pulled: () => pulled,
	};
};

// ---------------------------------------------------------------------------
// 1. A lazy pipeline over an infinite stream
// ---------------------------------------------------------------------------

/** The first `n` squares of even numbers: 4, 16, 36, … (source is infinite!) */
export const evenSquares = (_n: number): Effect.Effect<ReadonlyArray<number>> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 2. Bytes → lines
// ---------------------------------------------------------------------------

/** Decode UTF-8 and split into lines (chunks do NOT align with lines). */
export const csvLines = (
	_bytes: Stream.Stream<Uint8Array, SourceError>,
): Stream.Stream<string, SourceError> => Stream.die("TODO");

// ---------------------------------------------------------------------------
// 3. Parse one line
// ---------------------------------------------------------------------------

/**
 * Split on commas, zip the columns into an object `{ id, title, status, hours }`
 * (the schema takes an object, not an array), decode it with `TaskRowFromColumns`;
 * failures become `RowError`.
 */
export const parseRow = (_line: string): Effect.Effect<TaskRow, RowError> => Effect.die("TODO");

// ---------------------------------------------------------------------------
// 4. The strict row stream
// ---------------------------------------------------------------------------

/** Skip the header line, parse every other line. The first bad row fails the stream. */
export const taskRows = (
	_bytes: Stream.Stream<Uint8Array, SourceError>,
): Stream.Stream<TaskRow, SourceError | RowError> => Stream.die("TODO");

// ---------------------------------------------------------------------------
// 5. The lenient row stream
// ---------------------------------------------------------------------------

/** Like `taskRows`, but silently skips rows that fail to parse. */
export const validRows = (
	_bytes: Stream.Stream<Uint8Array, SourceError>,
): Stream.Stream<TaskRow, SourceError> => Stream.die("TODO");

// ---------------------------------------------------------------------------
// 6. Aggregate
// ---------------------------------------------------------------------------

/** Fold the whole stream into `Stats` without holding all rows in memory. */
export const computeStats = <E>(_rows: Stream.Stream<TaskRow, E>): Effect.Effect<Stats, E> =>
	Effect.die("TODO");

// ---------------------------------------------------------------------------
// 7. Batched inserts
// ---------------------------------------------------------------------------

/**
 * Group rows into batches of `batchSize`, call `insertBatch` for each batch
 * (at most `concurrency` at a time) and report how many batches ran and the
 * sum of the numbers `insertBatch` returned.
 */
export const insertInBatches = <E>(
	_rows: Stream.Stream<TaskRow, E>,
	_options: {
		readonly batchSize: number;
		readonly concurrency: number;
		readonly insertBatch: (batch: ReadonlyArray<TaskRow>) => Effect.Effect<number>;
	},
): Effect.Effect<{ readonly batches: number; readonly inserted: number }, E> => Effect.die("TODO");

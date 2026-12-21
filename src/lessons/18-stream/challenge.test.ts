import { describe, expect, test } from "bun:test";

import { Effect, Exit, Stream } from "effect";

import type { SourceError, TaskRow } from "./challenge.ts";
import {
	RowError,
	computeStats,
	csvLines,
	evenSquares,
	insertInBatches,
	makeCsvSource,
	parseRow,
	taskRows,
	validRows,
} from "./challenge.ts";

const textOf = (stream: Stream.Stream<Uint8Array, SourceError>) =>
	stream.pipe(
		Stream.decodeText(),
		Stream.runCollect,
		Effect.map((parts) => parts.join("")),
	);

describe("18 — Stream", () => {
	test("1. evenSquares terminates on an infinite source", async () => {
		expect(await Effect.runPromise(evenSquares(4))).toStrictEqual([4, 16, 36, 64]);
		expect(await Effect.runPromise(evenSquares(0))).toStrictEqual([]);
	});

	test("2. csvLines re-assembles lines that span chunks", async () => {
		const source = makeCsvSource({ rows: 3 });
		// sanity: the chunks really cut lines in the middle
		expect(
			(await Effect.runPromise(textOf(source.bytes))).startsWith("id,title,status,hours\n1,"),
		).toBe(true);
		const lines = await Effect.runPromise(
			Stream.runCollect(csvLines(makeCsvSource({ rows: 3 }).bytes)),
		);
		expect(lines).toStrictEqual([
			"id,title,status,hours",
			"1,Task 1,todo,2",
			"2,Task 2,todo,3",
			"3,Task 3,done,4",
		]);
	});

	test("3. parseRow decodes good rows", async () => {
		const row = await Effect.runPromise(parseRow("7,Write tests,done,2.5"));
		expect(row).toStrictEqual({ id: 7, title: "Write tests", status: "done", hours: 2.5 });
	});

	test("3. parseRow fails with a RowError carrying the line", async () => {
		const exit = await Effect.runPromiseExit(parseRow("x,,maybe,-1"));
		expect(Exit.isFailure(exit)).toBe(true);
		const error = await Effect.runPromise(Effect.flip(parseRow("x,,maybe,-1")));
		expect(error).toBeInstanceOf(RowError);
		expect(error.line).toBe("x,,maybe,-1");
		expect(error.message.length).toBeGreaterThan(0);
	});

	test("4. taskRows parses every row", async () => {
		const rows = await Effect.runPromise(
			Stream.runCollect(taskRows(makeCsvSource({ rows: 50 }).bytes)),
		);
		expect(rows).toHaveLength(50);
		expect(rows[0]).toStrictEqual({ id: 1, title: "Task 1", status: "todo", hours: 2 });
		expect(rows[49]?.id).toBe(50);
	});

	test("4. taskRows is lazy: take(5) only pulls a few chunks", async () => {
		const source = makeCsvSource({ rows: 100_000 });
		const rows = await Effect.runPromise(
			taskRows(source.bytes).pipe(Stream.take(5), Stream.runCollect),
		);
		expect(rows.map((r) => r.id)).toStrictEqual([1, 2, 3, 4, 5]);
		expect(source.pulled()).toBeGreaterThan(0);
		expect(source.pulled()).toBeLessThan(20);
	});

	test("4. taskRows fails on the first bad row", async () => {
		const source = makeCsvSource({ rows: 1000, badEvery: 10 });
		const error = await Effect.runPromise(Effect.flip(Stream.runCollect(taskRows(source.bytes))));
		expect(error._tag).toBe("RowError");
		// failed early, did not read the whole file
		expect(source.pulled()).toBeLessThan(40);
	});

	test("4. taskRows surfaces source failures as SourceError", async () => {
		const source = makeCsvSource({ rows: 1000, failAfter: 5 });
		const error = await Effect.runPromise(Effect.flip(Stream.runCollect(taskRows(source.bytes))));
		expect(error._tag).toBe("SourceError");
	});

	test("5. validRows skips bad rows", async () => {
		const rows = await Effect.runPromise(
			Stream.runCollect(validRows(makeCsvSource({ rows: 20, badEvery: 5 }).bytes)),
		);
		expect(rows.map((r) => r.id)).toStrictEqual([
			1, 2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14, 16, 17, 18, 19,
		]);
	});

	test("5. validRows still fails on SourceError", async () => {
		const source = makeCsvSource({ rows: 1000, failAfter: 5 });
		const error = await Effect.runPromise(Effect.flip(Stream.runCollect(validRows(source.bytes))));
		expect(error._tag).toBe("SourceError");
	});

	test("6. computeStats folds the stream", async () => {
		const stats = await Effect.runPromise(
			computeStats(taskRows(makeCsvSource({ rows: 10 }).bytes)),
		);
		// ids 1..10, done when id % 3 === 0 (3,6,9), hours = id % 5 + 1
		expect(stats).toStrictEqual({
			count: 10,
			done: 3,
			totalHours: 2 + 3 + 4 + 5 + 1 + 2 + 3 + 4 + 5 + 1,
		});
	});

	test("6. computeStats keeps the stream's error type", async () => {
		const source = makeCsvSource({ rows: 1000, failAfter: 3 });
		const error = await Effect.runPromise(Effect.flip(computeStats(taskRows(source.bytes))));
		expect(error._tag).toBe("SourceError");
	});

	test("7. insertInBatches groups rows and sums the results", async () => {
		const batches: Array<ReadonlyArray<number>> = [];
		const result = await Effect.runPromise(
			insertInBatches(taskRows(makeCsvSource({ rows: 25 }).bytes), {
				batchSize: 10,
				concurrency: 1,
				insertBatch: (batch: ReadonlyArray<TaskRow>) =>
					Effect.sync(() => {
						batches.push(batch.map((r) => r.id));
						return batch.length;
					}),
			}),
		);
		expect(result).toStrictEqual({ batches: 3, inserted: 25 });
		expect(batches.map((b) => b.length)).toStrictEqual([10, 10, 5]);
		expect(batches[0]?.[0]).toBe(1);
	});

	test("7. insertInBatches respects the concurrency limit (and uses it)", async () => {
		let running = 0;
		let maxRunning = 0;
		const result = await Effect.runPromise(
			insertInBatches(taskRows(makeCsvSource({ rows: 40 }).bytes), {
				batchSize: 4,
				concurrency: 3,
				insertBatch: (batch: ReadonlyArray<TaskRow>) =>
					Effect.gen(function* () {
						running += 1;
						maxRunning = Math.max(maxRunning, running);
						yield* Effect.sleep("2 millis");
						running -= 1;
						return batch.length;
					}),
			}),
		);
		expect(result).toStrictEqual({ batches: 10, inserted: 40 });
		expect(maxRunning).toBe(3);
	});
});

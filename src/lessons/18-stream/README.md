# 18 — Stream

## Overview

An `Effect<A>` produces **one** value. A `Stream<A, E, R>` produces **zero or more**,
**lazily**, possibly asynchronously, with the same typed error `E` and
requirements `R` as an Effect. Streams are _pull-based_: downstream asks for the
next element, so `take(5)` of a billion-row source reads only a handful of rows,
and memory stays flat however long the stream is.

Like an Effect, a Stream is a **description**: nothing happens until you run it
with a `Stream.run*` function (which returns an Effect).

## Plain TS vs Effect

| Tool              | Lazy | Async | Typed errors | Cleanup           | Concurrency control |
| ----------------- | ---- | ----- | ------------ | ----------------- | ------------------- |
| `Array`           | no   | no    | no           | no                | no                  |
| generator         | yes  | no    | no           | manual `finally`  | no                  |
| async iterator    | yes  | yes   | no           | manual            | no                  |
| `Stream<A, E, R>` | yes  | yes   | yes          | built in (scopes) | `mapEffect` option  |

```ts
// Plain TS: fine until you need "10k rows, 4 batches at a time, stop on first failure"
for await (const chunk of source) {
	/* manual buffering, manual promise pool, manual cleanup … */
}
```

## Quick lesson

### Creating

```ts
Stream.make(1, 2, 3);
Stream.fromIterable(iterable); // ⚠️ reads in chunks, see below
Stream.range(1, 10);
Stream.iterate(1, (n) => n + 1); // infinite
Stream.fromEffect(effect); // single element
Stream.fromAsyncIterable(asyncIterable, (cause) => new MyError({ cause }));
Stream.fromReadableStream({ evaluate: () => readable, onError: (cause) => new MyError({ cause }) });
```

> ⚠️ `Stream.fromIterable` pulls the iterable in chunks (`{ chunkSize }` option):
> `take(3)` of a generator can still run it thousands of times. Pass `chunkSize: 1`
> when each pull is expensive.

### Transforming

`map`, `filter`, `take`, `drop`, `takeWhile`, `scan` (running state, emits every
step), `grouped(n)` (arrays of `n`), `flatMap`, and the effectful
`mapEffect(f, { concurrency })`, which keeps output order.

### Text

`Stream.decodeText()` turns `Uint8Array` chunks into strings (multi-byte characters
split across chunks are fine), `Stream.splitLines` re-assembles lines that span
chunk boundaries, `Stream.encodeText` goes the other way.

### Running

| Runner                                              | Result                                |
| --------------------------------------------------- | ------------------------------------- |
| `Stream.runCollect`                                 | `Effect<Array<A>, E, R>`              |
| `Stream.runFold(() => init, (acc, a) => acc)`       | `Effect<Z, E, R>` (`init` is a thunk) |
| `Stream.runForEach(f)`                              | run an effect per element             |
| `Stream.runDrain`, `runCount`, `runHead`, `runLast` | …                                     |

### Errors

The error is part of the type and **ends** the stream. Transform it with
`Stream.mapError`, recover with `Stream.catch` / `Stream.catchTag` (return a
fallback stream), or avoid failing: `mapEffect((x) => Effect.result(parse(x)))`
then `Stream.filterMap((r) => r)` drops the failures (a `Result` is a valid
`Filter` outcome in v4).

## Challenge

Taskly imports tasks from a huge CSV (`id,title,status,hours`). `makeCsvSource`
(given) is a fake file: lazy, chunked into 16-byte pieces that cut rows in half,
and it counts pulls. Open `challenge.ts`:

1. **`evenSquares(n)`** — a lazy pipeline over an _infinite_ stream.
2. **`csvLines`** — bytes → lines (`decodeText`, `splitLines`).
3. **`parseRow`** — split a line, decode with the given Schema, fail with `RowError`.
4. **`taskRows`** — skip the header, parse each line (first bad row fails the stream).
   Tests check laziness (`take(5)` pulls few chunks) and that source failures surface.
5. **`validRows`** — same, but skip bad rows.
6. **`computeStats`** — `runFold` into `{ count, done, totalHours }`.
7. **`insertInBatches`** — `grouped(batchSize)` + `mapEffect(insertBatch, { concurrency })`;
   report `{ batches, inserted }`.

```sh
bun run check 18
```

### Bonus questions

- Why does `Stream.runFold` take `() => initial` instead of a plain value?
- What happens to the source's resources (file handle, socket) when you `take(5)`?
- Why does `Stream.take(5)` after `mapEffect` stop the source early, while `Array.slice(0, 5)` cannot?

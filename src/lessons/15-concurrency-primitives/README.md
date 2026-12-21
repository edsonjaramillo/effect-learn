# 15 — Concurrency primitives

## Overview

Once several fibers run at the same time (lesson 13), they need safe ways to
**share state** and **talk to each other**. Effect ships small building blocks for this:

| Primitive   | Think of it as…                       | Use it for                           |
| ----------- | ------------------------------------- | ------------------------------------ |
| `Ref`       | an atomic mutable variable            | counters, shared state               |
| `Deferred`  | a one-shot, completable promise       | "tell me when X happened", hand-off  |
| `Queue`     | an async channel (optionally bounded) | producer/consumer, worker pools      |
| `Semaphore` | N permits                             | limit access to a section / resource |
| `Latch`     | a gate that is open or closed         | "everybody wait until I open"        |

All operations are effects, and all of them are **fiber-safe and interruption-safe**. Waiting
on one (`Deferred.await`, `Queue.take`, a permit) suspends the fiber without blocking a thread.

## Plain TS vs Effect

```ts
// Plain TS: a "counter" shared by async tasks. This one is fine in JS only because
// there is no await between the read and the write. Add one and it breaks.
let completed = 0;
const done = () => {
	completed = completed + 1;
};

// A worker pool needs a hand-rolled queue, wake-up logic, back-pressure and shutdown.
```

```ts
// Effect: each primitive does one job, and composes with fibers and interruption.
const program = Effect.gen(function* () {
	const completed = yield* Ref.make(0);
	yield* Ref.update(completed, (n) => n + 1); // atomic
});
```

## Quick lesson

### Ref

```ts
const program = Effect.gen(function* () {
	const ref = yield* Ref.make(0);
	yield* Ref.get(ref); // 0
	yield* Ref.set(ref, 10);
	yield* Ref.update(ref, (n) => n + 1); // atomic read-modify-write
	const old = yield* Ref.modify(ref, (n) => [n, n + 1]); // return a value AND update: [result, next]
	yield* Ref.updateAndGet(ref, (n) => n + 1); // returns the new value
	yield* Ref.getAndUpdate(ref, (n) => n + 1); // returns the OLD value (handy for id generators)
});
```

> ⚠️ `get` then `set` is **not** atomic. Two fibers can both read `5` and both write `6`.
> Use `update` / `modify`.

### Deferred

```ts
const program = Effect.gen(function* () {
	const d = yield* Deferred.make<number>(); // Deferred<number, never>
	yield* Effect.forkChild(Deferred.succeed(d, 42)); // complete it (only the first completion counts)
	const n = yield* Deferred.await(d); // suspends until completed, then 42
});
```

Also `Deferred.fail`, `Deferred.done(d, exit)` and `Deferred.isDone`. Many fibers can await the same one.

### Queue

```ts
const program = Effect.gen(function* () {
	const queue = yield* Queue.bounded<Job, Cause.Done>(2); // offer SUSPENDS when full: back-pressure
	yield* Queue.offer(queue, job); // or Queue.offerAll
	const next = yield* Queue.take(queue); // suspends when empty
	yield* Queue.end(queue); // "no more input": pending items can still be taken, then
	//   `take` fails with `Cause.Done` (_tag "Done")
	yield* Queue.shutdown(queue); // hard stop: abort immediately, pending items are discarded
});
```

Other constructors: `Queue.unbounded`, `Queue.sliding(n)` (drops oldest), `Queue.dropping(n)` (drops newest).
The second type parameter is the "completion" type: use `Cause.Done` if you plan to call `Queue.end`.

```ts
// consume until the queue is ended
Queue.take(queue).pipe(
	Effect.flatMap(handle),
	Effect.forever,
	Effect.catchTag("Done", () => Effect.void),
);
```

> ⚠️ In v4 a `Queue` has an explicit completion channel (`Queue.end`, `Queue.fail`). Use
> `Queue.end` for a graceful finish, `Queue.shutdown` only to abort.

### Semaphore and Latch

```ts
const program = Effect.gen(function* () {
	const sem = yield* Semaphore.make(2); // 2 permits
	yield* sem.withPermits(1)(work); // waits for a permit, runs, always releases it
	yield* Semaphore.withPermit(sem, work); // same with a single permit (data-first function)
});
```

`Effect.forEach(xs, f, { concurrency: n })` limits the _fan-out_ of one operation.
A `Semaphore` limits access to a section **shared by independent fibers**.

`Latch.make(false)` creates a closed gate: fibers running `Latch.whenOpen(latch, effect)` wait until someone runs `Latch.open(latch)`.

To wait for several forked fibers at once use `Fiber.joinAll([fiberA, fiberB])`; it returns their results in order and fails with the first failure.

## Challenge

Open `challenge.ts`. A `Tracker` + `tracked` record how many handlers run at the same
time, so the tests can check your limits. Time is driven by `TestClock`.

1. **`makeIdGenerator`**: a `Ref`-based generator; 50 concurrent `next` calls must give 1…50.
2. **`startInBackground`**: fork `work`, return a `Deferred` that is completed with its result.
3. **`worker`**: take jobs from a `Queue` until it is ended; count them in a `Ref`.
4. **`runPool`**: the full pool: bounded queue, `N` workers, a `Ref` counter, and a
   `Deferred` that signals "all done" (a `Fiber.joinAll` would also do; the `Deferred` is here to practise it). Return the number of completed jobs.
5. **`withLimit`**: run effects concurrently but only `permits` at a time, using a `Semaphore`.

```sh
bun run check 15
```

### Bonus questions

- Why is `Ref.update(ref, (n) => n + 1)` safe even though many fibers use it?
- What does back-pressure mean for a bounded `Queue`, and who feels it, the producer or the consumer?
- `Effect.forEach(..., { concurrency: 3 })` vs a `Semaphore(3)`: when does each fit better?

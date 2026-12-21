# 03 — Effect.gen

## Overview

Pipelines with `flatMap` get hard to read once steps depend on earlier values.
`Effect.gen` lets you write the same program as a **generator function**, where
`yield*` plays the role of `await`: it runs an Effect and gives you its success
value. You get plain `const`, `if`, `for`, `while`; no callback nesting.

Under the hood it is still the same lazy Effect. The generator body does not run
until the Effect is run (and re-runs each time).

## Plain TS vs Effect

```ts
// async/await: errors are thrown, the type says Promise<Task>
const createTask = async (raw: string): Promise<Task> => {
	const title = raw.trim();
	if (title === "") throw new Error("Title cannot be empty");
	const id = await nextId();
	return { id, title, done: false };
};
```

```ts
// Effect.gen: the same shape, lazy, and the error is in the type
const createTask = (raw: string): Effect.Effect<Task, string> =>
	Effect.gen(function* () {
		const title = raw.trim();
		if (title === "") {
			return yield* Effect.fail("Title cannot be empty");
		}
		const id = yield* nextId;
		return { id, title, done: false };
	});
```

| async/await          | Effect.gen                     |
| -------------------- | ------------------------------ |
| `async () => {…}`    | `Effect.gen(function* () {…})` |
| `await promise`      | `yield* effect`                |
| `throw new Error(…)` | `return yield* Effect.fail(…)` |
| eager (runs on call) | lazy (runs when executed)      |
| error type unknown   | error type is tracked          |

## Quick lesson

### `yield*` unwraps success

```ts
const program = Effect.gen(function* () {
	const a = yield* Effect.succeed(1); // a: number
	const b = yield* Effect.sync(() => a + 1); // b: number
	return a + b;
}); // Effect<number>
```

### Failing: `return yield* Effect.fail(...)`

`yield* Effect.fail(e)` stops the generator right there: the rest never runs.
Write `return yield*` (not just `yield*`) so TypeScript knows the branch ends and
narrows the code after the `if`.

> ⚠️ Do not `throw` for expected failures. A thrown exception inside `gen` is a
> **defect** (an untracked bug, see lesson 5), not a typed error.

### Control flow is just JavaScript

```ts
Effect.gen(function* () {
	for (const raw of raws) {
		tasks.push(yield* createTask(raw)); // runs one after another
	}
	while (cond) {
		x = yield* step; // loops work too
	}
});
```

> ⚠️ `yield*` only works **directly** in the generator body. Inside a callback like
> `raws.forEach((r) => { yield* … })` it is a syntax error. Use a `for...of` loop.
> (`Effect.forEach` exists too; lesson 13 covers it.)

### Errors accumulate in the type

Every `yield*` contributes its error type; TypeScript infers the **union**:

```ts
Effect.gen(function* () {
	const task = yield* findTask(id); // may fail with NotFound
	const title = yield* validate(raw); // may fail with string
	return { ...task, title };
}); // Effect<…, NotFound | string>
```

### `gen` vs `pipe`

Use `gen` when steps depend on several earlier values or need branching and loops.
Use `pipe` for short linear transformations (`map`, `tap`). Mix freely: a `gen`
body can `yield*` any pipeline and vice versa.

## Challenge

Open `challenge.ts` and replace every `Effect.die("TODO")` placeholder.

1. **`createTask`** — the lesson-02 pipeline, as a generator: trim, early-exit on blank,
   get id, build, log `created #<id>`.
2. **`validateTitle`** — two rules with early exits (blank, longer than 20).
3. **`createMany` / `freshId`** — a `for...of` loop that stops at the first failure, and
   a `while` loop that keeps drawing ids until one is free.
4. **`renameTask`** — two different error types in one generator.
5. **Type-level** — `RenameE` / `RenameA` are derived for you; the tests check the
   inferred union once you remove the explicit return type.

```sh
bun run check 03
```

### Bonus questions

- Why does `yield* Effect.fail("x")` need `return` in front of it to narrow types?
- If you run the same `Effect.gen` effect twice, does the generator body run twice?
- What is different between `await`ing a rejected Promise inside `try/catch` and a failing
  `yield*`? (Hint: lesson 4.)

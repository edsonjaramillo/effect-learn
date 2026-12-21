# 04 — Typed errors

## Overview

In Effect, **expected failures are part of the type**: `Effect<A, E, R>` tells you
exactly which errors can come out of the `E` slot. You model them as small classes
with a `_tag` field, so the compiler can tell them apart and force you to handle
(or consciously propagate) each one.

This lesson covers defining errors, failing with them, and recovering selectively with
`catchTag`, `catchTags`, `catch`, `mapError` and friends. After each step the error
type shrinks (or changes) accordingly.

## Plain TS vs Effect

```ts
// Plain TS: what can this throw? Nobody knows. `catch (e)` gives you `unknown`.
async function createTask(raw: string): Promise<Task> { … }
try {
  await createTask("");
} catch (e) {
  if (e instanceof EmptyTitleError) …
  // forgot another case? the compiler won't tell you.
}
```

```ts
// Effect: the signature IS the documentation.
const createTask: (raw: string) => Effect<Task, EmptyTitle | TitleTooLong>
// Handle EmptyTitle and the type becomes Effect<Task, TitleTooLong>.
```

## Quick lesson

### Defining errors: `Data.TaggedError`

```ts
import { Data, Effect } from "effect";

class EmptyTitle extends Data.TaggedError("EmptyTitle") {}

class TitleTooLong extends Data.TaggedError("TitleTooLong")<{
	readonly max: number;
}> {}

new TitleTooLong({ max: 20 })._tag; // "TitleTooLong"
```

These are real `Error` subclasses (stack trace included) with a literal `_tag`
and the fields you declare. (Later you will meet `Schema.TaggedError`, which adds
encoding/decoding; the lint warnings suggesting it can be ignored for now.)

### Failing: errors are _yieldable_

```ts
Effect.gen(function* () {
	if (title === "") {
		return yield* new EmptyTitle(); // no Effect.fail needed
	}
	return title;
});
```

`Effect.fail(new EmptyTitle())` works too. Errors accumulate as a union in `E`:
`Effect<string, EmptyTitle | TitleTooLong>`.

### Recovering

| Function                                 | What it does                                       | Resulting `E`        |
| ---------------------------------------- | -------------------------------------------------- | -------------------- |
| `Effect.catchTag("Tag", f)`              | handles one error, matched by `_tag`               | union minus that tag |
| `Effect.catchTags({ A: f, B: g })`       | handles several, each with its own handler         | minus handled tags   |
| `Effect.catch(f)`                        | handles **all** expected errors (`catchAll` in v3) | whatever `f` returns |
| `Effect.mapError(f)`                     | transforms the error, still a failure              | `f`'s output         |
| `Effect.orElseSucceed(() => a)`          | any error → success with a fallback                | `never`              |
| `Effect.match({ onFailure, onSuccess })` | folds both channels into a plain value             | `never`              |
| `Effect.isSuccess` / `isFailure`         | `Effect<boolean>`: did it succeed?                 | `never`              |

```ts
const program: Effect<string, EmptyTitle | TitleTooLong> = …

program.pipe(Effect.catchTag("EmptyTitle", () => Effect.succeed("Untitled")));
//    Effect<string, TitleTooLong>

program.pipe(
  Effect.catchTags({
    EmptyTitle: () => Effect.succeed("Untitled"),
    TitleTooLong: (e) => Effect.succeed(`max ${e.max}`),
  }),
); //  Effect<string, never>
```

The handler for `catchTag` / `catchTags` is itself an Effect, so it may also **fail**
with a new error, retry something, or log; it is not limited to a pure value.

> ⚠️ Handlers only fire for **expected** errors in the `E` channel. Bugs and thrown
> exceptions are _defects_ and bypass all of these (lesson 5).

> ⚠️ `catchTag("Typo", …)` is a compile error: the tag must exist in `E`. That is
> the safety net. Do not cast your way around it.

## Challenge

Open `challenge.ts` and replace every `Effect.die("TODO")` / `"TODO"` placeholder.
`EmptyTitle`, `TitleTooLong` and `DuplicateTitle` are given.

1. **`TaskNotFound`** — fix the tag of this tagged error.
2. **`validateTitle` / `findTask`** — fail with yieldable errors (`return yield* new …`).
3. **`validateOrUntitled`** — `catchTag` on `EmptyTitle` only; the other two stay in `E`.
4. **`validateOrMessage`** — `catchTags` for all three; `E` becomes `never`.
5. **`validateForApi`** — `mapError` into an `ApiError` `{ status, message }`.
6. **`validateOrTag` / `validateOrFallback` / `isValidTitle`** — `Effect.catch`,
   `Effect.orElseSucceed`, `Effect.isSuccess`.
7. **`createTask`** — recover from two errors in different ways but leave
   `DuplicateTitle` in the type: `Effect<Task, DuplicateTitle>`.

The tests assert the remaining error type with `expectTypeOf`, so run `bun run typecheck`
as well as the tests.

```sh
bun run check 04
```

### Bonus questions

- What happens to the type if you call `catchTag("EmptyTitle", …)` twice in a row?
- Why is `Effect.catch` less safe than `catchTags` for evolving code? (What happens when
  you add a fourth error to the union?)
- `Effect.mapError` vs `Effect.catch(e => Effect.fail(…))`: any difference in the result?

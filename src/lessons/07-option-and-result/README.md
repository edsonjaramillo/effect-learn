# 07 — Option and Result

## Overview

Not every "problem" deserves an `Effect`. Sometimes a value is simply **missing**,
or a pure function can **succeed or fail** with no I/O at all. Effect ships two
small, pure data types for this:

- `Option<A>` — a value that may be absent: `Option.some(a)` or `Option.none()`.
- `Result<A, E>` — a computation that succeeded or failed: `Result.succeed(a)` or
  `Result.fail(e)`. It is the v4 replacement for v3's `Either` (note the order:
  success type first, like `Effect<A, E>`).

Both are plain immutable values (not lazy, no runtime needed). They convert
cleanly to and from `Effect`.

## Plain TS vs Effect

```ts
// `T | undefined`: easy to forget to check, and can't tell "absent" from "undefined".
const task = tasks.find((t) => t.id === 1); // Task | undefined
task.title; // ❌ compile error — fine, but it doesn't compose: you write `?.` and `??` forever

// Hand-rolled discriminated union for results:
type Parsed = { ok: true; value: Priority } | { ok: false; error: string };
// Works, but every project reinvents the helpers (map, flatMap, match, …).
```

`Option` and `Result` are those same two patterns, **standardised** with a
toolbox (`map`, `flatMap`, `match`, `getOrElse`, `all`, `gen`, …) that is the same
across `Option`, `Result` and `Effect`.

## Quick lesson

### Option

```ts
import { Option } from "effect";

Option.some(1); // Option<number>
Option.none<number>(); // Option<number>
Option.fromNullishOr(map.get("k")); // null/undefined → none, else some
Option.fromUndefinedOr(x); // only `undefined` → none (null stays a valid Some)

const title = findTask(1).pipe(
	Option.map((t) => t.title),
	Option.getOrElse(() => "(unknown)"),
);

Option.match(opt, { onNone: () => "nothing", onSome: (a) => `got ${a}` });
```

Other handy ones: `Option.flatMap`, `Option.filter`, `Option.orElse`,
`Option.isSome/isNone`, `Option.getOrUndefined`, `Option.all`.

### Result

```ts
import { Result } from "effect";

const parse = (s: string): Result.Result<number, string> =>
	Number.isNaN(Number(s)) ? Result.fail(`not a number: ${s}`) : Result.succeed(Number(s));

Result.map(parse("1"), (n) => n + 1); // Success(2)
Result.match(parse("x"), { onFailure: (e) => e, onSuccess: (n) => `${n}` });
Result.getOrElse(parse("x"), () => 0);
Result.isSuccess(r) / Result.isFailure(r); // then r.success / r.failure
```

### Generators without Effect

Both modules have their own `gen`, for chaining without nesting `flatMap`:

```ts
const name = Option.gen(function* () {
	const task = yield* findTask(1); // short-circuits to None if missing
	const user = yield* findUser(task.ownerId);
	return user.name;
});
```

### Moving between Option, Result and Effect

| From → To           | How                                                             |
| ------------------- | --------------------------------------------------------------- |
| `Option` → `Effect` | `Effect.fromOption(opt)` — fails with `NoSuchElementError`      |
| `Option` → `Effect` | `Effect.fromOption(opt, () => myError)` — your own error        |
| nullable → `Effect` | `Effect.fromNullishOr(value)` — fails with `NoSuchElementError` |
| `Result` → `Effect` | `Effect.fromResult(result)` — failure becomes the `E` channel   |
| `Option` → `Result` | `Result.fromOption(opt, () => error)`                           |
| `Effect` → `Result` | `Effect.result(effect)` — `Effect<Result<A, E>>`, never fails   |
| `Effect` → `Option` | `Effect.option(effect)` — drops the error                       |

> ⚠️ **v4 surprise:** you **cannot** `yield*` an `Option` or `Result` inside
> `Effect.gen`. (In v3 you could.) They are only iterable by `Option.gen` /
> `Result.gen`. Convert first: `yield* Effect.fromOption(opt)` /
> `yield* Effect.fromResult(result)`.

> ⚠️ `Option` vs `Result` vs `Effect.fail`: use `Option` when "absent" is
> normal and carries no information, `Result` for **pure** computations that
> fail with a reason, and `Effect` once I/O, services or async enter the picture.

## Challenge

Open `challenge.ts` and replace each `TODO`.

1. **`findTask` / `findUser`** — safe lookups returning `Option`.
2. **`titleOrUnknown`** — `Option.map` + `Option.getOrElse`.
3. **`ownerName`** — `Option.gen`: task → `ownerId` (may be `undefined`) → user.
4. **`parsePriority`** — `string → Result<Priority, string>`. Case- and
   whitespace-insensitive; error message `Unknown priority: "<input>"`.
5. **`priorityMessage`** — fold the `Result` with `Result.match`.
6. **`getTask`** — `Option` → `Effect` failing with `NoSuchElementError`.
7. **`reprioritize`** — `Effect.gen` that combines `getTask` and
   `parsePriority`, returning the updated task.
8. **`reprioritizeResult`** — turn the Effect's failure into a value.
9. **Type-level** — derive `ReprioritizeA` / `ReprioritizeE`.

```sh
bun run check 07
```

### Bonus questions

- Why is `Option.fromUndefinedOr(task.ownerId)` better than `fromNullishOr` if
  `null` were a meaningful value?
- When would you pick `Effect.option(eff)` over `Effect.result(eff)`?
- Why is a `Result` a better return type than throwing for `parsePriority`?

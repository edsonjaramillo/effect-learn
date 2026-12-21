# 05 — Errors vs defects

## Overview

Effect distinguishes two kinds of failure:

- **Expected errors** (the `E` in `Effect<A, E, R>`): things callers can reasonably
  handle: validation failed, task not found, network timeout. They are typed.
- **Defects**: bugs and "this should never happen": a null dereference, an impossible
  `switch` branch, a bad bundled config. They are **untyped**, not in `E`, and skip
  `catchTag` / `catch`. You normally let them crash up to a logging boundary.

Everything that happened is recorded in a **Cause**, and a finished run is an **Exit**:
`Success<A>` or `Failure<Cause<E>>`.

## Plain TS vs Effect

```ts
// Plain TS: a thrown Error could be a user mistake or a bug: same `catch`.
try {
	const config = JSON.parse(text); // SyntaxError: expected? bug? who knows
} catch (e) {}
```

```ts
// Effect: you decide, and the type shows it.
const parse = (text: string) =>
	Effect.try({ try: () => JSON.parse(text), catch: (cause) => new InvalidJson({ cause }) });
//    Effect<any, InvalidJson>  ← expected

parse(text).pipe(Effect.orDie);
//    Effect<any, never>        ← "this can't fail unless there is a bug"
```

## Quick lesson

### Wrapping code that throws

| Function                            | Wraps                    | Without `catch`: `E` is  |
| ----------------------------------- | ------------------------ | ------------------------ |
| `Effect.try(() => …)`               | sync code that may throw | `Cause.UnknownError`     |
| `Effect.try({ try, catch })`        | same, with mapping       | whatever `catch` returns |
| `Effect.tryPromise(() => promise)`  | Promise that may reject  | `Cause.UnknownError`     |
| `Effect.tryPromise({ try, catch })` | same, with mapping       | whatever `catch` returns |

Always prefer the `{ try, catch }` form so the error becomes a **tagged error** of
yours. Keep the original as a `cause` field.

> ⚠️ In lesson 1 you used `Effect.promise`: it assumes the promise never rejects.
> If it does, that rejection is a **defect**. Use `tryPromise` when it can reject.

### Creating and converting defects

```ts
Effect.die(new Error("impossible")); // Effect<never>: a defect, E stays never
effect.pipe(Effect.orDie); // turn every expected error into a defect
```

Defects are also what you get when a callback throws inside `map`, `flatMap`, `gen`…

### Exit and Cause

```ts
const exit = await Effect.runPromiseExit(effect); // never rejects
Effect.runSyncExit(effect); // sync version

Exit.isSuccess(exit); // type guard; exit.value
Exit.isFailure(exit); // type guard; exit.cause

Exit.match(exit, {
  onSuccess: (a) => …,
  onFailure: (cause) => …,
});
```

In v4 a `Cause<E>` is simply `{ reasons: ReadonlyArray<Reason<E>> }` where a reason is
`Fail` (`.error`), `Die` (`.defect`) or `Interrupt`:

```ts
for (const reason of cause.reasons) {
	if (Cause.isFailReason(reason)) reason.error; // E
	if (Cause.isDieReason(reason)) reason.defect; // unknown
}
Cause.hasFails(cause);
Cause.hasDies(cause); // quick checks
Cause.squash(cause); // the single most relevant error/defect
Cause.pretty(cause); // human-readable string with stack traces
```

### Recovering from defects (rarely!)

```ts
effect.pipe(Effect.catchDefect((defect) => …)); // defects only
effect.pipe(Effect.catchCause((cause) => …)); // everything: errors, defects, interrupts
```

Use these at boundaries (a request handler, a plugin loader), not as everyday error handling.

> ⚠️ **Rule of thumb:** if the caller can do something about it → typed error. If the only
> fix is changing the code → defect.

## Challenge

Open `challenge.ts` and replace every placeholder. `InvalidJson` and `FetchFailed` are given.

1. **`parseJson`** — `Effect.try` with `catch` mapping to `InvalidJson`.
2. **`fetchTask`** — `Effect.tryPromise` mapping to `FetchFailed`. Must be lazy.
3. **`advance` / `loadBundledConfig`** — a bug becomes `Effect.die`, and `Effect.orDie`
   removes an error from `E`.
4. **`describeExit` / `runAndDescribe`** — inspect an `Exit` with `Exit.match` and
   `cause.reasons`; use `runPromiseExit`.
5. **`defectToMinusOne` / `recoverAnything`** — `catchDefect` vs `catchCause`.

```sh
bun run check 05
```

### Bonus questions

- Why does `Effect.catch` not catch `Effect.die("x")`? Which function would?
- What is the difference between `Effect.runPromise` rejecting and `Effect.runPromiseExit`?
- Can a single `Cause` hold both a `Fail` and a `Die` reason? When might that happen?

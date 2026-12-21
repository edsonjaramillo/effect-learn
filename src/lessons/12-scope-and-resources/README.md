# 12 — Scope & resources

## Overview

Resources (DB connections, file handles, sockets, timers) must be released
exactly once — when the work succeeds, when it fails, **and when it is
cancelled**. In Effect, a `Scope` is a bag of finalizers. You add finalizers to
it while you work, and when the scope closes, they all run, in **reverse** order.

The key constructor is `Effect.acquireRelease`. It returns an effect that needs a
`Scope` in its `R` type. The compiler will not let you forget to say where the
cleanup happens.

## Plain TS vs Effect

```ts
// Plain TS: every exit path needs its own cleanup, and cancellation is invisible.
const conn = await openConnection();
try {
	return await conn.query("SELECT 1");
} finally {
	await conn.close(); // fine for one resource; nesting 3 of them gets ugly
}
```

```ts
// Effect: acquire + release are declared together; `Scope` shows up in the type.
const connect = Effect.acquireRelease(openConnection, (conn) => conn.close());
//    ^ Effect<Connection, never, Scope>

const rows = Effect.scoped(connect.pipe(Effect.flatMap((c) => c.query("SELECT 1"))));
//    ^ Scope removed: the scope closes when this effect ends
```

`finally` does not know about interruption (a cancelled fiber). Scope finalizers
run for **every** `Exit`: success, failure, defect, interruption.

## Quick lesson

### The toolbox

| API                                        | What it does                                                            |
| ------------------------------------------ | ----------------------------------------------------------------------- |
| `Effect.acquireRelease(acquire, release)`  | Acquire a resource, register `release(resource, exit)` in the scope     |
| `Effect.scoped(effect)`                    | Create a scope, run `effect` in it, close it afterwards (`Scope` ∉ `R`) |
| `Effect.addFinalizer((exit) => effect)`    | Register a cleanup in the current scope, without acquiring anything     |
| `Effect.acquireUseRelease(acq, use, rel)`  | Bracket: acquire, use, release in one expression (no `Scope` in `R`)    |
| `Effect.ensuring(effect, cleanup)`         | Run `cleanup` after `effect`, whatever happened                         |
| `Effect.onExit(effect, (exit) => cleanup)` | Like `ensuring`, but gets the `Exit` (success / failure / interrupt)    |
| `Effect.onError(effect, (cause) => …)`     | Only runs when the effect did **not** succeed                           |

The release function of `Effect.acquireRelease` and `Effect.addFinalizer` finalizers must be
infallible (`Effect<unknown, never, R>`): cleanup is not allowed to fail with a typed error.
(`onExit` and the release of `acquireUseRelease` may fail: their error type is added to the result.)

### Finalizer order is reverse

```ts
const both = Effect.gen(function* () {
	const a = yield* connect("a"); // opened first …
	const b = yield* connect("b");
	return [a, b];
});
Effect.runPromise(Effect.scoped(both));
// open a, open b, close b, close a   ← last in, first out
```

Like nested `try/finally`: a resource that depends on an earlier one is closed first.

### Closing the scope

`Effect.scoped` closes the scope when its effect finishes, **however** it finishes.
If you need to close it yourself, use `Scope.make()` / `Scope.close(scope, exit)`,
but you rarely do. Layers and `Effect.scoped` do it for you.

> ⚠️ Forgetting `Effect.scoped` is not a runtime bug. `Effect.runPromise` will
> not type-check while `Scope` is still in `R`. Follow the compiler.

### Scopes and Layers (v4)

A layer's constructor effect runs **in the layer's own scope**. So inside
`Layer.effect` you can use `Effect.acquireRelease` or `Effect.addFinalizer`
directly. `Layer.effect` removes `Scope` from the requirements for you
(there is no `Layer.scoped` in v4).

```ts
const DbLive = Layer.effect(
	Db,
	Effect.gen(function* () {
		const conn = yield* Effect.acquireRelease(open, (c) => c.close());
		return Db.of({ query: (sql) => conn.query(sql) });
	}),
);
// the connection closes when the program that `provide`s DbLive finishes
```

> ⚠️ Don't fetch the scope by hand (`yield* Effect.scope`) inside a `Layer.effect`
> and close it yourself. Add finalizers with `acquireRelease` / `addFinalizer` instead.

### Interruption

A fiber that is interrupted (lesson 13) unwinds, running its finalizers.
`Fiber.interrupt(fiber)` waits until those finalizers have finished.
Acquisition is **uninterruptible**, so a half-acquired resource is never leaked.

## Challenge

Open `challenge.ts`. A fake `Connection` and a `Log` (an array of strings that
records opens/closes) are given. Replace every `Effect.die("TODO")`:

1. **`connect`** — `acquireRelease`: log `open:<name>` on acquire, `close:<name>` on release.
2. **`withConnection`** — connect to `"main"`, run `use`, always close.
   Tests check success, failure **and interruption**.
3. **`openBoth`** — open `primary` then `replica` in the caller's scope; tests check the reverse close order.
4. **`audited`** — `Effect.onExit`: log `<label>:ok` / `<label>:not-ok`, pass the result through.
5. **`withFlush`** — `Effect.ensuring`: always log `flushed`.
6. **`makeTaskDbLayer`** — a `Layer.effect` that logs `db:open` when built and `db:close` when
   its scope closes, using `Effect.addFinalizer`.

```sh
bun run check 12
```

### Bonus questions

- Why does `Effect.acquireRelease` make the acquire step uninterruptible?
- What is the difference between `Effect.ensuring` and `Effect.addFinalizer`?
  When would you use `Effect.acquireUseRelease` instead of `acquireRelease` + `scoped`?
- In task 3, what would change if you wrapped each `connect` in its own `Effect.scoped`?

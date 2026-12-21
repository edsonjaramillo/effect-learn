# 01 — What is an Effect?

## Overview

An `Effect` is a **lazy, immutable description of a program**. Creating one does
nothing. Only when you hand it to a _runtime_ (`Effect.runPromise`,
`Effect.runSync`, …) does it execute — and you can run the same description as
many times as you want.

Its type carries three things:

```ts
Effect<A, E = never, R = never>
//     │  │          └─ Requirements: services it needs to run (lesson 9)
//     │  └─ Error:    how it can fail, *in the type*
//     └─ Success:     what it produces
```

Think of it as `() => Promise<A>` that also tracks its errors and dependencies
in the type system.

## Plain TS vs Effect

```ts
// Plain TS — a Promise is EAGER. The request is already in flight.
const p = fetch("/tasks"); // runs now
// Errors? `Promise<Response>` says nothing. Anything can be thrown.

// The closest plain-TS equivalent of an Effect is a thunk:
const getTasks = () => fetch("/tasks"); // nothing happens until called
```

```ts
// Effect — LAZY. Nothing happens until it is run.
import { Effect } from "effect";

const getTasks = Effect.promise(() => fetch("/tasks")); // just a description
await Effect.runPromise(getTasks); // now it runs
await Effect.runPromise(getTasks); // runs again — fresh request
```

## Quick lesson

### Constructors

| Constructor                     | Use when                                                                  | Type               |
| ------------------------------- | ------------------------------------------------------------------------- | ------------------ |
| `Effect.succeed(value)`         | You **already have** the value                                            | `Effect<A>`        |
| `Effect.sync(() => value)`      | Computing it has a **side effect** (Date, Math.random, mutation, console) | `Effect<A>`        |
| `Effect.fail(error)`            | An expected failure                                                       | `Effect<never, E>` |
| `Effect.promise(() => promise)` | Async work that **never rejects** (rejection = bug)                       | `Effect<A>`        |

> ⚠️ The classic trap: `Effect.succeed(Date.now())` evaluates `Date.now()`
> **once, when the line runs** — the argument is computed eagerly by JavaScript
> before `succeed` even sees it. `Effect.sync(() => Date.now())` evaluates it
> **every time the effect runs**.

### Runners (the "edge of the world")

```ts
Effect.runSync(effect); // A   — throws if the effect is async or fails
Effect.runPromise(effect); // Promise<A> — rejects if the effect fails
```

You call runners **once**, at the edge of your program (main, a test, a route
handler). Everything inside stays an Effect.

### Inspecting types

```ts
type A = Effect.Success<typeof program>;
type E = Effect.Error<typeof program>;
type R = Effect.Services<typeof program>;
```

## Challenge

Open `challenge.ts` and replace every `Effect.die("TODO")` placeholder.

1. **`welcome`** — an effect that succeeds with `"Welcome to Taskly"`.
2. **`makeIdGenerator`** — return a `next` effect that increments a counter and
   returns the new id. It must be **lazy**: building it must not touch the
   counter; running it N times gives `1, 2, …, N`.
3. **`validateTitle`** — trim the title; fail with
   `"Title cannot be empty"` if empty, otherwise succeed with the trimmed title.
   (Plain string errors are fine for now — tagged errors come in lesson 4.)
4. **`loadTasks`** — wrap `fakeApi.fetchTasks()` (returns a Promise). The API
   must **not** be called until the effect runs.
5. **Type-level** — fill in `WelcomeA`, `ValidateE`, `LoadTasksR` using the
   `Effect.Success / Error / Services` helpers (no hand-written types!).
6. **`main`** — a plain `async` function that runs `loadTasks` with a runner and
   returns the number of tasks.

```sh
bun test src/lessons/01-what-is-an-effect
bun run typecheck && bun run lint
```

> The unsolved skeleton has typecheck/lint errors on purpose (the type-level
> tests and `"TODO"` placeholders). They disappear when you solve it. Note that
> `expectTypeOf` is checked by `typecheck`, not by `bun test`.

### Bonus questions (answer in your head, or ask me)

- Why does `Effect.runSync(loadTasks)` throw?
- What is the type of `Effect.fail("x")`, and why is its success type `never`?

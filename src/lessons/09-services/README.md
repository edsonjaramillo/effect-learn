# 09 — Services

## Overview

Remember the third type parameter: `Effect<A, E, R>`. **`R` is the set of services an
effect needs in order to run.** A service is any dependency your code talks to — a
repository, a clock, an id generator, an HTTP client — described by an interface
and looked up by a **key** instead of being imported or passed as an argument.

Effects that need services can't be run until you _provide_ them. Providing a
service removes it from `R`. When `R` is `never`, the effect is runnable. The
compiler therefore tells you precisely what is still missing.

## Plain TS vs Effect

```ts
// Plain TS: import a singleton (hard to swap) …
import { db } from "./db";
const createTask = (title: string) => db.insert({ title });

// … or thread dependencies through every function by hand:
const createTask = (deps: { db: Db; clock: Clock; ids: Ids }, title: string) => …
// Every caller in the middle must forward `deps`, even if it doesn't use them.
```

```ts
// Effect: the dependency is tracked in the type and supplied once, at the edge.
const createTask = (title: string): Effect<Task, never, TaskRepo | TaskClock | IdGenerator> => …
```

No parameter drilling, nothing global, and tests just provide different
implementations.

## Quick lesson

### Defining a service (class syntax)

```ts
import { Context, Effect } from "effect";

interface TaskClockShape {
	readonly now: Effect.Effect<number>;
}

class TaskClock extends Context.Service<TaskClock, TaskClockShape>()("taskly/TaskClock") {}
//                                      ▲ identity  ▲ shape                ▲ unique string key
```

`TaskClock` is both a **key** and a **type** (`TaskClock` appears in `R`). Keep the
string key unique: it is the runtime identity.

### Using a service

A service key is itself an effect that "succeeds with the implementation":

```ts
const program = Effect.gen(function* () {
	const clock = yield* TaskClock; // R now includes TaskClock
	return yield* clock.now;
});
// Effect<number, never, TaskClock>

// One-liner alternative:
const now = TaskClock.use((clock) => clock.now);
```

### Providing a service

```ts
const runnable = Effect.provideService(program, TaskClock, { now: Effect.succeed(0) });
//    Effect<number, never, never> ← TaskClock is gone from R

Effect.runSync(runnable); // 0
```

To provide several services at once, build a `Context` and provide that:

```ts
const services = Context.make(TaskClock, { now: Effect.succeed(0) }).pipe(
	Context.add(TaskRepo, repoImpl),
);
Effect.provide(program, services); // removes both TaskClock and TaskRepo from R
```

`Effect.provideService` can be used data-first or inside `.pipe(...)`. It is
fine for tests and small programs. For services that are built from other
services (or need setup/cleanup) you'll use **Layers** (lesson 10).

| You write                    | `R` becomes                                |
| ---------------------------- | ------------------------------------------ |
| `yield* Foo`                 | `… \| Foo`                                 |
| `Effect.provideService(Foo)` | `Exclude<R, Foo>` (Foo removed)            |
| nothing                      | unchanged — can't be run until `R = never` |

> ⚠️ `Effect.runPromise` only accepts effects whose `R` is `never`. If you see a
> type error mentioning a service when running, you forgot to provide it.

> ⚠️ Don't put business logic in the service **shape**'s constructor-time state.
> The shape should be plain data/functions that return Effects, so each
> implementation (live, in-memory, test) is swappable.

### Services with a default: `Context.Reference`

Some "services" are really configuration with a sensible default. A `Reference`
never shows up in `R` because it always has a value:

```ts
const MaxTasks = Context.Reference<number>("taskly/MaxTasks", { defaultValue: () => 100 });

const check = Effect.gen(function* () {
	const max = yield* MaxTasks; // Effect<number, never, never>
	return max;
});

Effect.runSync(check); // 100
Effect.runSync(Effect.provideService(check, MaxTasks, 5)); // 5, overridden
```

## Challenge

Open `challenge.ts`. The `IdGenerator` and `TaskRepo` services and all shapes are
given; you write the rest.

1. **`TaskClock`** — define the service (key `"taskly/TaskClock"`).
2. **`createTask` / `completeTask`** — business logic that `yield*`s the services.
   `createTask` needs three services, `completeTask` only `TaskRepo`.
3. **`makeInMemoryRepo`** — a plain-object implementation of `TaskRepoShape`
   backed by a `Map`.
4. **`withFixedClock` / `withTestServices`** — provide implementations with
   `Effect.provideService`, and watch `R` shrink.
5. **`MaxTasks` / `canAddTask`** — a `Context.Reference` with default `100`.
6. **Type-level** — derive `CreateTaskR` and `CompleteTaskR` with `Effect.Services`.

```sh
bun run check 09
```

### Bonus questions

- Why does `Effect.provideService(self, TaskClock, …)` return `Exclude<R, TaskClock>` and not `never`?
- If two unrelated services accidentally share the same string key, what happens?
- When is a `Context.Reference` a better choice than a `Context.Service`?

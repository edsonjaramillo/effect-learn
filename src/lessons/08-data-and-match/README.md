# 08 — Data and Match

## Overview

JavaScript compares objects **by reference**: `{ a: 1 } === { a: 1 }` is `false`.
Effect's `Equal` module compares **by structure**, and `Data` gives you
immutable value types (classes and tagged unions) built on top of it. Then
`Match` lets you take those unions apart with exhaustive, type-checked pattern
matching — the compiler tells you when you forgot a case.

Together they are the idiomatic way to model Taskly's domain: a `TaskStatus`
state machine whose transitions can't silently miss a variant.

## Plain TS vs Effect

```ts
// Plain TS
const a = { id: 1, title: "A" };
const b = { id: 1, title: "A" };
a === b; // false — you end up writing equality by hand, or reaching for lodash.isEqual

type Status = { _tag: "Todo" } | { _tag: "Done"; at: number };
const label = (s: Status) => {
	switch (s._tag) {
		case "Todo":
			return "todo";
		case "Done":
			return "done";
		// forgetting a case is only caught if you add the `never` trick manually
	}
};
```

With Effect: `Equal.equals(a, b)` is `true`, `Data.taggedEnum` generates constructors
and guards for the union, and `Match.exhaustive` makes forgetting a case a
compile error.

## Quick lesson

### Structural equality

```ts
import { Data, Equal, Hash } from "effect";

class Task extends Data.Class<{ readonly id: number; readonly title: string }> {}

Equal.equals(new Task({ id: 1, title: "A" }), new Task({ id: 1, title: "A" })); // true
Hash.hash(new Task({ id: 1, title: "A" })); // same hash for equal values
```

> ⚠️ **v4 surprise:** in v3 you needed `Data.struct` / `Data.array` to opt plain
> objects into structural equality. In v4 those are gone: `Equal.equals` compares
> **plain objects, arrays, Maps, Sets and Dates structurally out of the box**.
> `Equal.equals({ a: 1 }, { a: 1 })` is `true`. (Don't mutate objects after
> comparing them — results are cached.) `Data.Class` instances are equal too, and
> are class instances with `.pipe`.

Because equality + hashing are structural, collections that rely on them work
by value: `Arr.dedupe`, `HashSet`, `HashMap`, `Arr.contains`…

```ts
import { Array as Arr } from "effect";
Arr.dedupe([task1, task1Copy, task2]); // [task1, task2]
```

### Tagged unions with `Data.TaggedEnum`

```ts
import { Data } from "effect";

type Status = Data.TaggedEnum<{
	Todo: {};
	InProgress: {};
	Done: { readonly completedAt: number };
}>;
const Status = Data.taggedEnum<Status>(); // value and type share a name

const s = Status.Done({ completedAt: 10 }); // { _tag: "Done", completedAt: 10 }
Status.Todo(); //  no-arg constructor when the payload is empty
Status.$is("Done")(s); // type guard (only checks `_tag`)
Status.$match(s, { Todo: () => "…", Done: (d) => `${d.completedAt}` }); // exhaustive
```

Variants are plain objects with a `_tag`, so they're compared structurally too.

### Match

```ts
import { Match } from "effect";

// A reusable function: Match.type<T>()
const label = Match.type<Status>().pipe(
	Match.tag("Todo", () => "To do"),
	Match.tag("Done", ({ completedAt }) => `Done at ${completedAt}`),
	Match.exhaustive, // ❌ compile error if a variant is missing
);

// Several tags in one case, and a fallback:
Match.type<Status>().pipe(
	Match.tag("Todo", "InProgress", () => true),
	Match.orElse(() => false),
);

// Match a concrete value, with patterns on fields:
Match.value({ status, event }).pipe(
	Match.when({ status: { _tag: "Todo" }, event: { _tag: "Start" } }, () => "go"),
	Match.orElse(() => "invalid"),
);
```

| Combinator                  | Purpose                                                  |
| --------------------------- | -------------------------------------------------------- |
| `Match.type<T>()`           | build a matcher function for inputs of type `T`          |
| `Match.value(v)`            | match one concrete value (returns the result directly)   |
| `Match.tag(t1, …, handler)` | match `_tag`s                                            |
| `Match.tags({ … })`         | one handler per tag, as an object                        |
| `Match.when(pattern, fn)`   | match an object pattern or predicate (`Match.string`, …) |
| `Match.exhaustive`          | finish; compile error if cases remain                    |
| `Match.orElse(fn)`          | finish with a fallback                                   |

> ⚠️ Finish every matcher with `Match.exhaustive` or `Match.orElse` — otherwise
> you have a matcher, not a result. `Match.value(...)` runs immediately when finished;
> `Match.type<T>()` returns a function.

## Challenge

`challenge.ts` gives you `Task` (a `Data.Class`), `TaskStatus` and `TaskEvent`
(tagged enums). Replace each `TODO`.

1. **`isSameTask`** — structural equality with `Equal.equals`.
2. **`dedupeTasks`** — remove structural duplicates (keep first occurrences).
3. **`statusLabel`** — exhaustive `Match.type`.
4. **`isOpen`** — `Match.tag` with several tags, plus `Match.orElse`.
5. **`completionTimes`** — use the `$is("Done")` guard.
6. **`transition` / `runEvents`** — the state machine. Valid moves: `Todo —Start→ InProgress`,
   `InProgress —Complete→ Done`, `Done —Archive→ Archived`, `Done —Reopen→ InProgress`.
   Everything else is `Result.fail("Invalid transition: <status> -> <event>")`.
7. **Type-level** — derive `StatusTag` and `DoneStatus` from `TaskStatus`.

```sh
bun run check 08
```

### Bonus questions

- Why does `Data.taggedEnum`'s `$is("Done")` still need trusted input (what does it check)?
- What happens to `statusLabel` if you add `Blocked: {}` to `TaskStatus`?
- Why prefer returning a `Result` from `transition` rather than throwing on invalid moves?

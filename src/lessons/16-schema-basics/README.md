# 16 — Schema basics

## Overview

TypeScript types vanish at runtime. The moment data crosses a boundary (an HTTP
body, a file, `localStorage`, `JSON.parse`) your types are just _hopes_. A
`Schema` is a single value that describes a shape **once** and gives you:

- a **runtime validator/decoder** for `unknown` input,
- the **TypeScript types** (`Schema.Type`, `Schema.Encoded`),
- an **encoder** to go back to the wire format (next lesson).

Failures are typed too: decoding returns an `Effect` whose error is a
`SchemaError` carrying a structured issue tree.

## Plain TS vs Effect

```ts
// Plain TS — the interface and the guard drift apart, and you only get a boolean.
interface Task {
	id: number;
	title: string;
	done: boolean;
}
const isTask = (u: any): u is Task =>
	typeof u?.id === "number" && typeof u.title === "string" && typeof u.done === "boolean";
// forgot Number.isInteger? forgot title.length > 0? nothing tells you.
```

```ts
// Like zod, one definition drives both validation and types — but the result
// plugs straight into Effect (typed errors, retries, services).
import { Schema } from "effect";

const Task = Schema.Struct({
	id: Schema.Int,
	title: Schema.NonEmptyString,
	done: Schema.Boolean,
});
type Task = typeof Task.Type; // derived, never written by hand
```

## Quick lesson

### Building blocks

| Schema                            | Type                                         |
| --------------------------------- | -------------------------------------------- |
| `Schema.String`, `Schema.Boolean` | `string`, `boolean`                          |
| `Schema.Finite`                   | `number` (rejects NaN/±Infinity)             |
| `Schema.Int`                      | `number` that is an integer                  |
| `Schema.NonEmptyString`           | `string` with length ≥ 1                     |
| `Schema.Literals(["a", "b"])`     | `"a" \| "b"` (`Schema.Literal("a")` for one) |
| `Schema.Array(S)`                 | `ReadonlyArray<S>`                           |
| `Schema.Struct({ … })`            | readonly object                              |
| `Schema.optionalKey(S)`           | key may be **absent**                        |
| `Schema.optional(S)`              | key may be absent **or** `undefined`         |

> ⚠️ Prefer `Schema.Finite` over `Schema.Number`: `Number` accepts `NaN` and
> `Infinity`. The `schemaNumber` lint rule enforces this (it also nudges
> `NumberFromString` → `FiniteFromString`).

Refine with checks: `Schema.String.check(Schema.isMinLength(3))`.

### Types come from the schema

```ts
type TaskType = typeof Task.Type; // what you get after decoding
type TaskWire = typeof Task.Encoded; // what the wire looks like (same here)
```

### Decoding

```ts
Schema.decodeUnknownEffect(Task)(input); // Effect<Task, SchemaError>
Schema.decodeUnknownSync(Task)(input); // throws on failure (tests, scripts)
Schema.decodeUnknownResult(Task)(input); // Result<Task, SchemaError>
Schema.is(Task)(input); // type guard: boolean
```

The `Unknown` variants accept `unknown`. If your input is already typed as the
`Encoded` type, use `decodeEffect` / `decodeSync` instead (lint:
`preferTypedSchemaDecoder`). Inside Effect code prefer the `Effect` variant over
`Sync` (lint: `schemaSyncInEffect`).

### Reading errors

By default decoding stops at the **first** problem. Pass `{ errors: "all" }` to
collect every issue. `SchemaError.message` is readable already; for structured
output run a formatter over `error.issue`:

```ts
import { Result, Schema, SchemaIssue } from "effect";

const result = Schema.decodeUnknownResult(Task)(input, { errors: "all" });
if (Result.isFailure(result)) {
	SchemaIssue.makeFormatterStandardSchemaV1()(result.failure.issue).issues;
	// [{ path: ["id"], message: "Expected an integer" }, …]
}
```

### Classes

```ts
class Project extends Schema.Class<Project, { readonly brand: unique symbol }>("Project")({
	title: Schema.NonEmptyString,
	slug: Schema.String,
}) {
	get path() {
		return `/projects/${this.slug}`;
	}
}
Project.make({ title: "Website", slug: "website" }); // validated; `new Project(…)` works too
```

> ⚠️ Always pass the `{ readonly brand: unique symbol }` second type argument
> (`schemaClassMissingBrand`): otherwise any structurally identical object is
> accepted as a `Project`. And never write an object literal typed as the class
> (`schemaClassObjectLiteral`): it lacks the class prototype. Use `Project.make(…)`.

## Challenge

Taskly's frontend receives Task payloads from an API you don't control. Open
`challenge.ts`:

1. **`Task`** — a `Schema.Struct`: `id` (Int), `title` (non-empty), `done`,
   `priority` (the given `Priority`), `estimateHours` (optional key, Finite),
   `tags` (array of strings).
2. **Derived types** — set `TaskType` / `TaskEncoded` from the schema.
3. **`parseTask`** — decode `unknown` into an Effect failing with `SchemaError`.
4. **`describeProblems`** — return _every_ problem as `"path: message"`
   (`"(root)"` for an empty path), e.g. `"tags.1: Expected string"`.
5. **`TaskPage`** — `{ items: Task[], nextCursor?: string }` where `nextCursor`
   may be absent or `undefined`.
6. **`Assignee`** — a branded `Schema.Class` with a `label` getter.

```sh
bun run check 16
```

### Bonus questions

- What is the difference between `optionalKey` and `optional`?
- Why is `decodeUnknownEffect` nicer than `try { decodeUnknownSync } catch` at an HTTP edge?
- What does `Schema.Struct` do with _extra_ keys in the input? (Try it.)

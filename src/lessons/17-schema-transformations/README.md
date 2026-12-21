# 17 — Schema transformations

## Overview

A schema has two sides: **`Encoded`** (the wire / storage format) and **`Type`**
(what your program works with). Decoding goes `Encoded → Type`, encoding goes
back `Type → Encoded`. When the sides differ, the schema is a _transformation_:
ISO strings ⇄ `Date`, `"42"` ⇄ `42`, `"a,b"` ⇄ `["a","b"]`.

Because every schema can encode as well, `encode(decode(x))` gives back the wire
value, and you never hand-write a `toDto` / `fromDto` pair again.

## Plain TS vs Effect

```ts
// Plain TS: two mapping functions per type, kept in sync by hope.
const fromDto = (d: TaskDto): Task => ({
	...d,
	id: Number(d.id),
	createdAt: new Date(d.createdAt),
});
const toDto = (t: Task): TaskDto => ({
	...t,
	id: String(t.id),
	createdAt: t.createdAt.toISOString(),
});
// fromDto with id "abc" silently gives NaN; new Date("junk") gives Invalid Date.
```

```ts
// Effect: one schema, validated in both directions.
const Task = Schema.Struct({ id: Schema.FiniteFromString, createdAt: Schema.DateFromString });
Schema.decodeSync(Task)({ id: "1", createdAt: "2024-05-01T10:00:00.000Z" });
Schema.encodeSync(Task)(task);
```

## Quick lesson

### Built-ins

`Schema.FiniteFromString` (`"42"` ⇄ `42`), `Schema.DateFromString` (ISO ⇄ `Date`),
`Schema.DateTimeUtcFromString`, `Schema.Trim`, `Schema.OptionFromNullOr(S)`, … Skim
`Schema.ts` before writing your own. (`NumberFromString` exists too, but
`FiniteFromString` is what the `schemaNumber` lint wants.)

### Checks and brands

A _check_ narrows values without changing the representation; a _brand_ makes the
type nominal (compile-time only, zero runtime cost):

```ts
const TaskId = Schema.Int.pipe(Schema.check(Schema.isGreaterThan(0)), Schema.brand("TaskId"));
type TaskId = typeof TaskId.Type; // number & Brand<"TaskId">
```

Common checks: `isMinLength`, `isMaxLength`, `isNonEmpty`, `isPattern`,
`isGreaterThan(OrEqualTo)`, `isBetween`, `isInt`, `isUUID`.

> ⚠️ `Schema.brand` does **not** validate. The check before it does. A brand
> without a check is just a claim in the type system.

### Chaining and custom transformations: `decodeTo`

```ts
// Encoded "42" → Type TaskId. One schema's Type feeds the next one's Encoded.
const TaskIdFromString = Schema.FiniteFromString.pipe(Schema.decodeTo(TaskId));

// Fully custom, with SchemaGetter (decode: Encoded→Type, encode: Type→Encoded)
const Labels = Schema.String.pipe(
	Schema.decodeTo(Schema.Array(Schema.String), {
		decode: SchemaGetter.transform((csv: string) => csv.split(",")),
		encode: SchemaGetter.transform((xs: ReadonlyArray<string>) => xs.join(",")),
	}),
);
```

v3's `Schema.transform` / `transformOrFail` are now `decodeTo` + getters:
`SchemaGetter.transform` for pure functions, and `SchemaGetter.transformEffect` when
decoding can fail (return `Effect.fail(new SchemaIssue.InvalidValue(…))`) or needs a
service. `SchemaGetter.checkEffect` is the effectful sibling of a check. Ready-made
getters (`SchemaGetter.split`, …) and pairs (`SchemaTransformation.*`) cover common cases.

### Tagged structs, unions and errors

```ts
const Shape = Schema.Union([
	Schema.TaggedStruct("Circle", { radius: Schema.Finite }),
	Schema.TaggedStruct("Rect", { width: Schema.Finite, height: Schema.Finite }),
]); // discriminated by `_tag`: narrowing just works

class ProjectArchived extends Schema.TaggedError<
	ProjectArchived,
	{ readonly brand: unique symbol }
>()("ProjectArchived", { slug: Schema.String }) {}
```

`Schema.TaggedError` is a yieldable error (like lesson 4's tagged errors) that is
_also_ a schema, so it can be encoded into a JSON response and decoded again on
the client. (`Schema.TaggedClass` is the non-error sibling.) Use
`Schema.TaggedStruct` rather than `Struct({ _tag: Literal(…) })`
(lint: `schemaStructWithTag`).

## Challenge

Taskly's API sends `TaskDto`s (strings everywhere). Build schemas so the app works
with a proper domain `Task`:

1. **`Email`, `TaskId`** — checks + brands.
2. **`TaskIdFromString`** — wire `"42"` → `TaskId`.
3. **`Labels`** — custom transformation: `"bug, ui ,, docs"` ⇄ `["bug","ui","docs"]`.
4. **`TaskStatus`** — union of tagged structs `Todo` / `Done { completedAt }`.
5. **`Task`** — the full DTO ⇄ domain schema (trimmed title, optional assignee,
   `Date`s, …). `Task` / `TaskDto` types derive from it; tests check decoding,
   invalid DTOs and the `encode(decode(dto))` round trip.
6. **`TaskNotFound`** — a schema-backed tagged error, plus `findTask`.

```sh
bun run check 17
```

### Bonus questions

- Why must `decodeTo(TaskId)` come _after_ `FiniteFromString` and not before it?
- You can't encode a `Task` whose `assignee` is a plain `string`. Where does the compiler stop you?
- When would you pick `Schema.Class` over `Schema.Struct` for the domain `Task`?

# Lesson conventions

Audience: an experienced TypeScript developer with **zero** Effect experience,
learning **Effect v4** (`effect@4.2.1`). Running theme: **Taskly**, a task tracker.

## Layout

```
src/lessons/NN-slug/
  README.md           overview, plain TS vs Effect, quick lesson, challenge, bonus questions
  challenge.ts        given domain + numbered TODO sections (more files allowed when useful)
  challenge.test.ts   bun:test tests (lesson 20 uses `*.vitest.ts` + @effect/vitest instead)
solutions/NN-slug/
  challenge.ts        reference solution — same filename(s) as the files it replaces
```

`solutions/` is outside `src` on purpose (the learner should not peek). Use
`src/lessons/01-what-is-an-effect/` as the **template** for tone, length and
structure.

## README

1. `# NN — Title`
2. `## Overview` — what and why, 1–3 short paragraphs.
3. `## Plain TS vs Effect` — how you'd do it without Effect, and why Effect's way helps.
4. `## Quick lesson` — short sections, code snippets, tables, and `> ⚠️` callouts for traps.
   Keep it brief: ~100–200 lines in total for the README.
5. `## Challenge` — numbered tasks that match the numbered sections in `challenge.ts`.
   End with: `bun run check NN`.
6. `### Bonus questions` — 2–3 conceptual questions.

## challenge.ts

- Self-contained: never import from another lesson.
- Section banners: `// ---…` + `// N. Title`.
- Signatures carry explicit target types so the learner knows the goal.
- Placeholders: `Effect.die("TODO")` for effects, `"TODO"` for type-level answers,
  `throw new Error("TODO")` for plain functions. The unsolved skeleton should fail
  tests but be as type-clean as possible.
- Put domain code that is "given" (not a TODO) at the top under `// Domain (given)`.

## Tests

- `import { describe, expect, test } from "bun:test"`. Use top-level `import type { … }`
  for types (lint rule `consistent-type-specifier-style`).
- Test names start with the task number: `test("3. validateTitle fails on blank", …)`.
- Use `expectTypeOf` for type-level assertions. These are checked by typecheck, not at runtime.
- Tests must be deterministic and fast (< 1 s per file). Prefer `TestClock` or tiny
  durations over real waits.
- Tests should check _behaviour_ (laziness, cleanup, concurrency limits, retry counts),
  not just return values.

## Verification (required)

```sh
bunx oxfmt src/lessons/NN-slug solutions/NN-slug
bun run check NN --solution   # must print ✅ (tests + typecheck + strict Effect lint)
bun run check NN              # skeleton: tests should FAIL, but nothing should crash
```

The lint config enforces idiomatic Effect (see `tsconfig.json` plugin diagnostics
and `oxlint.config.ts`). Solutions must pass it, so they should show the idiomatic way.

## Effect v4 accuracy

Effect v4 differs a lot from v3, and most blog posts and memory describe v3.
**Verify every API against `node_modules/effect/src/*.ts`** (the JSDoc examples are
excellent). Known v4 facts:

- Services: `Context.Service` (class syntax), `Context.Reference`. No `Effect.Service`
  or `Context.Tag` as in v3.
- `Result` replaces `Either`.
- `Effect.catch` (v3 `catchAll`), `Effect.catchTag(s)`, `Effect.catchReason(s)`.
- `Effect.forkChild` / `forkScoped` / `forkDetach` (v3 `fork` / `forkDaemon`).
- `Effect.fn("name")(function* () {…})` for named, traced functions.
- Yieldable errors: `return yield* new MyError()` works in generators.
- Schema v4 lives at `effect/Schema` and has a different API than v3 (`decodeTo`, checks, …).
- Unstable modules are imported as `effect/http`, `effect/http-api` and so on (check
  `node_modules/effect/package.json` exports).
- Platform layers come from `@effect/platform-bun`.

## Scope rules for authors

Only create or modify files in your assigned `src/lessons/NN-*` and `solutions/NN-*`
directories. Don't touch configs or `package.json`; report needed changes instead.
Other lessons may be in progress at the same time, so ignore their errors.

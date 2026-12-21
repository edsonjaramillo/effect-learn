# Learning Effect v4 — Taskly

Running theme: **Taskly**, a task tracker that grows lesson by lesson and becomes
an HTTP API in the capstone.

## Workflow per lesson

1. Read `README.md` (overview → plain TS vs Effect → quick lesson → challenge).
2. Solve the TODOs in `challenge.ts`.
3. Run `bun run check NN` until it prints ✅ (tests + typecheck + lint, scoped
   to that lesson). The Effect linter is strict, so it will also teach you idioms.
4. Ask for a review, then move on to the next lesson.

Reference solutions live in `/solutions` — try not to peek!
(`bun run check NN --solution` runs the checks against the reference solution.)

Note: the whole-repo `bun run typecheck` reports errors for every lesson you
haven't solved yet. That's expected, so use `bun run check NN`.

## Roadmap

| #   | Lesson                    | Status |
| --- | ------------------------- | ------ |
| 01  | What is an Effect?        | ✅     |
| 02  | Composition (pipe/map/…)  | ⏳     |
| 03  | Effect.gen                |        |
| 04  | Typed errors              |        |
| 05  | Errors vs defects         |        |
| 06  | Effect.fn                 |        |
| 07  | Option & Result           |        |
| 08  | Data & Match              |        |
| 09  | Services                  |        |
| 10  | Layers                    |        |
| 11  | Config                    |        |
| 12  | Scope & resources         |        |
| 13  | Fibers & concurrency      |        |
| 14  | Schedule (retry/repeat)   |        |
| 15  | Ref/Deferred/Queue/Sem    |        |
| 16  | Schema basics             |        |
| 17  | Schema transformations    |        |
| 18  | Stream                    |        |
| 19  | Platform (FS/HTTP client) |        |
| 20  | Testing (@effect/vitest)  |        |
| 21  | Capstone: Taskly HTTP API |        |

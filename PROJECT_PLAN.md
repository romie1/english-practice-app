# English Practice App — Project Plan

> **Scope change (30 Aug 2026).** This plan was rewritten against the *English Learning Exam
> App Developer Specification v1.1*. That specification is the source of truth for product
> behavior; this file maps it onto the codebase and records the decisions it leaves open.
> The original plan (Mandarin sentence translation + vocabulary recall, Leitner boxes) is
> superseded — see "What carries over" below for what survives the change.

## Purpose

A retrieval-practice engine for an English learner at B1–B2 working toward IELTS Band 7.
It tests whether the learner can:

1. produce useful English from Chinese;
2. recognize one intended meaning of an English item;
3. choose the most natural word, collocation, or usage in context.

Notion remains the knowledge library and the source of truth for **question content**. The
app owns **all review history, mastery, and scheduling** and never writes those back.

## Tech Stack

Unchanged from the original build — all of it still fits:

- **Framework:** Next.js (App Router, React, TypeScript).
- **Backend:** Next.js API routes (`app/api/...`). One codebase, one deployment.
- **Database:** Supabase (Postgres, free tier).
- **ORM:** Prisma 7 with the `pg` driver adapter — pooled connection at runtime, direct
  connection for migrations.
- **Styling:** Tailwind CSS.
- **Notion:** official `@notionhq/client`.
- **Excel:** `xlsx` (SheetJS) for `.xlsx` parsing — *new dependency, not yet added.*
- **Speech input:** Web Speech API (browser-native) for spoken Production answers.
- **Analytics:** Vercel Analytics.
- **Hosting:** Vercel.

## Core concepts

### Target

The smallest knowledge point being tested. Several Questions may test the same Target.

```
Target ID: PAT-0001          Target: have the potential to + V
  └── PAT-0001-Q01, PAT-0001-Q02, PAT-0001-Q03
```

Scheduling and mastery are managed at **Target** level. Per-Question history is retained
for Recent Mistakes and for rotating variations.

### Question

One Notion page / one Excel row / one row in the `Question` table. Carries the prompt,
answer(s), type, hints, and note links.

### Note

The Notion page to reopen when relearning. Each Question has at most one primary Note and
one Related Note. Target and Note may differ.

## Question types

| Type | Direction | Graded by | Hint |
|---|---|---|---|
| **Production** | Chinese → English | Normalized match against `Answer` + `Accepted Answers`, manual override always available | English scaffold with the Target blanked — never reveals the Target |
| **Recognition** | English → one primary Chinese sense | Match against the one primary answer | Short contextual English example that doesn't translate it |
| **Choice** | Select most natural item in context | `Correct Option` (A–D), 2–4 options | None |

## Answer results

Three results, not two: **Correct**, **Almost**, **Incorrect**.

- **Correct** — meaning preserved, Target used correctly.
- **Almost** — Target substantially correct but a minor non-target grammar/spelling/wording
  issue remains, or meaning mostly preserved needing a small correction.
- **Incorrect** — Target missing or misused, key grammar wrong, or meaning materially changed.

The learner can **always** override with Mark Correct / Mark Almost / Mark Incorrect.

**Production normalization:** before comparing, normalize capitalization, surrounding
punctuation, repeated spaces, and common contraction variants. Compare against both `Answer`
and `Accepted Answers`.

**Hint effect:** record whether a hint was used. A correct answer *after* a hint caps at
`Almost` by default, overridable.

Deterministic matching + manual override is sufficient for the MVP. LLM/semantic grading is
a Phase 2 enhancement and must still enforce correct Target use.

## Review behavior

### Same session

- **Incorrect** → show answer + explanation; requeue after **at least 3 other questions**, or
  at session end.
- **Almost** → show the difference; requeue after at least 3 other questions, or at session end.
- **Correct** → do not repeat this session unless explicitly selected.

### Spaced repetition (Target level)

Stage ladder on consecutive Correct results:

| Stage | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Interval | 1 day | 3 days | 7 days | 14 days | 30 days | 60 days (maintenance) |

- **Almost** — does not advance the stage; schedules for tomorrow; keeps long-term history.
- **Incorrect** — clears the consecutive-correct streak; resets to the first stage; schedules
  for tomorrow; retains historical counts and logs.

### Variation selection

When a Target comes due, pick the **least-seen eligible** Question first. Never show the same
Question twice consecutively unless it's the only variation, or it was requeued after an error.

## Mastery

A Target becomes `Mastered` when **all** hold:

1. five consecutive Correct results;
2. at least three distinct variations answered correctly (or all of them if fewer than three exist);
3. the Target has reached the 30-day stage.

Mastered Targets stay on the 60-day maintenance interval and remain available in Random and
By Target. A Mastered Target answered Incorrect → status back to `Review`, scheduled for
tomorrow, history preserved.

## Practice modes

| Mode | Operates on | Notes |
|---|---|---|
| **Due Review** | Target | Due today or overdue |
| **Recent Mistakes** | Question | Recently Incorrect or Almost |
| **By Date Added** | Question | Yesterday, day before, or any date/range |
| **Random** | Question | Random eligible, with filters |
| **By Target** | Target | One Target and its variations |
| **Browse / Self-test** | Question | List-style, answer hidden until revealed |

Filters across modes: Type, Skill, Date Added, Target, Mastery status.

## Shared question schema

One Notion page or one Excel row = one Question. Column names are **fixed and case-sensitive**
for automatic mapping — no manual column mapping at import.

| Column | Required | Type / allowed values |
|---|---:|---|
| ID | Yes | Text, unique — e.g. `PAT-0001-Q01` |
| Target ID | Yes | Text — e.g. `PAT-0001` |
| Date Added | Yes | Date `yyyy-mm-dd` (Notion: `Created time`) |
| Type | Yes | Production / Recognition / Choice |
| Question | Yes | Text (newlines supported) |
| Choice A | Choice only | Text |
| Choice B | Choice only | Text |
| Choice C | Optional | Text |
| Choice D | Optional | Text |
| Correct Option | Choice only | A / B / C / D |
| Answer | Yes | Text (for Choice, include label + text) |
| Accepted Answers | Optional | Alternatives separated by ` \|\| ` (space-pipe-pipe-space) |
| Target | Yes | Text |
| Skill | Yes | Vocabulary / Phrase / Pattern / Grammar / Synonym / Confusable |
| Hint | Optional | Text; blank for Choice |
| Note Title | Optional | Text |
| Note URL | Optional | HTTPS URL |
| Related Note Title | Optional | Text |
| Related Note URL | Optional | HTTPS URL |
| Explanation | Optional | Text |

### ID rules

Target prefixes: `VOC` Vocabulary · `PHR` Phrase · `PAT` Sentence Pattern · `GRM` Grammar ·
`SYN` Synonym Set · `CON` Confusable Set.

IDs are **stable**. Editing content must never change an ID.

## App-owned state — never overwritten by sync or import

**Question level:** times shown · Correct/Almost/Incorrect counts · last reviewed ·
last result · hint-used count · mistake history.

**Target level:** current stage · consecutive-correct streak · next due date ·
status (New/Learning/Review/Mastered) · distinct variations answered correctly ·
cumulative history.

These are internal fields. They appear in neither the Excel schema nor the Notion database,
and must survive every sync and re-import.

## Notion synchronization (MVP requirement)

**One-way: Notion `Exam Bank` → App.** The app must never create, edit, archive, restore, or
delete Notion pages, and never writes review data back.

The flow is **stage → validate → preview → confirm → apply**. Nothing is written until the
user confirms:

1. User connects the Notion integration, scoped to the `Exam Bank` database only.
2. A visible **Sync from Notion** action in the app.
3. Retrieve *all* pages via paginated requests and **stage** them.
4. Validate the complete staged dataset.
5. Preview counts: **New · Updated · Unchanged · Skipped · Error**.
6. User confirms.
7. Apply valid changes; report page/property-level errors for the rest.

Automatic sync at launch may be offered later, but the manual action stays.

### Upsert rules

Keyed on the stable **`ID` property** (not the Notion page UUID — that's what lets Notion sync
and Excel import share one validator and one upsert path):

- new ID → create;
- existing ID, changed content → update **content only**;
- existing ID, identical content → Unchanged, skip;
- blank / duplicate / invalid ID → skip, report the exact page and field.

Sync must never overwrite Question- or Target-level review state.

### Deletion safety

Absence from a sync result **never** deletes locally. Archiving or deleting a Notion page
never erases local review history. Explicit deactivation is out of MVP scope.

### Security

Official Notion API, dedicated integration authorized only for `Exam Bank`. The integration
secret never enters the Excel file, the repository, logs, or client-visible output. Provide a
way to disconnect or replace the connection. Clear errors on revoked access, missing database,
or missing/incompatible properties.

## Excel import (backup / bulk path)

Same validation, mapping, and ID-based upsert rules as Notion sync:

1. Select `.xlsx` → 2. auto-map by exact header name → 3. validate whole file →
4. preview New / Updated / Duplicate-Unchanged / Skipped / Error →
5. confirm → 6. report result with row-level errors.

Reimporting the same file creates no duplicates. Updating a row by ID preserves all history.
*Recommended (Phase 2): Undo Last Import.*

## Open decisions

Two things must be settled before implementation, both flagged by the spec itself:

1. **Target ID reassignment (spec §10).** When an existing Question's `Target ID` changes,
   what happens to Target-level state? Question-level history follows the Question either
   way. Proposed default: **start fresh on the new Target**, with the old Target's history
   frozen in place, and the change surfaced explicitly in the sync preview (never silent).
   Alternatives: merge into the new Target's existing stats, or leave it on the old Target.
2. **Existing seed data.** The current database holds 3 sentences, 3 vocab words, 0 attempts
   — all placeholder. Proposed: **discard** on migration; there is no real review history to
   preserve.

## What carries over from the current build

**Kept as-is:** Next.js + Tailwind + TypeScript scaffold · Supabase + Prisma setup and
connection strategy · the design system (`components/site-shell.tsx` — Button, Card, Input,
FeedbackBanner, ProgressBar) · Inter typography · Notion client auth, pagination, and the
data-sources API handling in `scripts/import-notion.ts` · Web Speech API input · Vercel
Analytics · the AI grading call in `lib/grade-translation.ts` (redirected at Production
answers in Phase 2).

**Replaced:** `Sentence` / `VocabWord` models → `Target` / `Question` + two levels of review
state · `lib/review.ts` Leitner boxes → the fixed 1/3/7/14/30/60 ladder with Almost handling
and explicit mastery criteria · `Attempt.correct: Boolean` → three-value result ·
the two fixed exercise pages → six practice modes · the CLI import script → an in-app staged
sync with a preview gate.

**Deferred:** Supabase Auth. The login gate is currently disabled (`proxy.ts`) because
magic-link sign-in isn't working end-to-end; the spec describes a single-learner tool and
never mentions auth, so this stays parked until the core rebuild lands.

## Build order

**Phase 1 — foundation**

1. Replace the Prisma schema: `Target`, `Question`, `QuestionState`, `TargetState`,
   `Attempt` (three-value result, hint-used flag). Migrate; discard placeholder data.
2. Rewrite `lib/review.ts` against the fixed interval ladder, Almost semantics, and the
   three-part mastery rule. Pure functions, unit-testable.
3. Shared validation + mapping module for the 19-column schema — one implementation used by
   **both** Notion sync and Excel import (spec §11 requires this).
4. Shared ID-based upsert + differ that classifies every incoming row as
   New / Updated / Unchanged / Skipped / Error without writing anything.

**Phase 2 — ingestion**

5. Notion sync: staged fetch → validate → preview UI → confirm → apply, with per-page/property
   errors and the Target ID change flag.
6. Excel import: upload → same validator → same preview → confirm → apply, with row-level errors.
7. Connection management: connect / disconnect / replace, with clear failure messages.

**Phase 3 — practice**

8. Question renderers for the three types, with type-specific hint behavior.
9. Grading + the three-result flow with always-available manual override and hint capping.
10. Session engine: variation rotation, requeue-after-3, session summary.
11. Practice modes: Due Review, Recent Mistakes, By Date Added, Random, By Target,
    Browse/Self-test — plus the shared filter set.
12. Notion note links surfaced on every question.

**Phase 4 — later**

13. Undo Last Import · optional background sync · semantic Production grading ·
    explicit question deactivation · re-enable auth if it's ever wanted.

## Acceptance criteria

From spec §13, verbatim in intent:

- Connect the designated Notion `Exam Bank` and trigger sync manually.
- Sync is one-way and never modifies Notion.
- Preview shows New / Updated / Unchanged / Skipped / Error before any mutation.
- Re-syncing unchanged content creates no duplicates.
- Updating content under the same ID preserves all review history.
- Invalid pages name the exact page/property problem without blocking valid pages.
- A missing or archived Notion page never causes local deletion or history loss.
- Revoked access and schema mismatches produce clear recovery instructions.
- Import requires no manual column mapping; reimporting the same file creates no duplicates.
- Date Added filters by exact date and by range.
- Recent Mistakes uses individual Question results; Due Review and Mastery operate at Target level.
- Target review rotates question variations.
- Production accepts configured alternatives and permits manual override.
- Recognition presents one primary Chinese sense.
- Choice needs no Hint and grades via `Correct Option`.
- Each question links to at most one primary Note and one Related Note.
- Browse mode hides answers until requested.
- Incorrect and Almost questions reappear later in the same session.

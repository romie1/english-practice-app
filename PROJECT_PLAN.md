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

Notion remains the knowledge library and the source of truth for **question content**, but
the app never talks to the Notion API: content arrives as a **CSV export** of the `Exam Bank`
(or an `.xlsx` workbook). The app owns **all review history, mastery, and scheduling**, and
an import never touches them.

## Tech Stack

Unchanged from the original build — all of it still fits:

- **Framework:** Next.js (App Router, React, TypeScript).
- **Backend:** Next.js API routes (`app/api/...`). One codebase, one deployment.
- **Database:** Supabase (Postgres, free tier).
- **ORM:** Prisma 7 with the `pg` driver adapter — pooled connection at runtime, direct
  connection for migrations.
- **Styling:** Tailwind CSS.
- **Ingestion:** an in-repo CSV reader (`lib/csv-import.ts`, RFC 4180) for Notion
  "Export as CSV" files, plus `fflate` + `fast-xml-parser` for the `.xlsx` path. No Notion
  API client: the bank is exported by hand, so the app never holds a Notion token.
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

One exported row / one row in the `Question` table. Carries the prompt,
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

One exported row = one Question. Column names are **fixed and case-sensitive** for automatic
mapping — no manual column mapping at import.

| Column | Required | Type / allowed values |
|---|---:|---|
| ID | Yes | Text, unique — e.g. `EX-GR-COND-009` |
| Target ID | Yes | Text — e.g. `GR-COND-WISH-001` |
| Date Added | Yes | `yyyy-mm-dd`, or Notion's export format (`August 24, 2026 8:28 PM`) |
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

IDs are **stable**: editing content must never change one, because every import is keyed on
them and review history hangs off them.

Beyond that the app imposes almost nothing, because the live bank never followed a single
convention — `EX-GR-COND-009`, `lesson1-rec-4`, `perfect-1-累計結果` and
`apology-1-There is no excuse for` all coexist in it. So `ID` and `Target ID` need only be
non-empty, single-line, and at most 200 characters; CJK, spaces, and any prefix scheme are
fine, and a Target with one question may reuse its key as the question's `ID`. The spec's
original `VOC`/`PHR`/`PAT`/`GRM`/`SYN`/`CON` prefixes are a useful habit, not a rule.

## App-owned state — never overwritten by an import

**Question level:** times shown · Correct/Almost/Incorrect counts · last reviewed ·
last result · hint-used count · mistake history.

**Target level:** current stage · consecutive-correct streak · next due date ·
status (New/Learning/Review/Mastered) · distinct variations answered correctly ·
cumulative history.

These are internal fields. They appear in no import column, and must survive every
re-import.

## CSV import (the ingestion path)

**One-way: exported `Exam Bank` file → App.** Content is authored in Notion and exported by
hand ("Export as CSV", or an `.xlsx` workbook); the app reads that file and nothing else. It
holds no Notion credentials, makes no outbound calls, and can never alter the source bank.

The flow is **parse → validate → preview → confirm → apply**. Nothing is written until the
user confirms:

1. Export the `Exam Bank` from Notion as CSV (`.xlsx` works the same way).
2. Choose the file on the Import page.
3. Parse the whole file and auto-map columns by exact header name.
4. Validate every row before anything is written. A missing required *column* is reported
   once as a schema problem rather than once per row.
5. Preview counts: **New · Updated · Unchanged · Skipped · Error**, each tile filtering the
   row table beneath it.
6. User confirms.
7. Apply valid rows; report row- and field-level errors for the rest.

The apply step re-parses and re-diffs the file server-side rather than trusting a plan posted
back by the browser, so the write is always based on the current database and on rows that
were actually validated.

### File format notes

The CSV reader follows RFC 4180 and handles what Notion's export actually produces: a UTF-8
BOM, quoted fields containing commas and newlines, `""` escapes, and `Date Added` written as
`August 24, 2026 8:28 PM` (stored as that calendar day in UTC, so the same file hashes
identically regardless of the local timezone). `Accepted Answers` splits on ` || `.

### Upsert rules

Keyed on the stable **`ID` column**, which is what lets the CSV and `.xlsx` paths share one
validator and one upsert path:

- new ID → create;
- existing ID, changed content → update **content only**;
- existing ID, identical content → Unchanged, skip (no write at all);
- blank or invalid ID → skip, naming the exact row and field;
- one ID listed twice with the **same** Question and Answer → import one copy, skip the rest;
- one ID listed twice with a **different** Question or Answer → skip every copy and report it.

### What counts as the same question

The whole bank is re-exported on every import, so almost every incoming row is already
stored, and "have I got this one?" is the question the importer exists to answer. It is
answered on **`ID`, `Question` and `Answer`, all three matching exactly**. Anything less is
a question in its own right and gets added.

Nothing is inferred from similarity, and that restraint is deliberate. The bank holds Choice
rows that share a prompt (`Choose the correct sentence.`) and a correct answer while offering
different distractors: they are different exercises, and a rule loose enough to merge them
would silently lose one. Adding a question the learner then recognises as a repeat costs a
few seconds; dropping one they never see costs the question.

Where an ID really is listed twice with identical Question and Answer — an export artefact —
one copy imports rather than none, since skipping both would lose the question outright. The
copy kept is the later `Date Added`, then the one with more fields filled, then the earlier
row, decided from the file alone so the preview never changes its mind between runs.

### Target label resolution

Several rows share one `Target ID`, and nothing stops them disagreeing about the `Target`
label. The stored label is the one most rows give; ties go to the earliest `Date Added`, then
alphabetically. Every row referencing the Target has a say, including Unchanged ones, so the
name cannot depend on which rows an import happened to write. The preview flags the
disagreement either way, because only the source file can really settle it.

An import must never overwrite Question- or Target-level review state.

### Deletion safety

Absence from an imported file **never** deletes locally: an import is an upsert, not a
mirror. Deleting a row in Notion never erases local review history. Explicit deactivation is
out of MVP scope.

*Undo Last Import was considered and dropped — see the milestones below for why.*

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
FeedbackBanner, ProgressBar) · Inter typography · Web Speech API input · Vercel
Analytics · the AI grading call in `lib/grade-translation.ts` (redirected at Production
answers in Phase 2).

**Replaced:** `Sentence` / `VocabWord` models → `Target` / `Question` + two levels of review
state · `lib/review.ts` Leitner boxes → the fixed 1/3/7/14/30/60 ladder with Almost handling
and explicit mastery criteria · `Attempt.correct: Boolean` → three-value result ·
the two fixed exercise pages → six practice modes · the CLI Notion import script → an in-app
file import with a preview gate.

**Removed:** the Notion API integration. `lib/notion.ts`, the `@notionhq/client`
dependency, the `NOTION_TOKEN` / `NOTION_DATABASE_ID` variables, and the
`Question.notionPageId` column are all gone. Content is exported from Notion by hand and
imported as a file, which removes the token, the connection-management UI, and every failure
mode that came with them (revoked access, data-source resolution, pagination, rate limits).

**Interim access control:** a single shared password in front of the whole app
(`lib/app-password.ts`, `/unlock`), enabled by setting `APP_PASSWORD`. It keeps strangers
off a deployment whose sign-in gate is disabled; it is not accounts, and everyone who gets
in shares one review history. Milestone 13 replaces it.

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
   every import path and by manual entry (spec §11 requires this).
4. Shared ID-based upsert + differ that classifies every incoming row as
   New / Updated / Unchanged / Skipped / Error without writing anything.

**Phase 2 — ingestion**

5. CSV import: parse → same validator → preview UI → confirm → apply, with row- and
   field-level errors and the Target ID change flag.
6. `.xlsx` import: the same path, behind the same preview gate.
7. Manual single-question entry as an escape hatch, on the same validation rules.

**Phase 3 — practice**

8. Question renderers for the three types, with type-specific hint behavior.
9. Grading + the three-result flow with always-available manual override and hint capping.
10. Session engine: variation rotation, requeue-after-3, session summary.
11. Practice modes: Due Review, Recent Mistakes, By Date Added, Random, By Target,
    Browse/Self-test — plus the shared filter set.
12. Note links surfaced on every question.

**Phase 4 — next milestones**

13. **Per-user review state.** Today review state is columns on the `Target` and `Question`
    rows, and `Attempt` has no user, so everyone who opens the deployment shares one
    ladder: one learner's Correct advances another's interval. Needed before the app is
    shared with more than one person — a `User` model, review state moved into per-user
    `TargetState` / `QuestionState` rows (as this plan's Phase 1 originally had it, before
    the rebuild collapsed them onto the content rows), `userId` on `Attempt`, every
    practice-mode query filtered by user, and real sign-in in place of the shared password.
    Existing history is assigned to its owner in the migration, so nothing is lost.
14. **Turn the semantic grader on.** `lib/ai-grade.ts` already grades meaning rather than
    wording and the route already falls back cleanly, but it needs `ANTHROPIC_API_KEY` and
    credits on the account; until then every freely-worded correct answer needs a manual
    confirm. Roughly a third of a cent per graded miss on `claude-opus-5`, far less on a
    smaller model — worth comparing verdicts on the same answers before choosing.
15. Explicit question deactivation · widen the test suite past `lib/review.ts` and
    `lib/import-diff.ts` (`npm test`, Node's own runner — no framework).

**Undo Last Import — not planned.** It was listed when the importer looked riskier than it
is. An import writes content columns only and never review state, so the worst a bad file can
do is store wrong text; re-exporting the corrected bank and importing again repairs it, and
the preview has to be confirmed before anything is written at all. Real undo would mean
versioning every content column to roll back to, which is a lot of machinery for a case the
re-import already covers. The one thing it would genuinely add — restoring a question deleted
at the source — is better served by never deleting locally, which is already the rule.

## Acceptance criteria

From spec §13, verbatim in intent:

- Import an exported `Exam Bank` file manually; the app never writes to Notion.
- Preview shows New / Updated / Unchanged / Skipped / Error before any mutation.
- Re-importing unchanged content creates no duplicates and writes nothing.
- Updating content under the same ID preserves all review history.
- Invalid rows name the exact row and field without blocking valid rows.
- A row deleted from the source file never causes local deletion or history loss.
- A missing required column is reported as one schema error, not one error per row.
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

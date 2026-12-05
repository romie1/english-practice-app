# English Practice App

A single-learner retrieval-practice app for English exam prep. Question content is authored
in Notion and imported here as a CSV export; the app owns everything about *review* — results,
scheduling, mastery — and an import never touches that history.

[`PROJECT_PLAN.md`](PROJECT_PLAN.md) is the spec: data model, review rules, question types,
practice modes, and acceptance criteria. This file is just how to run it.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Prisma 7 on Supabase
Postgres · Anthropic SDK for semantic grading · Vercel for hosting. Node 20.9+.

## Setup

```bash
npm install
cp .env.example .env     # then fill in the real values
npx prisma migrate deploy
npm run dev              # http://localhost:3000
```

Values for `.env` come from your Supabase project (Settings → Database for the two connection
strings, Settings → API for the URL and anon key):

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Pooled connection (port 6543, PgBouncer) — used at runtime |
| `DIRECT_URL` | Direct connection (port 5432) — used by Prisma Migrate only |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anon key |
| `ANTHROPIC_API_KEY` | Semantic grading in `app/api/grade`; without it, grading falls back to exact match |

After changing `prisma/schema.prisma`, run `npx prisma migrate dev --name <what-changed>` and
commit the generated migration.

## Loading the exam bank

1. In Notion, open the `Exam Bank` database and choose **Export as CSV**.
2. Go to **Import** in the app and pick the file (`.csv`, or an `.xlsx` workbook with an
   "Exam Bank" sheet).
3. Review the preview: **New · Updated · Unchanged · Skipped · Error**. Click a tile to see
   just those rows; errors name the exact row and field.
4. Confirm. Only then is anything written.

Columns are matched by exact, case-sensitive header name — there is no mapping step. The
required ones are `ID`, `Target ID`, `Target`, `Skill`, `Type`, `Question`, `Answer`, and
`Date Added`; a missing column is reported once rather than once per row. See the schema table
in [`PROJECT_PLAN.md`](PROJECT_PLAN.md) for the full 19 columns.

Imports are keyed on the `ID` column, so they are idempotent and safe to repeat:

- re-importing an unchanged file writes nothing;
- editing content under the same `ID` updates the content and keeps all review history;
- a row missing from the file is never deleted locally — an import is an upsert, not a mirror;
- a blank or malformed `ID` is skipped and reported;
- a row is only treated as one you already have when its `ID`, `Question` and `Answer` all
  match exactly — anything less is added as a question of its own, so nothing is ever
  silently dropped;
- the same `ID` listed twice is reported: one copy imports if both say the same thing, and
  neither does if they disagree.

`Add question` is a manual escape hatch for one-off entries, on the same validation rules.

## Practising

Six modes, all sharing one filter set (type, skill, target, mastery status, and `Date Added`
by exact day or range):

**Due review** · **Recent mistakes** · **By date added** · **Random** · **By target** ·
**Browse / self-test** (a list with answers hidden until you reveal them).

Answers grade three ways — Correct, Almost, Incorrect — with a manual override always
available. Typed Production and Recognition answers are graded semantically by Claude, falling
back to exact match if `ANTHROPIC_API_KEY` is unset or the call fails. A hint caps an answer at
Almost. Anything less than Correct comes back later in the same session.

Scheduling happens per **Target** (the knowledge point), not per question, on a fixed
1 / 3 / 7 / 14 / 30 / 60-day ladder. Correct advances one stage; Almost keeps the stage but
brings the Target back tomorrow; Incorrect resets it to the first stage, also tomorrow. A
Target is mastered once it reaches the 30-day stage with five consecutive Correct results
across at least three different question variations — or across all of them, if it has fewer
than three — and then settles into 60-day maintenance.

## Project layout

```
app/              routes: /, /import, /add, /exercises/*, /api/*
components/       design system (site-shell) + the shared filter bar
lib/
  csv-import.ts       RFC 4180 CSV reader for Notion exports
  xlsx-import.ts      minimal .xlsx reader (fflate + fast-xml-parser)
  import-table.ts     shared table shape + header→field mapping
  question-content.ts validation, normalization, content hashing
  import-diff.ts      classifies rows as New/Updated/Unchanged/Skipped/Error — never writes
  apply-import.ts     the only code path that writes imported content
  review.ts           the interval ladder, mastery rule, and grading helpers
  queue.ts            builds each practice mode's question queue
prisma/           schema + migrations
```

The split that matters: `import-diff.ts` decides what *would* happen and `apply-import.ts`
writes content columns only. Review state is written exclusively by the review path. Nothing
writes both.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npx prisma migrate deploy` | Apply pending migrations |
| `npx prisma studio` | Browse the database |

## Current state

Sign-in is **disabled**. The magic-link flow in [`proxy.ts`](proxy.ts) never worked end to end,
and the app is a single-learner tool, so the gate is commented out and everything is reachable
without auth. Don't deploy this publicly as-is.

There are no automated tests yet. `lib/review.ts` and `lib/import-diff.ts` are pure functions
and are the two places worth covering first.

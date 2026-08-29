# English Practice App — Project Plan

## Purpose

A personal web app for practicing English via:
1. Translating Mandarin sentences (from Mandarin teacher) into English.
2. Testing English vocabulary recall.
3. General practice/exercises on new English words and sentences.

## Tech Stack

- **Framework:** Next.js (React, App Router). Most common framework in LLM training data — best fit since an AI will write most of the code.
- **Backend:** No separate backend framework. Use Next.js API routes (`app/api/...`) as the backend. One codebase, one deployment.
- **Database:** Supabase (Postgres, free tier). Well-documented, LLM-friendly, includes auth.
- **ORM:** Prisma — easier and more reliable for an AI to generate schema/queries than raw SQL.
- **Auth:** Supabase Auth (email/password or magic link) — needed to persist per-user progress.
- **Styling:** Tailwind CSS — pairs natively with Next.js, consistent bold/minimal look with no custom CSS files.
- **Speech input:** Browser Web Speech API (free, built-in) for spoken translation answers — no extra service needed for v1.
- **Analytics:** Vercel Analytics (free, zero-config, same deploy target).
- **Hosting:** Vercel (free tier). Built by the Next.js team, zero-config deploys from GitHub.

## Design System

- **Colors:** neutral gray/white base + one bold accent color for interactive elements; distinct green/red pair for correct/incorrect feedback.
- **Typography:** Inter for UI chrome; same family at heavier weight (600–700) and larger size for the actual Mandarin/English content being tested, so it's the visual focal point.
- **Layout:** generous whitespace, card-based exercise UI, large tap-friendly buttons.
- **Feedback pattern:** correct = accent/green highlight + short affirmation; incorrect = show correct answer inline, non-punitive tone.
- **Progress indicator:** visible "X of Y cards left" on every exercise session.

## Profile Model

Single profile — no separate "teacher" and "student" accounts. You're the one both transcribing your teacher's sentences/words and studying them, so a second role would only add auth complexity with no real benefit. Instead, one account with two modes: an "Add Content" screen for quick entry after lessons, and the existing Study pages (Sentence Translation, Vocabulary) for review. If a second person ever needs independent access later, a `role` field can be added to the User model at that point without a rebuild.

## Project Structure

```
app/
  page.tsx                    → home
  about/page.tsx              → about
  exercises/
    page.tsx                  → exercises hub
    sentences/page.tsx        → sentence translation
    vocabulary/page.tsx       → vocabulary practice
  add/
    page.tsx                  → add content (new sentences + vocab words)
  api/
    sentences/route.ts        → CRUD for sentence exercises
    vocabulary/route.ts       → CRUD for vocab exercises
    progress/route.ts         → save/fetch user progress
components/                   → shared UI (Card, Button, FeedbackBanner, ProgressBar, etc.)
lib/
  supabase.ts                 → db client
  notion.ts                   → Notion API client (read-only)
  prisma/schema.prisma        → data models
scripts/
  import-notion.ts            → one-way sync: Notion database → Supabase
styles/                       → globals.css, Tailwind config
```

## Pages

### Home
Placeholder landing page — intro to the app, links into Exercises.

### About
Placeholder page explaining the app's purpose.

### Exercises (hub)
Links to Sentence Translation and Vocabulary pages.

### Add Content
Quick-entry form used right after each lesson: add a new Mandarin sentence (+ accepted English translation), or add a new vocabulary word (+ translation, optional example sentence). New items enter the relevant stack at the base "new/weekly" level.

### Sentence Translation

Stack-of-cards UI. Teacher's Mandarin sentences are translated by typing or speaking (Web Speech API) the English translation; the AI grades for semantic correctness (not exact string match, since valid translations vary in phrasing) and shows the accepted correct translation alongside feedback.

**Review logic (Leitner-style, adapted from a straight weekly/monthly split):**

A single weekly/monthly split risks losing sentences right after they're first learned — freshly-correct items are the most likely to be forgotten again within days, not weeks. Instead, use leveled boxes:

- New sentence, wrong → stays in the weekly stack, retested next week.
- Right once → moves to a "review" pool, retested in ~2 weeks.
- Right twice in a row → moves to the monthly pool.
- Wrong at any stage → drops back to the weekly stack.
- Right 3 months running → archived as "mastered" (removed from monthly test) so the monthly review doesn't grow unbounded.

**Cadence:**
- Weekly: new sentences added by you; weekly stack (new + recently-wrong) tested.
- Every ~2 weeks: "review pool" sentences retested.
- Monthly: full active stack (everything not yet mastered) retested.

**Data needed per sentence:** Mandarin text, accepted English translation(s), box/level, correct-streak count, last reviewed date, next-due date.

### Vocabulary

Stack-of-cards UI, self-assessed recall (no typing/speaking required): see English word → recall translation mentally → click to reveal → choose "Keep in stack" or "Remove from stack."

**Refinements:**
- "Remove" doesn't mean gone forever — removed words route into a monthly refresher pass, since self-assessed "I know this" fades faster than expected.
- Randomize card order each session to avoid positional memorization instead of true recall.
- Optionally show a short example sentence with the word — context recall is stronger than isolated word recall.

**Data needed per word:** English word, translation, example sentence (optional), box/level, correct-streak count, last reviewed date, next-due date.

## Content Import (Notion → Supabase)

Your partner authors sentences/vocab in a Notion database (easier for her than the Add Content form). A one-way import script reads from Notion via the Notion API and upserts into Supabase — it never writes back to Notion.

- **One-way only:** imports content fields (Mandarin text, translation(s), example sentence). Review state (`box`, `streak`, `lastReviewed`, `nextDue`) is owned entirely by Supabase and never touched by the import — those fields are set to their "new item" defaults on first import only, then managed exclusively by the app's review logic.
- **Trigger:** run manually (`npm run import-notion` or similar) after she adds a batch of items — no need for real-time/live sync, since content changes in bursts (after each lesson), not continuously.
- **Matching:** each Notion row needs a stable identifier (Notion page ID) stored alongside the Supabase row, so re-running the import updates existing rows instead of duplicating them.
- **Auth:** Notion integration token + database ID stored as env vars, same pattern as Supabase keys.
- The Add Content page stays as-is for quick single-item entry directly in the app; the Notion import is a separate, additive path for bulk entry, not a replacement.

## Data Models (Prisma / Supabase)

- **User** — account, auth.
- **Sentence** — mandarin text, correct translation(s), difficulty, box/level, streak, lastReviewed, nextDue.
- **VocabWord** — word, translation, example, box/level, streak, lastReviewed, nextDue.
- **Attempt** — userId, exerciseId (sentence or word), exercise type, answer given, correct (bool), timestamp. This log is what turns the app into a real learning tool — it's the basis for future stats (accuracy over time, weak spots, streaks).

## Build Order (what to ask the coding AI, in sequence)

1. Create a GitHub repo and push the project to it — do this before/alongside scaffolding so every step afterward is committed as you go (also required for Vercel's GitHub-connected deploy).
2. Scaffold Next.js (App Router) + Tailwind + TypeScript project with the folder structure above.
3. Set up Supabase project + Prisma schema for User, Sentence, VocabWord, Attempt (including box/streak/due-date fields).
4. Build design system: base components (Button, Card, Input, FeedbackBanner, ProgressBar) styled per the palette/type above.
5. Build Home and About pages with placeholder copy.
6. Build Exercises hub linking to Sentence Translation and Vocabulary, and the Add Content page, using placeholder JSON data (no DB yet).
7. Implement the box/leveling review logic (weekly / 2-week review / monthly / mastered) for sentences, and the keep/remove + monthly refresher logic for vocabulary.
8. Wire exercise pages to Supabase/Prisma so exercises and attempts persist.
9. Build the Notion → Supabase import script (`scripts/import-notion.ts`), matching on Notion page ID so re-runs update rather than duplicate.
10. Add semantic-correctness grading (AI-graded) for sentence translation answers, plus Web Speech API for spoken input.
11. Add Supabase Auth; gate progress-saving behind login.
12. Deploy to Vercel, connect Supabase env vars.
13. Add Vercel Analytics.

## Known Gaps / To-Do

- **Add Content page has no working form logic.** The forms on `/add` are UI only — no state, no submit handler, nothing is saved. Needs wiring once persistence (step 8) is in place, or a localStorage stopgap before then.

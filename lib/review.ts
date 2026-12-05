import { AttemptResult, TargetStatus } from "@/generated/prisma/enums";

// Spaced-repetition ladder (spec §5). Index 0 is unused — stage 0 means "never reviewed",
// and stages 1..6 map onto these intervals in days.
export const REVIEW_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30, 60] as const;

export const FIRST_STAGE = 1;
export const MASTERY_STAGE = 5; // the 30-day stage
export const MAINTENANCE_STAGE = 6; // 60-day, mastered maintenance
export const MASTERY_STREAK = 5;
export const MASTERY_DISTINCT_VARIATIONS = 3;

export function intervalDaysForStage(stage: number) {
  const clamped = Math.min(Math.max(stage, FIRST_STAGE), MAINTENANCE_STAGE);
  return REVIEW_INTERVAL_DAYS[clamped];
}

function addDays(from: Date, days: number) {
  const next = new Date(from);
  next.setDate(next.getDate() + days);
  return next;
}

export type TargetReviewState = {
  stage: number;
  streak: number;
  status: TargetStatus;
};

export type VariationCoverage = {
  /** Distinct questions under this Target that have ever been answered correctly. */
  distinctCorrect: number;
  /** Total questions currently attached to this Target. */
  total: number;
};

// Spec §6: mastery needs five consecutive Correct results, at least three distinct
// variations answered correctly (or all of them when fewer than three exist), and the
// Target must have reached the 30-day stage.
function meetsMastery(streak: number, stage: number, coverage: VariationCoverage) {
  const requiredVariations = Math.min(MASTERY_DISTINCT_VARIATIONS, Math.max(coverage.total, 1));
  return (
    streak >= MASTERY_STREAK &&
    stage >= MASTERY_STAGE &&
    coverage.distinctCorrect >= requiredVariations
  );
}

/**
 * Target-level scheduling (spec §5–6). Pure — the caller persists the result.
 *
 * NOTE — deliberate reading of an ambiguity in the spec: Almost is documented as "does not
 * advance the stage" while only Incorrect is documented as clearing the consecutive-correct
 * streak. This follows that wording literally: Almost *freezes* the streak rather than
 * clearing it, so C,C,A,C,C,C still reaches a streak of 5. If the intent was that an Almost
 * breaks the run toward mastery, change `streak` in the ALMOST branch to 0 — this is flagged
 * as an open question in PROJECT_PLAN.md.
 */
export function nextTargetState(
  current: TargetReviewState,
  result: AttemptResult,
  coverage: VariationCoverage,
  now: Date = new Date()
): TargetReviewState & { nextDueAt: Date } {
  if (result === AttemptResult.INCORRECT) {
    return {
      // Clears the streak and drops back to the first learning stage; historical counts
      // live on the Target/Question rows and are untouched here.
      stage: FIRST_STAGE,
      streak: 0,
      // A lapsed Mastered Target becomes Review, not Learning (spec §6).
      status:
        current.status === TargetStatus.MASTERED ? TargetStatus.REVIEW : TargetStatus.LEARNING,
      nextDueAt: addDays(now, 1),
    };
  }

  if (result === AttemptResult.ALMOST) {
    return {
      stage: current.stage === 0 ? FIRST_STAGE : current.stage,
      streak: current.streak,
      status: current.status === TargetStatus.NEW ? TargetStatus.LEARNING : current.status,
      nextDueAt: addDays(now, 1),
    };
  }

  const streak = current.streak + 1;
  const stage = Math.min(Math.max(current.stage, 0) + 1, MAINTENANCE_STAGE);

  if (meetsMastery(streak, stage, coverage)) {
    return {
      stage: MAINTENANCE_STAGE,
      streak,
      status: TargetStatus.MASTERED,
      nextDueAt: addDays(now, intervalDaysForStage(MAINTENANCE_STAGE)),
    };
  }

  return {
    stage,
    streak,
    // Stay in Review once a Target has lapsed from Mastered until it re-qualifies.
    status: current.status === TargetStatus.REVIEW ? TargetStatus.REVIEW : TargetStatus.LEARNING,
    nextDueAt: addDays(now, intervalDaysForStage(stage)),
  };
}

// --- Production grading (spec §4) -------------------------------------------------------

// Expansions with exactly one reading, applied during normalization.
const CONTRACTIONS: Array<[RegExp, string]> = [
  [/\bcan't\b/g, "cannot"],
  [/\bwon't\b/g, "will not"],
  // Matched with the preceding letter, not as /\bn't\b/: there is no word boundary before
  // the "n" of "doesn't", so that pattern fired on nothing and left every contraction but
  // can't and won't unexpanded — scoring a correct "she doesn't know" as a spelling slip.
  [/(\w)n't\b/g, "$1 not"],
  [/\b(i)'m\b/g, "$1 am"],
  [/\b(\w+)'re\b/g, "$1 are"],
  [/\b(\w+)'ve\b/g, "$1 have"],
  [/\b(\w+)'ll\b/g, "$1 will"],
];

// Expansions with more than one reading. "I'd gone" is "I had gone"; "I'd go" is "I would
// go" — and picking one silently fails every answer that meant the other, which is what
// collapsing `'d` to "would" used to do. Both readings become candidate forms instead.
const AMBIGUOUS_CONTRACTIONS: Array<[RegExp, string[]]> = [
  [/\b(\w+)'d\b/g, ["$1 would", "$1 had"]],
  [/\b(it|that|there|he|she|what|who)'s\b/g, ["$1 is", "$1 has"]],
];

const ARTICLES = new Set(["a", "an", "the"]);

/**
 * Normalize before comparison: capitalization, surrounding punctuation, repeated spaces,
 * dash variants, and unambiguous contractions (spec §4). Deliberately does NOT strip
 * interior punctuation that carries meaning.
 */
export function normalizeAnswer(input: string) {
  let text = input.toLowerCase().replace(/[‘’]/g, "'").replace(/[–—]/g, "-").trim();
  for (const [pattern, replacement] of CONTRACTIONS) {
    text = text.replace(pattern, replacement);
  }
  return text
    .replace(/^[\s"'“”(\[]+|[\s"'“”)\].,;:!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Every reading of one normalized string, once ambiguous contractions are expanded. */
function readingsOf(normalized: string) {
  let forms = [normalized];
  for (const [pattern, replacements] of AMBIGUOUS_CONTRACTIONS) {
    const next = new Set<string>();
    for (const form of forms) {
      // `replace` is used for the match test too: `test` on a /g regex carries lastIndex
      // between calls and would skip matches on every other form.
      const expansions = replacements.map((replacement) => form.replace(pattern, replacement));
      if (expansions.every((expansion) => expansion === form)) {
        next.add(form);
        continue;
      }
      for (const expansion of expansions) next.add(expansion);
    }
    forms = [...next];
  }
  return forms;
}

/** Every accepted form of a Production/Recognition answer: the canonical one plus alternates. */
export function acceptedForms(answer: string, acceptedAnswers: string[]) {
  const forms = new Set<string>();
  for (const candidate of [answer, ...acceptedAnswers]) {
    const normalized = normalizeAnswer(candidate);
    if (!normalized) continue;
    for (const reading of readingsOf(normalized)) forms.add(reading);
  }
  return [...forms];
}

function hasHanCharacter(text: string) {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0x3400 && code <= 0x9fff) return true;
    if (code >= 0xf900 && code <= 0xfaff) return true;
  }
  return false;
}

/** Chinese answers carry no spaces and their punctuation is decorative, so both go. */
function normalizeHan(text: string) {
  return text
    .replace(/[。，、；：！？「」『』（）〈〉《》【】…·～\s"'.,;:!?()[\]]/g, "")
    .toLowerCase();
}

/** Levenshtein distance, abandoned early once it cannot come in under `limit`. */
function editDistance(a: string, b: string, limit: number) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);

  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let rowBest = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      current.push(value);
      if (value < rowBest) rowBest = value;
    }
    if (rowBest > limit) return limit + 1;
    previous = current;
  }

  return previous[b.length];
}

/** One slip in a short answer, up to three in a long sentence. */
function slipAllowance(length: number) {
  if (length < 10) return 1;
  if (length < 25) return 2;
  return 3;
}

function contentWords(normalized: string) {
  return normalized
    .replace(/[.,;:!?"'()[\]]/g, "")
    .split(" ")
    .filter((word) => word && !ARTICLES.has(word));
}

export type TypedGrade = {
  result: AttemptResult;
  /** Why it landed short of Correct, for the UI to show. Null when there is nothing to add. */
  note: string | null;
};

/**
 * Deterministic grading for typed answers, with no model involved.
 *
 * **Correct stays exact** against an accepted form (spec §4): a looser rule would hand out
 * Correct to answers that dropped the Target, advance the Target a stage, and count toward
 * mastery. Everything below exact resolves to **Almost**, which is safe to be generous with
 * — Almost holds the stage rather than advancing it (see `nextTargetState`), so a wrong
 * guess here costs nothing but a day, where scoring the same answer Incorrect would reset a
 * 30-day Target to the bottom of the ladder.
 *
 * What it cannot judge is whether a freely-worded answer means the same thing; that needs
 * the semantic grader, or the learner's override, which always wins.
 */
export function gradeTypedAnswer(
  given: string,
  answer: string,
  acceptedAnswers: string[]
): TypedGrade {
  const forms = acceptedForms(answer, acceptedAnswers);

  // Recognition answers are Chinese. Judge them per character, never by edit distance:
  // one character is a whole morpheme, so a single substitution is a different meaning.
  if (hasHanCharacter(answer)) {
    const normalized = normalizeHan(given);
    if (!normalized) return { result: AttemptResult.INCORRECT, note: null };

    const hanForms = forms.map(normalizeHan).filter(Boolean);
    if (hanForms.includes(normalized)) return { result: AttemptResult.CORRECT, note: null };

    if (hanForms.some((form) => form.includes(normalized) || normalized.includes(form))) {
      return {
        result: AttemptResult.ALMOST,
        note: "Part of the meaning — compare it with the full answer.",
      };
    }

    return { result: AttemptResult.INCORRECT, note: null };
  }

  const normalized = normalizeAnswer(given);
  if (!normalized) return { result: AttemptResult.INCORRECT, note: null };
  const readings = readingsOf(normalized);

  if (readings.some((reading) => forms.includes(reading))) {
    return { result: AttemptResult.CORRECT, note: null };
  }

  // Article- and punctuation-only differences, reported as themselves rather than as
  // spelling, since that is what the learner needs to look at.
  const givenWords = readings.map((reading) => contentWords(reading).join(" "));
  if (forms.some((form) => givenWords.includes(contentWords(form).join(" ")))) {
    return {
      result: AttemptResult.ALMOST,
      note: "Only the articles or punctuation differ.",
    };
  }

  for (const form of forms) {
    const limit = slipAllowance(form.length);
    if (readings.some((reading) => editDistance(reading, form, limit) <= limit)) {
      return { result: AttemptResult.ALMOST, note: "A spelling slip — otherwise this matched." };
    }
  }

  return { result: AttemptResult.INCORRECT, note: null };
}

/** Choice questions grade purely on the stored Correct Option (spec §13). */
export function gradeChoiceAnswer(given: string, correctOption: string | null): AttemptResult {
  if (!correctOption) return AttemptResult.INCORRECT;
  return given.trim().toUpperCase() === correctOption.trim().toUpperCase()
    ? AttemptResult.CORRECT
    : AttemptResult.INCORRECT;
}

/**
 * Spec §4: a correct answer given after using a hint caps at Almost by default. Applied
 * after auto-grading and before any manual override, which always wins.
 */
export function applyHintPenalty(result: AttemptResult, hintUsed: boolean): AttemptResult {
  if (hintUsed && result === AttemptResult.CORRECT) return AttemptResult.ALMOST;
  return result;
}

// --- display helpers --------------------------------------------------------------------

const STATUS_LABELS: Record<TargetStatus, string> = {
  NEW: "New",
  LEARNING: "Learning",
  REVIEW: "Review",
  MASTERED: "Mastered",
};

const RESULT_LABELS: Record<AttemptResult, string> = {
  CORRECT: "Correct",
  ALMOST: "Almost",
  INCORRECT: "Incorrect",
};

export function getStatusLabel(status: TargetStatus) {
  return STATUS_LABELS[status];
}

export function getResultLabel(result: AttemptResult) {
  return RESULT_LABELS[result];
}

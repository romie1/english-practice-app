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

const CONTRACTIONS: Array<[RegExp, string]> = [
  [/\bcan't\b/g, "cannot"],
  [/\bwon't\b/g, "will not"],
  [/\bn't\b/g, " not"],
  [/\b(i)'m\b/g, "$1 am"],
  [/\b(\w+)'re\b/g, "$1 are"],
  [/\b(\w+)'ve\b/g, "$1 have"],
  [/\b(\w+)'ll\b/g, "$1 will"],
  [/\b(\w+)'d\b/g, "$1 would"],
  [/\b(it|that|there|he|she|what|who)'s\b/g, "$1 is"],
];

/**
 * Normalize before comparison: capitalization, surrounding punctuation, repeated spaces,
 * and common contraction variants (spec §4). Deliberately does NOT strip interior
 * punctuation that carries meaning.
 */
export function normalizeAnswer(input: string) {
  let text = input.toLowerCase().replace(/[‘’]/g, "'").trim();
  for (const [pattern, replacement] of CONTRACTIONS) {
    text = text.replace(pattern, replacement);
  }
  return text
    .replace(/^[\s"'“”(\[]+|[\s"'“”)\].,;:!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Every accepted form of a Production/Recognition answer: the canonical one plus alternates. */
export function acceptedForms(answer: string, acceptedAnswers: string[]) {
  return [answer, ...acceptedAnswers].map(normalizeAnswer).filter(Boolean);
}

/**
 * Deterministic grading for typed answers. Exact normalized match only — anything looser
 * (substring, fuzzy) silently accepts answers that drop the Target, which spec §4 forbids.
 * A near miss is expected to be resolved by the learner's manual override, or later by the
 * Phase 2 semantic grader.
 */
export function gradeTypedAnswer(
  given: string,
  answer: string,
  acceptedAnswers: string[]
): AttemptResult {
  const normalized = normalizeAnswer(given);
  if (!normalized) return AttemptResult.INCORRECT;
  return acceptedForms(answer, acceptedAnswers).includes(normalized)
    ? AttemptResult.CORRECT
    : AttemptResult.INCORRECT;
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

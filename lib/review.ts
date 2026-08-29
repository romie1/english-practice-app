import { Box } from "@/generated/prisma/enums";

const reviewBoxLabels: Record<Box, string> = {
  WEEKLY: "Weekly",
  REVIEW: "Review",
  MONTHLY: "Monthly",
  MASTERED: "Mastered",
};

export function getBoxDisplayLabel(box: Box) {
  return reviewBoxLabels[box];
}

// Sentences are graded objectively (typed/spoken answer vs. accepted translation), so once
// mastered they're fully archived and drop out of every session.
export function getSentenceQueue<T extends { box: Box }>(sentences: T[]) {
  return sentences.filter((sentence) => sentence.box !== Box.MASTERED);
}

// Vocabulary recall is self-assessed, a weaker signal than sentence grading, so "mastered"
// words stay in rotation as a monthly refresher instead of being archived outright.
export function getVocabQueue<T>(words: T[]) {
  return words;
}

const DUE_INTERVAL_DAYS: Record<Box, number> = {
  WEEKLY: 7,
  REVIEW: 14,
  MONTHLY: 30,
  MASTERED: 30,
};

// Box/leveling logic (see PROJECT_PLAN.md "Review logic"):
// wrong at any stage -> back to weekly; right once -> review (~2 weeks);
// right twice in a row -> monthly; right 3 months running -> mastered.
function boxForStreak(streak: number): Box {
  if (streak >= 5) return Box.MASTERED;
  if (streak >= 2) return Box.MONTHLY;
  if (streak >= 1) return Box.REVIEW;
  return Box.WEEKLY;
}

export function nextReviewState(
  current: { box: Box; streak: number },
  correct: boolean,
  now: Date = new Date()
): { box: Box; streak: number; nextDueAt: Date } {
  const streak = correct ? current.streak + 1 : 0;
  const box = correct ? boxForStreak(streak) : Box.WEEKLY;
  const nextDueAt = new Date(now);
  nextDueAt.setDate(nextDueAt.getDate() + DUE_INTERVAL_DAYS[box]);

  return { box, streak, nextDueAt };
}

export function normalizeAnswer(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isAcceptedTranslation(answer: string, expected: string[]) {
  const normalizedAnswer = normalizeAnswer(answer);

  if (!normalizedAnswer) {
    return false;
  }

  return expected.some((translation) => {
    const normalizedExpected = normalizeAnswer(translation);
    return (
      normalizedAnswer.includes(normalizedExpected) ||
      normalizedExpected.includes(normalizedAnswer)
    );
  });
}

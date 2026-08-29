import { reviewBoxLabels, type ReviewBox, type SentenceItem, type VocabWord } from "@/lib/mock-data";

// Sentences are graded objectively (typed/spoken answer vs. accepted translation), so once
// mastered they're fully archived and drop out of every session.
export function getSentenceQueue(sentences: SentenceItem[]) {
  return sentences.filter((sentence) => sentence.box !== "mastered");
}

// Vocabulary recall is self-assessed, a weaker signal than sentence grading, so "mastered"
// words stay in rotation as a monthly refresher instead of being archived outright.
export function getVocabQueue(words: VocabWord[]) {
  return words;
}

export function getBoxDisplayLabel(box: ReviewBox) {
  return reviewBoxLabels[box];
}

const DUE_INTERVAL_DAYS: Record<ReviewBox, number> = {
  weekly: 7,
  review: 14,
  monthly: 30,
  mastered: 30,
};

// Box/leveling logic (see PROJECT_PLAN.md "Review logic"):
// wrong at any stage -> back to weekly; right once -> review (~2 weeks);
// right twice in a row -> monthly; right 3 months running -> mastered.
function boxForStreak(streak: number): ReviewBox {
  if (streak >= 5) return "mastered";
  if (streak >= 2) return "monthly";
  if (streak >= 1) return "review";
  return "weekly";
}

export function nextReviewState(
  current: { box: ReviewBox; streak: number },
  correct: boolean,
  now: Date = new Date()
): { box: ReviewBox; streak: number; nextDue: string } {
  const streak = correct ? current.streak + 1 : 0;
  const box = correct ? boxForStreak(streak) : "weekly";
  const dueDate = new Date(now);
  dueDate.setDate(dueDate.getDate() + DUE_INTERVAL_DAYS[box]);

  return { box, streak, nextDue: dueDate.toISOString().slice(0, 10) };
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

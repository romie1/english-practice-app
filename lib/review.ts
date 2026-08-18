import { reviewBoxLabels, type ReviewBox, type SentenceItem, type VocabWord } from "@/lib/mock-data";

export function getSentenceQueue(sentences: SentenceItem[]) {
  return sentences.filter((sentence) => sentence.box !== "mastered");
}

export function getVocabQueue(words: VocabWord[]) {
  return words.filter((word) => word.box !== "mastered");
}

export function getBoxDisplayLabel(box: ReviewBox) {
  return reviewBoxLabels[box];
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

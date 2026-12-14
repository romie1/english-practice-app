import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { nextTargetState } from "@/lib/review";
import { AttemptResult } from "@/generated/prisma/enums";

const RESULT_FIELD: Record<AttemptResult, "correctCount" | "almostCount" | "incorrectCount"> = {
  CORRECT: "correctCount",
  ALMOST: "almostCount",
  INCORRECT: "incorrectCount",
};

export async function POST(request: Request) {
  const body = await request.json();
  const { questionId, result, answerGiven, hintUsed, overridden } = body;

  if (
    typeof questionId !== "string" ||
    !Object.values(AttemptResult).includes(result) ||
    typeof answerGiven !== "string"
  ) {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }

  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: { target: true },
  });
  if (!question) {
    return NextResponse.json({ error: "unknown question" }, { status: 404 });
  }

  const typedResult = result as AttemptResult;

  // Mastery needs to know how many distinct variations of this Target have ever been
  // answered correctly (spec §6). Derived rather than stored, so it can't drift.
  const [distinctCorrect, total] = await Promise.all([
    prisma.question.count({ where: { targetId: question.targetId, correctCount: { gt: 0 } } }),
    prisma.question.count({ where: { targetId: question.targetId } }),
  ]);

  // Count this attempt itself — it isn't written yet, and a first correct answer on this
  // variation should count toward the coverage requirement it just satisfied.
  const coverage = {
    distinctCorrect:
      typedResult === AttemptResult.CORRECT && question.correctCount === 0
        ? distinctCorrect + 1
        : distinctCorrect,
    total,
  };

  const next = nextTargetState(
    { stage: question.target.stage, streak: question.target.streak, status: question.target.status },
    typedResult,
    coverage
  );

  const now = new Date();

  const [, updatedQuestion, updatedTarget] = await prisma.$transaction([
    prisma.attempt.create({
      data: {
        questionId,
        targetId: question.targetId,
        result: typedResult,
        answerGiven,
        hintUsed: Boolean(hintUsed),
        overridden: Boolean(overridden),
      },
    }),
    prisma.question.update({
      where: { id: questionId },
      data: {
        timesShown: { increment: 1 },
        [RESULT_FIELD[typedResult]]: { increment: 1 },
        ...(hintUsed ? { hintUsedCount: { increment: 1 } } : {}),
        lastResult: typedResult,
        lastReviewedAt: now,
      },
    }),
    prisma.target.update({
      where: { id: question.targetId },
      data: {
        stage: next.stage,
        streak: next.streak,
        status: next.status,
        nextDueAt: next.nextDueAt,
        lastReviewedAt: now,
        [RESULT_FIELD[typedResult]]: { increment: 1 },
      },
    }),
  ]);

  return NextResponse.json({ question: updatedQuestion, target: updatedTarget });
}

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { nextReviewState } from "@/lib/review";
import { ExerciseType } from "@/generated/prisma/enums";

export async function POST(request: Request) {
  const body = await request.json();
  const { exerciseType, exerciseId, answerGiven, correct } = body;

  if (
    (exerciseType !== ExerciseType.SENTENCE && exerciseType !== ExerciseType.VOCAB_WORD) ||
    typeof exerciseId !== "string" ||
    typeof answerGiven !== "string" ||
    typeof correct !== "boolean"
  ) {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }

  // Single-profile app (see PROJECT_PLAN.md "Profile Model") — there is exactly one user
  // until Supabase Auth (build order step 10) replaces this with the real session user.
  const user = await prisma.user.findFirstOrThrow();

  if (exerciseType === ExerciseType.SENTENCE) {
    const current = await prisma.sentence.findUniqueOrThrow({ where: { id: exerciseId } });
    const { box, streak, nextDueAt } = nextReviewState(current, correct);

    const [, updated] = await prisma.$transaction([
      prisma.attempt.create({
        data: { userId: user.id, exerciseId, exerciseType, answerGiven, correct },
      }),
      prisma.sentence.update({
        where: { id: exerciseId },
        data: { box, streak, lastReviewedAt: new Date(), nextDueAt },
      }),
    ]);

    return NextResponse.json(updated);
  }

  const current = await prisma.vocabWord.findUniqueOrThrow({ where: { id: exerciseId } });
  const { box, streak, nextDueAt } = nextReviewState(current, correct);

  const [, updated] = await prisma.$transaction([
    prisma.attempt.create({
      data: { userId: user.id, exerciseId, exerciseType, answerGiven, correct },
    }),
    prisma.vocabWord.update({
      where: { id: exerciseId },
      data: { box, streak, lastReviewedAt: new Date(), nextDueAt },
    }),
  ]);

  return NextResponse.json(updated);
}

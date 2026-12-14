import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashQuestionContent, validateQuestionContent } from "@/lib/question-content";

export async function POST(request: Request) {
  const body = await request.json();
  const { content, errors } = validateQuestionContent(body);

  if (!content) {
    return NextResponse.json({ errors }, { status: 400 });
  }

  const existing = await prisma.question.findUnique({ where: { id: content.id } });
  if (existing) {
    return NextResponse.json(
      { errors: [{ field: "ID", message: `${content.id} already exists.` }] },
      { status: 409 }
    );
  }

  const contentHash = hashQuestionContent(content);

  // Upsert the Target so adding the second variation of an existing Target doesn't reset
  // its review state — `update` deliberately touches only the label/skill content fields.
  const question = await prisma.$transaction(async (tx) => {
    await tx.target.upsert({
      where: { id: content.targetId },
      update: { label: content.targetLabel, skill: content.skill },
      create: { id: content.targetId, label: content.targetLabel, skill: content.skill },
    });

    return tx.question.create({
      data: {
        id: content.id,
        targetId: content.targetId,
        type: content.type,
        prompt: content.prompt,
        answer: content.answer,
        acceptedAnswers: content.acceptedAnswers,
        choiceA: content.choiceA,
        choiceB: content.choiceB,
        choiceC: content.choiceC,
        choiceD: content.choiceD,
        correctOption: content.correctOption,
        hint: content.hint,
        explanation: content.explanation,
        noteTitle: content.noteTitle,
        noteUrl: content.noteUrl,
        relatedNoteTitle: content.relatedNoteTitle,
        relatedNoteUrl: content.relatedNoteUrl,
        dateAdded: content.dateAdded,
        contentHash,
      },
    });
  });

  return NextResponse.json(question, { status: 201 });
}

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { gradeAnswerWithAi, GraderUnavailableError } from "@/lib/ai-grade";
import { gradeTypedAnswer } from "@/lib/review";
import { QuestionType } from "@/generated/prisma/enums";

/**
 * Semantic grading for one typed answer (spec §2).
 *
 * The client sends a question id rather than the question content: the answer key is looked
 * up server-side, so a tampered payload can't talk the grader into a verdict, and the
 * request stays small.
 *
 * This endpoint never fails the session. If the grader is unconfigured or the API call
 * fails, it returns the deterministic exact-match result with `degraded: true` and the UI
 * tells the learner to grade it themselves — spec §5's manual override is always available.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const questionId = typeof body?.questionId === "string" ? body.questionId : null;
  const given = typeof body?.given === "string" ? body.given : null;

  if (!questionId || given === null) {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }

  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: { target: { select: { label: true } } },
  });

  if (!question) {
    return NextResponse.json({ error: "unknown question" }, { status: 404 });
  }

  // Choice questions grade on the stored option and never reach the model (spec §2).
  if (question.type === QuestionType.CHOICE) {
    return NextResponse.json({ error: "choice questions are graded locally" }, { status: 400 });
  }

  const fallback = gradeTypedAnswer(given, question.answer, question.acceptedAnswers);

  try {
    const grade = await gradeAnswerWithAi({
      type: question.type,
      targetLabel: question.target.label,
      prompt: question.prompt,
      answer: question.answer,
      acceptedAnswers: question.acceptedAnswers,
      given,
    });
    return NextResponse.json({ ...grade, degraded: false });
  } catch (error) {
    if (error instanceof GraderUnavailableError) {
      // Logged once per call rather than swallowed: an empty ANTHROPIC_API_KEY used to look
      // exactly like a working grader from the server's side.
      console.warn("Semantic grading is off (no Anthropic credentials) — grading locally.");
    } else {
      console.error("AI grading failed, falling back to local grading", error);
    }
    return NextResponse.json({
      result: fallback.result,
      reason: fallback.note ?? "",
      degraded: true,
    });
  }
}

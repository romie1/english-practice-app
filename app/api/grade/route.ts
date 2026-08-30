import { NextResponse } from "next/server";
import { gradeTranslation } from "@/lib/grade-translation";

export async function POST(request: Request) {
  const body = await request.json();
  const { mandarinText, acceptedTranslations, answer } = body;

  if (
    typeof mandarinText !== "string" ||
    !Array.isArray(acceptedTranslations) ||
    typeof answer !== "string"
  ) {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }

  try {
    const correct = await gradeTranslation(mandarinText, acceptedTranslations, answer);
    return NextResponse.json({ correct });
  } catch (error) {
    // No ANTHROPIC_API_KEY configured, or the API call failed — fall back to
    // the exact-match result already used by the caller instead of erroring the session.
    console.error("AI grading unavailable, falling back to exact match", error);
    return NextResponse.json({ correct: false, degraded: true });
  }
}

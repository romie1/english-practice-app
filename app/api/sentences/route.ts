import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCurrentUser } from "@/lib/current-user";
import { getSentenceQueue } from "@/lib/review";

export async function GET() {
  const sentences = await prisma.sentence.findMany({ orderBy: { createdAt: "asc" } });
  return NextResponse.json(getSentenceQueue(sentences));
}

export async function POST(request: Request) {
  const user = await requireCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const mandarinText = typeof body.mandarinText === "string" ? body.mandarinText.trim() : "";
  const translation = typeof body.translation === "string" ? body.translation.trim() : "";

  if (!mandarinText || !translation) {
    return NextResponse.json(
      { error: "mandarinText and translation are required" },
      { status: 400 }
    );
  }

  const sentence = await prisma.sentence.create({
    data: { mandarinText, acceptedTranslations: [translation] },
  });

  return NextResponse.json(sentence, { status: 201 });
}

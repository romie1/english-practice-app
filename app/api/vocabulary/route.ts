import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCurrentUser } from "@/lib/current-user";
import { getVocabQueue } from "@/lib/review";

export async function GET() {
  const words = await prisma.vocabWord.findMany({ orderBy: { createdAt: "asc" } });
  return NextResponse.json(getVocabQueue(words));
}

export async function POST(request: Request) {
  const user = await requireCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const word = typeof body.word === "string" ? body.word.trim() : "";
  const translation = typeof body.translation === "string" ? body.translation.trim() : "";
  const example = typeof body.example === "string" && body.example.trim() ? body.example.trim() : null;

  if (!word || !translation) {
    return NextResponse.json({ error: "word and translation are required" }, { status: 400 });
  }

  const vocabWord = await prisma.vocabWord.create({
    data: { word, translation, example },
  });

  return NextResponse.json(vocabWord, { status: 201 });
}

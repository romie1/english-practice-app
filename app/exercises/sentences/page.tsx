import { PageHero } from "@/components/site-shell";
import { prisma } from "@/lib/prisma";
import { getSentenceQueue } from "@/lib/review";
import { SentenceSession } from "./sentence-session";

// Prisma reads aren't a dynamic signal Next.js detects on its own, so without this the
// review queue gets frozen at build time instead of reflecting live box/streak state.
export const dynamic = "force-dynamic";

export default async function SentenceExercisesPage() {
  const sentences = await prisma.sentence.findMany({ orderBy: { createdAt: "asc" } });
  const queue = getSentenceQueue(sentences);

  return (
    <main className="space-y-6">
      <PageHero
        eyebrow="Sentence practice"
        title="Translate the Mandarin sentence into English."
        description="Type or speak your answer, then compare it against the accepted meaning and decide what to do next."
      />
      <SentenceSession initialDeck={queue} />
    </main>
  );
}

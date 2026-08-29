import { PageHero } from "@/components/site-shell";
import { prisma } from "@/lib/prisma";
import { getVocabQueue } from "@/lib/review";
import { VocabularySession } from "./vocabulary-session";

// Prisma reads aren't a dynamic signal Next.js detects on its own, so without this the
// review queue gets frozen at build time instead of reflecting live box/streak state.
export const dynamic = "force-dynamic";

export default async function VocabularyExercisesPage() {
  const words = await prisma.vocabWord.findMany({ orderBy: { createdAt: "asc" } });
  const queue = getVocabQueue(words);

  return (
    <main className="space-y-6">
      <PageHero
        eyebrow="Vocabulary practice"
        title="Recall the word, then tell us if it stuck."
        description="See the English word and try to recall its meaning before deciding. Words you don't remember come back around for more practice."
      />
      <VocabularySession initialDeck={queue} />
    </main>
  );
}

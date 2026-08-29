import { Button, Card, FeedbackBanner, PageHero, ProgressBar } from "@/components/site-shell";
import { prisma } from "@/lib/prisma";
import { Box } from "@/generated/prisma/enums";

// Prisma reads aren't a dynamic signal Next.js detects on its own (unlike `fetch`/cookies/headers),
// so without this the page gets prerendered once at build time with stale data baked in.
export const dynamic = "force-dynamic";

function graduatedPercent(items: { box: Box }[]) {
  if (items.length === 0) return 0;
  const graduated = items.filter((item) => item.box !== Box.WEEKLY).length;
  return (graduated / items.length) * 100;
}

export default async function Home() {
  const [sentences, words] = await Promise.all([
    prisma.sentence.findMany({ select: { box: true } }),
    prisma.vocabWord.findMany({ select: { box: true } }),
  ]);

  const sentenceProgress = graduatedPercent(sentences);
  const vocabProgress = graduatedPercent(words);

  return (
    <main className="space-y-8">
      <PageHero
        eyebrow="English practice"
        title="Build confidence through translation, recall, and review."
        description="A personal study app for turning Mandarin lessons into English fluency with weekly review cycles, spaced repetition, and quick progress tracking."
      />

      <div className="grid gap-6 md:grid-cols-3">
        <Card
          title="Sentence translation"
          description="Translate teacher sentences from Mandarin into natural English and check meaning, not just exact wording."
        >
          <Button href="/exercises/sentences" variant="primary" className="mt-4">
            Start sentence review
          </Button>
        </Card>

        <Card
          title="Vocabulary recall"
          description="See the English word, recall the meaning, reveal the answer, and decide whether it stays in the stack."
        >
          <Button href="/exercises/vocabulary" variant="accent" className="mt-4">
            Practice vocabulary
          </Button>
        </Card>

        <Card
          title="Add content"
          description="Capture lessons immediately after class and push fresh sentences and words into the review queues."
        >
          <Button href="/add" variant="outline" className="mt-4">
            Add new lesson items
          </Button>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
        <Card title="Current study rhythm" description="Share of each stack that has graduated out of the weekly box.">
          <div className="space-y-5 pt-2">
            <ProgressBar value={sentenceProgress} label="Sentence queue" />
            <ProgressBar value={vocabProgress} label="Vocabulary queue" />
          </div>
        </Card>

        <Card title="Progress philosophy" description="Review often enough to keep the material fresh without overwhelming the session.">
          <div className="space-y-4">
            <FeedbackBanner
              tone="success"
              title="Weekly cycle"
              message="New or weak items stay in the active weekly stack."
            />
            <FeedbackBanner
              tone="neutral"
              title="Review cadence"
              message="Two-week review and monthly refreshers keep material stable."
            />
          </div>
        </Card>
      </div>
    </main>
  );
}

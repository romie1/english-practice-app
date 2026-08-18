import Link from "next/link";
import { Card, FeedbackBanner, PageHero, ProgressBar } from "@/components/site-shell";
import { sentenceDeck, vocabDeck } from "@/lib/mock-data";

export default function Home() {
  const sentenceProgress = Math.min((sentenceDeck.length / 5) * 100, 100);
  const vocabProgress = Math.min((vocabDeck.length / 5) * 100, 100);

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
          <Link
            href="/exercises/sentences"
            className="mt-4 inline-flex rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            Start sentence review
          </Link>
        </Card>

        <Card
          title="Vocabulary recall"
          description="See the English word, recall the meaning, reveal the answer, and decide whether it stays in the stack."
        >
          <Link
            href="/exercises/vocabulary"
            className="mt-4 inline-flex rounded-full bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
          >
            Practice vocabulary
          </Link>
        </Card>

        <Card
          title="Add content"
          description="Capture lessons immediately after class and push fresh sentences and words into the review queues."
        >
          <Link
            href="/add"
            className="mt-4 inline-flex rounded-full border border-slate-700 px-4 py-2 text-sm font-semibold text-white transition hover:border-slate-500 hover:bg-slate-800"
          >
            Add new lesson items
          </Link>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
        <Card title="Current study rhythm" description="A simple overview of the weekly and monthly review flow.">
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

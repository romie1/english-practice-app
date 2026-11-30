import { Button, Card, PageHero } from "@/components/site-shell";
import { prisma } from "@/lib/prisma";
import { TargetStatus } from "@/generated/prisma/enums";

// Prisma reads aren't a dynamic signal Next.js detects on its own (unlike fetch/cookies),
// so without this the page gets prerendered at build time with stale counts baked in.
export const dynamic = "force-dynamic";

export default async function Home() {
  const now = new Date();

  const [targets, questions, due, mastered] = await Promise.all([
    prisma.target.count(),
    prisma.question.count(),
    prisma.target.count({
      where: { nextDueAt: { lte: now }, status: { not: TargetStatus.NEW } },
    }),
    prisma.target.count({ where: { status: TargetStatus.MASTERED } }),
  ]);

  const isEmpty = questions === 0;

  return (
    <main className="space-y-8">
      <PageHero
        eyebrow="English practice"
        title="Retrieval practice, built on your Notion exam bank."
        description="Targets group question variations; scheduling and mastery track the Target while every attempt is logged per question."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Targets", value: targets },
          { label: "Questions", value: questions },
          { label: "Due now", value: due },
          { label: "Mastered", value: mastered },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-gunmetal-800 bg-gunmetal-900/70 p-5"
          >
            <p className="text-3xl font-bold tabular-nums text-white">{stat.value}</p>
            <p className="mt-1 text-xs uppercase tracking-[0.15em] text-gunmetal-400">{stat.label}</p>
          </div>
        ))}
      </div>

      {isEmpty ? (
        <Card
          title="No questions yet"
          description="Import a CSV export of the exam bank, load an .xlsx workbook, or add a single question by hand to get started."
        >
          <Button href="/add" className="mt-4">
            Add a question
          </Button>
        </Card>
      ) : (
        <Card
          title="Practice modes are next"
          description="Due Review, Recent Mistakes, By Date Added, Random, By Target and Browse are the next phase of the rebuild. The data model and review engine behind them are in place."
        >
          <Button href="/add" variant="outline" className="mt-4">
            Add a question
          </Button>
        </Card>
      )}
    </main>
  );
}

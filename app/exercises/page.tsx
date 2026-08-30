import Link from "next/link";
import { Card, PageHero } from "@/components/site-shell";
import { getModeCounts } from "@/lib/queue";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function ExercisesPage() {
  const [counts, targets] = await Promise.all([
    getModeCounts(),
    prisma.target.findMany({
      select: { id: true, label: true, _count: { select: { questions: true } } },
      orderBy: { id: "asc" },
    }),
  ]);

  const modes = [
    {
      href: "/exercises/practice?mode=due",
      title: "Due review",
      text: "Targets scheduled for today, plus anything never studied.",
      count: `${counts.due} target${counts.due === 1 ? "" : "s"} ready`,
      enabled: counts.due > 0,
    },
    {
      href: "/exercises/practice?mode=mistakes",
      title: "Recent mistakes",
      text: "Individual questions you last got wrong or almost right.",
      count: `${counts.mistakes} question${counts.mistakes === 1 ? "" : "s"}`,
      enabled: counts.mistakes > 0,
    },
    {
      href: "/exercises/practice?mode=random",
      title: "Random",
      text: "A shuffled set drawn from the whole bank, order randomized each session.",
      count: `${counts.total} in the bank`,
      enabled: counts.total > 0,
    },
  ];

  return (
    <main className="space-y-8">
      <PageHero
        eyebrow="Exercises"
        title="Choose how you want to practise."
        description="Due review and mastery track the Target; recent mistakes track individual questions."
      />

      {counts.total === 0 ? (
        <Card
          title="The bank is empty"
          description="Import the exam bank from a spreadsheet, or add a question by hand, and the practice modes will open up."
        >
          <Link
            href="/import"
            className="mt-4 inline-flex rounded-full bg-ice-400 px-4 py-2 text-sm font-semibold text-gunmetal-950 hover:bg-ice-300"
          >
            Import a file
          </Link>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          {modes.map((mode) =>
            mode.enabled ? (
              <Link key={mode.href} href={mode.href} className="block h-full">
                <Card title={mode.title} description={mode.text}>
                  <span className="mt-4 inline-flex rounded-full border border-ice-400/40 bg-ice-400/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.15em] text-ice-300">
                    {mode.count}
                  </span>
                </Card>
              </Link>
            ) : (
              <div key={mode.href} className="h-full opacity-55">
                <Card title={mode.title} description={mode.text}>
                  <span className="mt-4 inline-flex rounded-full border border-gunmetal-700 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.15em] text-gunmetal-500">
                    Nothing waiting
                  </span>
                </Card>
              </div>
            )
          )}
        </div>
      )}

      {targets.length > 0 ? (
        <Card title="By target" description="Focus on one knowledge point and cycle its variations.">
          <div className="mt-4 flex flex-wrap gap-2">
            {targets.map((target) => (
              <Link
                key={target.id}
                href={`/exercises/practice?mode=target&option=${encodeURIComponent(target.id)}`}
                className="rounded-full border border-gunmetal-700 px-3 py-1.5 text-sm text-gunmetal-200 transition hover:border-ice-400/50 hover:text-white"
              >
                <span className="font-mono text-xs text-gunmetal-400">{target.id}</span>{" "}
                {target.label}{" "}
                <span className="text-gunmetal-500">({target._count.questions})</span>
              </Link>
            ))}
          </div>
        </Card>
      ) : null}
    </main>
  );
}

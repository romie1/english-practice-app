import Link from "next/link";
import { Card, PageHero } from "@/components/site-shell";
import { FilterBar, SKILL_LABELS } from "@/components/filter-bar";
import { getDateAddedBuckets, getModeCounts, getTargetOptions } from "@/lib/queue";
import { parseFilters, withFilters } from "@/lib/filters";
import { getStatusLabel } from "@/lib/review";

export const dynamic = "force-dynamic";

/** Every count and list on this page respects the active filters, so the numbers never lie. */
export default async function ExercisesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const filters = parseFilters(await searchParams);

  const [counts, targets, days] = await Promise.all([
    getModeCounts(filters),
    getTargetOptions(),
    getDateAddedBuckets(filters),
  ]);

  const modes = [
    {
      href: withFilters("/exercises/practice?mode=due", filters),
      title: "Due review",
      text: "Targets scheduled for today, plus anything never studied.",
      count: `${counts.due} target${counts.due === 1 ? "" : "s"} ready`,
      enabled: counts.due > 0,
    },
    {
      href: withFilters("/exercises/practice?mode=mistakes", filters),
      title: "Recent mistakes",
      text: "Individual questions you last got wrong or almost right.",
      count: `${counts.mistakes} question${counts.mistakes === 1 ? "" : "s"}`,
      enabled: counts.mistakes > 0,
    },
    {
      href: withFilters("/exercises/practice?mode=random", filters),
      title: "Random",
      text: "A shuffled set drawn from the whole bank, order randomized each session.",
      count: `${counts.total} in the bank`,
      enabled: counts.total > 0,
    },
    {
      href: withFilters("/exercises/browse", filters),
      title: "Browse / self-test",
      text: "Read down the list at your own pace; answers stay hidden until you reveal them.",
      count: `${counts.total} to skim`,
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

      <FilterBar
        filters={filters}
        targets={targets.map((target) => ({ id: target.id, label: target.label }))}
      />

      {counts.total === 0 ? (
        <Card
          title="Nothing matches"
          description="Either the bank is empty, or the filters above rule everything out. Import the exam bank from a spreadsheet, or add a question by hand."
        >
          <Link
            href="/import"
            className="mt-4 inline-flex rounded-full bg-ice-400 px-4 py-2 text-sm font-semibold text-gunmetal-950 hover:bg-ice-300"
          >
            Import a file
          </Link>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {modes.map((mode) =>
            mode.enabled ? (
              <Link key={mode.title} href={mode.href} className="block h-full">
                <Card title={mode.title} description={mode.text}>
                  <span className="mt-4 inline-flex rounded-full border border-ice-400/40 bg-ice-400/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.15em] text-ice-300">
                    {mode.count}
                  </span>
                </Card>
              </Link>
            ) : (
              <div key={mode.title} className="h-full opacity-55">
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

      {days.length > 0 ? (
        <Card
          title="By date added"
          description="Practise a single day's intake — useful straight after a sync or an import."
        >
          <div className="mt-4 flex flex-wrap gap-2">
            {days.map((day) => (
              <Link
                key={day.date}
                href={withFilters(
                  `/exercises/practice?mode=date&option=${day.date}`,
                  filters
                )}
                className="rounded-full border border-gunmetal-700 px-3 py-1.5 text-sm text-gunmetal-200 transition hover:border-ice-400/50 hover:text-white"
              >
                {day.date} <span className="text-gunmetal-500">({day.count})</span>
              </Link>
            ))}
          </div>
        </Card>
      ) : null}

      {targets.length > 0 ? (
        <Card title="By target" description="Focus on one knowledge point and cycle its variations.">
          <div className="mt-4 flex flex-wrap gap-2">
            {targets.map((target) => (
              <Link
                key={target.id}
                href={withFilters(
                  `/exercises/practice?mode=target&option=${encodeURIComponent(target.id)}`,
                  filters
                )}
                className="rounded-full border border-gunmetal-700 px-3 py-1.5 text-sm text-gunmetal-200 transition hover:border-ice-400/50 hover:text-white"
                title={`${SKILL_LABELS[target.skill]} · ${getStatusLabel(target.status)}`}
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

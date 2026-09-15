import Link from "next/link";
import { Button, Card } from "@/components/site-shell";
import { FilterSummary } from "@/components/filter-bar";
import { getQueue, MODE_LABELS } from "@/lib/queue";
import { parseFilters } from "@/lib/filters";
import { BrowseList } from "./browse-list";

export const dynamic = "force-dynamic";

export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const filters = parseFilters(await searchParams);
  const questions = await getQueue("browse", undefined, filters);
  const meta = MODE_LABELS.browse;

  return (
    <main className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-ice-400">Practice</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">{meta.title}</h1>
          <p className="mt-1 text-sm text-gunmetal-300">{meta.description}</p>
        </div>
        <Link
          href="/exercises"
          className="text-sm text-gunmetal-400 underline-offset-4 hover:text-white hover:underline"
        >
          Back to exercises
        </Link>
      </div>

      <FilterSummary filters={filters} />

      {questions.length === 0 ? (
        <Card
          title="Nothing to browse"
          description="Either the bank is empty, or nothing matches the current filters."
        >
          <Button href="/exercises" variant="outline" className="mt-4">
            Back to exercises
          </Button>
        </Card>
      ) : (
        <>
          <p className="text-sm text-gunmetal-400">
            {questions.length} question{questions.length === 1 ? "" : "s"}, newest first.
            Nothing you do here is recorded — it is reading, not review.
          </p>
          <BrowseList questions={questions} />
        </>
      )}
    </main>
  );
}

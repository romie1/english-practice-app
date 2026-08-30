import Link from "next/link";
import { Button, Card, PageHero } from "@/components/site-shell";
import { getQueue, MODE_LABELS, PRACTICE_MODES, type PracticeMode } from "@/lib/queue";
import { PracticeSession } from "./practice-session";

export const dynamic = "force-dynamic";

export default async function PracticePage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; option?: string }>;
}) {
  const params = await searchParams;
  const mode = (PRACTICE_MODES as readonly string[]).includes(params.mode ?? "")
    ? (params.mode as PracticeMode)
    : "random";

  const queue = await getQueue(mode, params.option);
  const meta = MODE_LABELS[mode];

  if (queue.length === 0) {
    return (
      <main className="space-y-6">
        <PageHero eyebrow="Practice" title={meta.title} description={meta.description} />
        <Card
          title="Nothing to practise here"
          description="Either everything in this mode is up to date, or the bank has no matching questions yet."
        >
          <Button href="/exercises" variant="outline" className="mt-4">
            Back to exercises
          </Button>
        </Card>
      </main>
    );
  }

  return (
    <main className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-ice-400">Practice</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">{meta.title}</h1>
          <p className="mt-1 text-sm text-gunmetal-300">{meta.description}</p>
        </div>
        <Link href="/exercises" className="text-sm text-gunmetal-400 underline-offset-4 hover:text-white hover:underline">
          End session
        </Link>
      </div>

      <PracticeSession queue={queue} />
    </main>
  );
}

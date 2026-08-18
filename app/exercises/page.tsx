import Link from "next/link";
import { Card, PageHero } from "@/components/site-shell";

const exerciseLinks = [
  {
    href: "/exercises/sentences",
    title: "Sentence translation",
    text: "Translate Mandarin sentences into natural English and review semantic accuracy.",
  },
  {
    href: "/exercises/vocabulary",
    title: "Vocabulary practice",
    text: "Check recall, reveal the answer, and decide whether the word belongs in your active stack.",
  },
  {
    href: "/add",
    title: "Add content",
    text: "Quickly log lesson sentences and new vocabulary right after study time.",
  },
];

export default function ExercisesPage() {
  return (
    <main>
      <PageHero
        eyebrow="Exercises"
        title="Choose your next practice session."
        description="Keep each session focused: sentence translation, vocabulary recall, or adding fresh content from the lesson you just studied."
      />

      <div className="grid gap-6 md:grid-cols-3">
        {exerciseLinks.map((item) => (
          <Link key={item.href} href={item.href} className="block h-full">
            <Card title={item.title} description={item.text}>
              <span className="mt-4 inline-flex rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">
                Open
              </span>
            </Card>
          </Link>
        ))}
      </div>
    </main>
  );
}

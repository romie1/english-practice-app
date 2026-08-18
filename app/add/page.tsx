import { Card, PageHero } from "@/components/site-shell";

export default function AddContentPage() {
  return (
    <main>
      <PageHero
        eyebrow="Add content"
        title="Capture fresh study material right after class."
        description="Log a Mandarin sentence with the accepted English meaning or a new vocab word with translation and example context."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Add a sentence" description="Store one lesson sentence and its accepted English meaning.">
          <form className="mt-4 space-y-4">
            <textarea
              className="min-h-28 w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3 text-sm text-white placeholder:text-slate-500"
              placeholder="Mandarin sentence..."
            />
            <textarea
              className="min-h-28 w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3 text-sm text-white placeholder:text-slate-500"
              placeholder="Accepted English translation..."
            />
            <button className="rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400">
              Save sentence
            </button>
          </form>
        </Card>

        <Card title="Add a vocabulary word" description="Save the word, translation, and optional example sentence.">
          <form className="mt-4 space-y-4">
            <input
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3 text-sm text-white placeholder:text-slate-500"
              placeholder="English word..."
            />
            <input
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3 text-sm text-white placeholder:text-slate-500"
              placeholder="Translation..."
            />
            <textarea
              className="min-h-24 w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3 text-sm text-white placeholder:text-slate-500"
              placeholder="Example sentence (optional)..."
            />
            <button className="rounded-full bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400">
              Save word
            </button>
          </form>
        </Card>
      </div>
    </main>
  );
}

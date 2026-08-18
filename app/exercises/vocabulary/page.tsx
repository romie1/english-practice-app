"use client";

import { useState } from "react";
import { Card, FeedbackBanner, PageHero } from "@/components/site-shell";
import { vocabDeck } from "@/lib/mock-data";

const COMPLIMENTS = [
  "Nice recall!",
  "You're getting the hang of this.",
  "Great memory!",
  "Keep that momentum going.",
];

type Result = "remember" | "dont-remember" | null;

export default function VocabularyExercisesPage() {
  const [queue, setQueue] = useState(() => vocabDeck.map((_, i) => i));
  const [result, setResult] = useState<Result>(null);
  const [compliment, setCompliment] = useState(COMPLIMENTS[0]);

  const current = queue.length > 0 ? vocabDeck[queue[0]] : null;

  function handleDontRemember() {
    setResult("dont-remember");
  }

  function handleRemember() {
    setCompliment(COMPLIMENTS[Math.floor(Math.random() * COMPLIMENTS.length)]);
    setResult("remember");
  }

  function handleNextWord() {
    setQueue((prev) => {
      const [head, ...rest] = prev;
      return result === "dont-remember" ? [...rest, head] : rest;
    });
    setResult(null);
  }

  function handleRestart() {
    setQueue(vocabDeck.map((_, i) => i));
    setResult(null);
  }

  return (
    <main className="space-y-6">
      <PageHero
        eyebrow="Vocabulary practice"
        title="Recall the word, then tell us if it stuck."
        description="See the English word and try to recall its meaning before deciding. Words you don't remember come back around for more practice."
      />

      {!current ? (
        <Card title="All done" description="You've marked every word in this session as remembered.">
          <button
            onClick={handleRestart}
            className="mt-4 inline-flex rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            Restart session
          </button>
        </Card>
      ) : (
        <Card
          title="Current card"
          description={`${queue.length} word${queue.length === 1 ? "" : "s"} left in this session`}
        >
          <div className="mt-6 space-y-6">
            <div className="rounded-2xl border border-slate-700 bg-slate-950/60 p-5">
              <p className="text-xs uppercase tracking-[0.25em] text-slate-400">English word</p>
              <p className="mt-3 text-3xl font-bold text-white">{current.english}</p>
            </div>

            {result === null ? (
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={handleRemember}
                  className="inline-flex rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
                >
                  I remember
                </button>
                <button
                  onClick={handleDontRemember}
                  className="inline-flex rounded-full border border-slate-700 px-4 py-2 text-sm font-semibold text-white transition hover:border-slate-500 hover:bg-slate-800"
                >
                  I don&apos;t remember
                </button>
              </div>
            ) : (
              <>
                {result === "remember" ? (
                  <>
                    <FeedbackBanner tone="success" title="Correct!" message={compliment} />
                    <div className="rounded-2xl border border-slate-700 bg-slate-900/70 p-5">
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Example sentence</p>
                      <p className="mt-3 text-lg text-slate-200">{current.example}</p>
                    </div>
                  </>
                ) : (
                  <FeedbackBanner
                    tone="warning"
                    title="Correct translation"
                    message={`${current.translation} — this word will come back later in the session.`}
                  />
                )}

                <button
                  onClick={handleNextWord}
                  className="inline-flex rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
                >
                  Next word
                </button>
              </>
            )}
          </div>
        </Card>
      )}
    </main>
  );
}

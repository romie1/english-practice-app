"use client";

import { useState } from "react";
import { Card, FeedbackBanner, PageHero } from "@/components/site-shell";
import { sentenceDeck } from "@/lib/mock-data";
import { isAcceptedTranslation } from "@/lib/review";

const ENCOURAGEMENTS = [
  "That's correct! Nice work.",
  "That's correct! You're getting the hang of this.",
  "That's correct! Keep that momentum going.",
  "That's correct! Great translation.",
];

const MAX_ATTEMPTS = 3;

type Result = "correct" | "retry" | "revealed" | null;

export default function SentenceExercisesPage() {
  const [queue, setQueue] = useState(() => sentenceDeck.map((_, i) => i));
  const [answer, setAnswer] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [result, setResult] = useState<Result>(null);
  const [encouragement, setEncouragement] = useState(ENCOURAGEMENTS[0]);

  const current = queue.length > 0 ? sentenceDeck[queue[0]] : null;
  const attemptsLeft = MAX_ATTEMPTS - attempts;

  function handleSubmit() {
    if (!current) return;
    const correct = isAcceptedTranslation(answer, current.acceptedTranslations);

    if (correct) {
      setResult("correct");
      setEncouragement(ENCOURAGEMENTS[Math.floor(Math.random() * ENCOURAGEMENTS.length)]);
      return;
    }

    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);

    if (nextAttempts >= MAX_ATTEMPTS) {
      setResult("revealed");
    } else {
      setResult("retry");
      setAnswer("");
    }
  }

  function handleNextCard() {
    setQueue((prev) => {
      const [current, ...rest] = prev;
      return result === "revealed" ? [...rest, current] : rest;
    });
    setAnswer("");
    setAttempts(0);
    setResult(null);
  }

  function handleRestart() {
    setQueue(sentenceDeck.map((_, i) => i));
    setAnswer("");
    setAttempts(0);
    setResult(null);
  }

  return (
    <main className="space-y-6">
      <PageHero
        eyebrow="Sentence practice"
        title="Translate the Mandarin sentence into English."
        description="Type or speak your answer, then compare it against the accepted meaning and decide what to do next."
      />

      {!current ? (
        <Card title="All done" description="You've been through every sentence in this session.">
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
          description={`${queue.length} sentence${queue.length === 1 ? "" : "s"} left in this session · attempt ${Math.min(attempts + 1, MAX_ATTEMPTS)} of ${MAX_ATTEMPTS}`}
        >
          <div className="mt-6 space-y-6">
            <div className="rounded-2xl border border-slate-700 bg-slate-950/60 p-5">
              <p className="text-xs uppercase tracking-[0.25em] text-slate-400">Mandarin</p>
              <p className="mt-3 text-2xl font-semibold text-white">{current.mandarin}</p>
            </div>

            <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/60 p-5">
              <label className="block text-xs uppercase tracking-[0.2em] text-slate-400">Your translation</label>
              <textarea
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                disabled={result === "correct" || result === "revealed"}
                className="mt-3 min-h-32 w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3 text-base text-white outline-none ring-0 placeholder:text-slate-500 disabled:opacity-60"
                placeholder="Type your English translation..."
              />
              <div className="mt-4 flex flex-wrap gap-3">
                {result === null || result === "retry" ? (
                  <button
                    onClick={handleSubmit}
                    disabled={!answer.trim()}
                    className="inline-flex rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Check answer
                  </button>
                ) : (
                  <button
                    onClick={handleNextCard}
                    className="inline-flex rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
                  >
                    {queue.length === 1 ? "Finish session" : "Next sentence"}
                  </button>
                )}
              </div>
            </div>

            {result === "correct" ? (
              <FeedbackBanner tone="success" title="Correct!" message={encouragement} />
            ) : null}

            {result === "retry" ? (
              <FeedbackBanner
                tone="warning"
                title="Not quite"
                message={`${attemptsLeft} ${attemptsLeft === 1 ? "try" : "tries"} left before the answer is revealed.`}
              />
            ) : null}

            {result === "revealed" ? (
              <FeedbackBanner
                tone="warning"
                title={`Out of tries (${MAX_ATTEMPTS}/${MAX_ATTEMPTS})`}
                message={`The accepted translation is: "${current.acceptedTranslations[0]}". This sentence will come back later in the session.`}
              />
            ) : null}
          </div>
        </Card>
      )}
    </main>
  );
}

"use client";

import { useState } from "react";
import { Button, Card, FeedbackBanner } from "@/components/site-shell";
import { getBoxDisplayLabel, nextReviewState } from "@/lib/review";
import type { VocabWord } from "@/generated/prisma/client";

const COMPLIMENTS = [
  "Nice recall!",
  "You're getting the hang of this.",
  "Great memory!",
  "Keep that momentum going.",
];

type Result = "remember" | "dont-remember" | null;

function saveProgress(exerciseId: string, answerGiven: string, correct: boolean) {
  fetch("/api/progress", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ exerciseType: "VOCAB_WORD", exerciseId, answerGiven, correct }),
  }).catch((error) => console.error("Failed to save progress", error));
}

export function VocabularySession({ initialDeck }: { initialDeck: VocabWord[] }) {
  const [deck, setDeck] = useState(() => initialDeck.map((item) => ({ ...item })));
  const [queue, setQueue] = useState(() => initialDeck.map((_, i) => i));
  const [result, setResult] = useState<Result>(null);
  const [compliment, setCompliment] = useState(COMPLIMENTS[0]);

  const currentIndex = queue.length > 0 ? queue[0] : null;
  const current = currentIndex !== null ? deck[currentIndex] : null;

  function applyReviewResult(index: number, correct: boolean) {
    const item = deck[index];
    const updated = { ...item, ...nextReviewState(item, correct) };
    setDeck((prev) => {
      const next = [...prev];
      next[index] = updated;
      return next;
    });
    saveProgress(item.id, correct ? "remembered" : "did not remember", correct);
  }

  function handleDontRemember() {
    if (currentIndex === null) return;
    applyReviewResult(currentIndex, false);
    setResult("dont-remember");
  }

  function handleRemember() {
    if (currentIndex === null) return;
    applyReviewResult(currentIndex, true);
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
    setDeck(initialDeck.map((item) => ({ ...item })));
    setQueue(initialDeck.map((_, i) => i));
    setResult(null);
  }

  if (!current) {
    return (
      <Card title="All done" description="You've marked every word in this session as remembered.">
        <Button onClick={handleRestart} className="mt-4">
          Restart session
        </Button>
      </Card>
    );
  }

  return (
    <Card
      title="Current card"
      description={`${queue.length} word${queue.length === 1 ? "" : "s"} left in this session · ${getBoxDisplayLabel(current.box)} box`}
    >
      <div className="mt-6 space-y-6">
        <div className="rounded-2xl border border-slate-700 bg-slate-950/60 p-5">
          <p className="text-xs uppercase tracking-[0.25em] text-slate-400">English word</p>
          <p className="mt-3 text-3xl font-bold text-white">{current.word}</p>
        </div>

        {result === null ? (
          <div className="flex flex-wrap gap-3">
            <Button onClick={handleRemember}>I remember</Button>
            <Button variant="outline" onClick={handleDontRemember}>
              I don&apos;t remember
            </Button>
          </div>
        ) : (
          <>
            {result === "remember" ? (
              <>
                <FeedbackBanner
                  tone="success"
                  title="Correct!"
                  message={`${compliment} Moved to the ${getBoxDisplayLabel(current.box)} box.`}
                />
                {current.example ? (
                  <div className="rounded-2xl border border-slate-700 bg-slate-900/70 p-5">
                    <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Example sentence</p>
                    <p className="mt-3 text-lg text-slate-200">{current.example}</p>
                  </div>
                ) : null}
              </>
            ) : (
              <FeedbackBanner
                tone="error"
                title="Correct translation"
                message={`${current.translation} — back to the weekly box. This word will come back later in the session.`}
              />
            )}

            <Button onClick={handleNextWord}>Next word</Button>
          </>
        )}
      </div>
    </Card>
  );
}

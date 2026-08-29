"use client";

import { useState } from "react";
import { Button, Card, FeedbackBanner, Input } from "@/components/site-shell";
import { getBoxDisplayLabel, isAcceptedTranslation, nextReviewState } from "@/lib/review";
import type { Sentence } from "@/generated/prisma/client";

const ENCOURAGEMENTS = [
  "That's correct! Nice work.",
  "That's correct! You're getting the hang of this.",
  "That's correct! Keep that momentum going.",
  "That's correct! Great translation.",
];

const MAX_ATTEMPTS = 3;

type Result = "correct" | "retry" | "revealed" | null;

function saveProgress(exerciseId: string, answerGiven: string, correct: boolean) {
  fetch("/api/progress", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ exerciseType: "SENTENCE", exerciseId, answerGiven, correct }),
  }).catch((error) => console.error("Failed to save progress", error));
}

export function SentenceSession({ initialDeck }: { initialDeck: Sentence[] }) {
  const [deck, setDeck] = useState(() => initialDeck.map((item) => ({ ...item })));
  const [queue, setQueue] = useState(() => initialDeck.map((_, i) => i));
  const [answer, setAnswer] = useState("");
  const [attempts, setAttempts] = useState(0);
  const [result, setResult] = useState<Result>(null);
  const [encouragement, setEncouragement] = useState(ENCOURAGEMENTS[0]);

  const currentIndex = queue.length > 0 ? queue[0] : null;
  const current = currentIndex !== null ? deck[currentIndex] : null;
  const attemptsLeft = MAX_ATTEMPTS - attempts;

  function applyReviewResult(index: number, correct: boolean, answerGiven: string) {
    const item = deck[index];
    const updated = { ...item, ...nextReviewState(item, correct) };
    setDeck((prev) => {
      const next = [...prev];
      next[index] = updated;
      return next;
    });
    saveProgress(item.id, answerGiven, correct);
  }

  function handleSubmit() {
    if (!current || currentIndex === null) return;
    const correct = isAcceptedTranslation(answer, current.acceptedTranslations);

    if (correct) {
      applyReviewResult(currentIndex, true, answer);
      setResult("correct");
      setEncouragement(ENCOURAGEMENTS[Math.floor(Math.random() * ENCOURAGEMENTS.length)]);
      return;
    }

    const nextAttempts = attempts + 1;
    setAttempts(nextAttempts);

    if (nextAttempts >= MAX_ATTEMPTS) {
      applyReviewResult(currentIndex, false, answer);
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
    setDeck(initialDeck.map((item) => ({ ...item })));
    setQueue(initialDeck.map((_, i) => i));
    setAnswer("");
    setAttempts(0);
    setResult(null);
  }

  if (!current) {
    return (
      <Card title="All done" description="You've been through every sentence in this session.">
        <Button onClick={handleRestart} className="mt-4">
          Restart session
        </Button>
      </Card>
    );
  }

  return (
    <Card
      title="Current card"
      description={`${queue.length} sentence${queue.length === 1 ? "" : "s"} left in this session · attempt ${Math.min(attempts + 1, MAX_ATTEMPTS)} of ${MAX_ATTEMPTS} · ${getBoxDisplayLabel(current.box)} box`}
    >
      <div className="mt-6 space-y-6">
        <div className="rounded-2xl border border-slate-700 bg-slate-950/60 p-5">
          <p className="text-xs uppercase tracking-[0.25em] text-slate-400">Mandarin</p>
          <p className="mt-3 text-2xl font-semibold text-white">{current.mandarinText}</p>
        </div>

        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/60 p-5">
          <Input
            label="Your translation"
            multiline
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            disabled={result === "correct" || result === "revealed"}
            className="min-h-32 text-base"
            placeholder="Type your English translation..."
          />
          <div className="mt-4 flex flex-wrap gap-3">
            {result === null || result === "retry" ? (
              <Button onClick={handleSubmit} disabled={!answer.trim()}>
                Check answer
              </Button>
            ) : (
              <Button onClick={handleNextCard}>
                {queue.length === 1 ? "Finish session" : "Next sentence"}
              </Button>
            )}
          </div>
        </div>

        {result === "correct" ? (
          <FeedbackBanner
            tone="success"
            title="Correct!"
            message={`${encouragement} Moved to the ${getBoxDisplayLabel(current.box)} box.`}
          />
        ) : null}

        {result === "retry" ? (
          <FeedbackBanner
            tone="error"
            title="Not quite"
            message={`${attemptsLeft} ${attemptsLeft === 1 ? "try" : "tries"} left before the answer is revealed.`}
          />
        ) : null}

        {result === "revealed" ? (
          <FeedbackBanner
            tone="error"
            title={`Out of tries (${MAX_ATTEMPTS}/${MAX_ATTEMPTS})`}
            message={`The accepted translation is: "${current.acceptedTranslations[0]}". Back to the weekly box — this sentence will come back later in the session.`}
          />
        ) : null}
      </div>
    </Card>
  );
}

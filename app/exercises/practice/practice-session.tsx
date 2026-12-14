"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, FeedbackBanner, Input } from "@/components/site-shell";
import {
  applyHintPenalty,
  getResultLabel,
  getStatusLabel,
  gradeChoiceAnswer,
  gradeTypedAnswer,
} from "@/lib/review";
import { AttemptResult, QuestionType, TargetStatus } from "@/generated/prisma/enums";
import type { QueuedQuestion } from "@/lib/queue";

// Spec §5: a missed question comes back, but only after at least three others have been
// seen, so it isn't simply re-answered from short-term memory.
const REQUEUE_GAP = 3;

const OPTION_KEYS = ["A", "B", "C", "D"] as const;

function useSpeechToText(onResult: (transcript: string) => void) {
  const [listening, setListening] = useState(false);
  const [supported] = useState(
    () => typeof window !== "undefined" && Boolean(window.SpeechRecognition ?? window.webkitSpeechRecognition)
  );
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const onResultRef = useRef(onResult);

  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  useEffect(() => {
    const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Ctor) return;
    const recognition = new Ctor();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => onResultRef.current(event.results[0][0].transcript);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognitionRef.current = recognition;
  }, []);

  return {
    supported,
    listening,
    start() {
      if (!recognitionRef.current || listening) return;
      setListening(true);
      recognitionRef.current.start();
    },
  };
}

type Graded = {
  result: AttemptResult;
  overridden: boolean;
  /** One line of feedback from the semantic grader; empty for locally-graded answers. */
  reason?: string;
  /** True when the grader was unreachable and this is the strict exact-match result. */
  degraded?: boolean;
};

export function PracticeSession({ queue }: { queue: QueuedQuestion[] }) {
  // The current card is always the head of the queue: a correct answer drops it, and a
  // missed one is moved further back, so the next card slides into place either way.
  const [order, setOrder] = useState(() => queue.map((_, index) => index));
  const [answer, setAnswer] = useState("");
  const [choice, setChoice] = useState<string | null>(null);
  const [hintShown, setHintShown] = useState(false);
  const [graded, setGraded] = useState<Graded | null>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [completed, setCompleted] = useState(0);
  const [tally, setTally] = useState({ CORRECT: 0, ALMOST: 0, INCORRECT: 0 });

  const currentIndex = order[0];
  const current = currentIndex === undefined ? null : queue[currentIndex];

  const speech = useSpeechToText((transcript) =>
    setAnswer((prev) => (prev ? `${prev} ${transcript}` : transcript))
  );

  const isChoice = current?.type === QuestionType.CHOICE;
  const canSubmit = isChoice ? choice !== null : answer.trim().length > 0;

  const options = useMemo(() => {
    if (!current) return [];
    return OPTION_KEYS.map((key) => ({
      key,
      text: current[`choice${key}` as "choiceA" | "choiceB" | "choiceC" | "choiceD"],
    })).filter((option) => Boolean(option.text));
  }, [current]);

  /**
   * Spec §2: a Production answer is correct when the meaning survives, the Target is used
   * properly, and the English is natural — so an exact string match can only ever confirm a
   * win, never rule one out. An exact match short-circuits (instant, no request); anything
   * else goes to the semantic grader, which is the only thing able to judge the rest.
   *
   * Choice questions never leave the browser: the correct option is already stored.
   */
  async function grade() {
    if (!current || checking) return;

    if (isChoice) {
      const auto = gradeChoiceAnswer(choice ?? "", current.correctOption);
      setGraded({ result: applyHintPenalty(auto, hintShown), overridden: false });
      return;
    }

    const local = gradeTypedAnswer(answer, current.answer, current.acceptedAnswers);
    if (local.result === AttemptResult.CORRECT) {
      setGraded({ result: applyHintPenalty(local.result, hintShown), overridden: false });
      return;
    }

    setChecking(true);
    try {
      const response = await fetch("/api/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: current.id, given: answer }),
      });
      if (!response.ok) throw new Error(`grade failed: ${response.status}`);

      const judged = (await response.json()) as {
        result: AttemptResult;
        reason?: string;
        degraded?: boolean;
      };
      setGraded({
        // The hint penalty is applied to the grader's verdict, not before it — a hint caps
        // the result at Almost, it doesn't change whether the answer was right (spec §6).
        result: applyHintPenalty(judged.result, hintShown),
        overridden: false,
        reason: judged.reason,
        degraded: judged.degraded,
      });
    } catch {
      // Grading is never allowed to strand the session. Fall back to the local result and
      // flag it, so the learner confirms it themselves.
      setGraded({
        result: applyHintPenalty(local.result, hintShown),
        overridden: false,
        reason: local.note ?? undefined,
        degraded: true,
      });
    } finally {
      setChecking(false);
    }
  }

  function override(result: AttemptResult) {
    setGraded({ result, overridden: true });
  }

  async function commitAndAdvance() {
    if (!current || !graded) return;
    setSaving(true);

    try {
      await fetch("/api/attempt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: current.id,
          result: graded.result,
          answerGiven: isChoice ? (choice ?? "") : answer,
          hintUsed: hintShown,
          overridden: graded.overridden,
        }),
      });
    } catch {
      // A dropped save shouldn't strand the session; the attempt is lost, not the flow.
    }

    setTally((prev) => ({ ...prev, [graded.result]: prev[graded.result] + 1 }));
    setCompleted((prev) => prev + 1);

    setOrder((prev) => {
      const [card, ...rest] = prev;
      if (graded.result === AttemptResult.CORRECT) return rest;
      // Reinsert further back so it can't simply be answered from short-term memory. If
      // fewer than REQUEUE_GAP cards remain, it lands at the end of the session instead.
      const at = Math.min(REQUEUE_GAP, rest.length);
      return [...rest.slice(0, at), card, ...rest.slice(at)];
    });

    setAnswer("");
    setChoice(null);
    setHintShown(false);
    setGraded(null);
    setSaving(false);
  }

  if (!current) {
    return (
      <Card title="Session complete" description={`${completed} answer${completed === 1 ? "" : "s"} recorded.`}>
        <div className="mt-4 flex flex-wrap gap-3">
          <span className="rounded-full border border-mint-400/40 bg-mint-400/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.15em] text-mint-300">
            {tally.CORRECT} correct
          </span>
          <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.15em] text-amber-300">
            {tally.ALMOST} almost
          </span>
          <span className="rounded-full border border-flare-400/40 bg-flare-400/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.15em] text-flare-300">
            {tally.INCORRECT} incorrect
          </span>
        </div>
        <Button href="/exercises" className="mt-6">
          Back to exercises
        </Button>
      </Card>
    );
  }

  const remaining = order.length;

  return (
    <Card
      title={`${current.type.charAt(0)}${current.type.slice(1).toLowerCase()} · ${current.target.label}`}
      description={`${remaining} card${remaining === 1 ? "" : "s"} left · ${getStatusLabel(current.target.status as TargetStatus)} · streak ${current.target.streak}`}
    >
      <div className="mt-6 space-y-6">
        <div className="rounded-2xl border border-gunmetal-700 bg-gunmetal-950/60 p-5">
          <p className="text-xs uppercase tracking-[0.25em] text-gunmetal-400">
            {current.type === QuestionType.PRODUCTION
              ? "Translate into English"
              : current.type === QuestionType.RECOGNITION
                ? "What does this mean?"
                : "Choose the most natural option"}
          </p>
          <p className="mt-3 text-2xl font-semibold text-white">{current.prompt}</p>
        </div>

        {isChoice ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {options.map((option) => {
              const selected = choice === option.key;
              const revealCorrect = graded && option.key === current.correctOption;
              const revealWrong = graded && selected && option.key !== current.correctOption;
              return (
                <button
                  key={option.key}
                  type="button"
                  disabled={Boolean(graded)}
                  onClick={() => setChoice(option.key)}
                  className={`rounded-xl border p-4 text-left text-sm transition ${
                    revealCorrect
                      ? "border-mint-400/60 bg-mint-400/10 text-mint-200"
                      : revealWrong
                        ? "border-flare-400/60 bg-flare-400/10 text-flare-200"
                        : selected
                          ? "border-ice-400/60 bg-ice-400/10 text-white"
                          : "border-gunmetal-700 text-gunmetal-200 hover:border-gunmetal-500"
                  }`}
                >
                  <span className="font-mono text-xs text-gunmetal-400">{option.key}</span>{" "}
                  {option.text}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-gunmetal-700 bg-gunmetal-900/60 p-5">
            <Input
              label="Your answer"
              multiline
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              disabled={Boolean(graded)}
              className="min-h-28 text-base"
              placeholder={
                current.type === QuestionType.PRODUCTION ? "Type the English..." : "Type the meaning..."
              }
            />
            {current.hint && !graded ? (
              hintShown ? (
                <p className="mt-3 text-sm text-gunmetal-300">
                  <span className="uppercase tracking-[0.15em] text-gunmetal-500">Hint</span>{" "}
                  {current.hint}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => setHintShown(true)}
                  className="mt-3 text-sm text-ice-300 underline-offset-4 hover:underline"
                >
                  Show hint (caps this answer at Almost)
                </button>
              )
            ) : null}
          </div>
        )}

        {!graded ? (
          <div className="flex flex-wrap gap-3">
            <Button onClick={grade} disabled={!canSubmit || checking}>
              {checking ? "Checking..." : "Check answer"}
            </Button>
            {!isChoice && current.type === QuestionType.PRODUCTION && speech.supported ? (
              <Button variant="outline" type="button" onClick={speech.start} disabled={speech.listening}>
                {speech.listening ? "Listening..." : "🎤 Speak answer"}
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4">
            <FeedbackBanner
              tone={graded.result === AttemptResult.INCORRECT ? "error" : graded.result === AttemptResult.ALMOST ? "neutral" : "success"}
              title={getResultLabel(graded.result)}
              message={
                // Whichever grader ran, its own note is the most specific thing available,
                // so it wins. Otherwise: a win says what it earned, and a miss shows the
                // answer (spec §7) unless the self-check block below already does.
                graded.reason ||
                (graded.result === AttemptResult.CORRECT
                  ? "Nice — this Target moves up a stage."
                  : graded.degraded
                    ? "Compare it with the model answer below."
                    : `Answer: ${current.answer}`)
              }
            />

            {graded.reason && graded.result !== AttemptResult.CORRECT && !graded.degraded ? (
              <p className="text-sm text-gunmetal-300">Answer: {current.answer}</p>
            ) : null}

            {graded.degraded ? (
              // Self-testing is a supported way to run this app, not a failure state: the
              // local grader cannot judge free wording, so it hands that one judgement to
              // the learner and shows both answers side by side to make it quick.
              <div className="rounded-2xl border border-gunmetal-700 bg-gunmetal-900/60 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-gunmetal-500">
                  Check it yourself
                </p>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex gap-3">
                    <dt className="w-24 shrink-0 text-gunmetal-500">You wrote</dt>
                    <dd className="text-gunmetal-200">{answer.trim() || "—"}</dd>
                  </div>
                  <div className="flex gap-3">
                    <dt className="w-24 shrink-0 text-gunmetal-500">Model answer</dt>
                    <dd className="text-white">{current.answer}</dd>
                  </div>
                </dl>
                <p className="mt-3 text-sm text-gunmetal-400">
                  Graded on wording alone — if yours means the same thing, mark it correct.
                </p>
              </div>
            ) : null}

            {current.explanation ? (
              <p className="text-sm text-gunmetal-300">{current.explanation}</p>
            ) : null}

            {current.acceptedAnswers.length > 0 ? (
              <p className="text-sm text-gunmetal-400">
                Also accepted: {current.acceptedAnswers.join(" · ")}
              </p>
            ) : null}

            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-gunmetal-500">
                {graded.degraded ? "Confirm or change it" : "Grade it yourself"}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {(
                  [AttemptResult.CORRECT, AttemptResult.ALMOST, AttemptResult.INCORRECT] as const
                ).map((result) => (
                  <button
                    key={result}
                    type="button"
                    onClick={() => override(result)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      graded.result === result
                        ? "border-ice-400/60 bg-ice-400/10 text-ice-200"
                        : "border-gunmetal-700 text-gunmetal-300 hover:border-gunmetal-500"
                    }`}
                  >
                    Mark {getResultLabel(result)}
                  </button>
                ))}
              </div>
            </div>

            {current.noteUrl || current.relatedNoteUrl ? (
              <p className="flex flex-wrap gap-4 text-sm">
                {current.noteUrl ? (
                  <a
                    href={current.noteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-ice-300 underline-offset-4 hover:underline"
                  >
                    {current.noteTitle || "Open note"} ↗
                  </a>
                ) : null}
                {current.relatedNoteUrl ? (
                  <a
                    href={current.relatedNoteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-gunmetal-300 underline-offset-4 hover:underline"
                  >
                    {current.relatedNoteTitle || "Related note"} ↗
                  </a>
                ) : null}
              </p>
            ) : null}

            <Button onClick={commitAndAdvance} disabled={saving}>
              {saving ? "Saving..." : remaining === 1 && graded.result === AttemptResult.CORRECT ? "Finish session" : "Next question"}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

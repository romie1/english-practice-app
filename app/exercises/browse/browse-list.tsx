"use client";

import { useState } from "react";
import { QuestionType } from "@/generated/prisma/enums";
import { getStatusLabel } from "@/lib/review";
import { TYPE_LABELS } from "@/components/filter-bar";
import type { QueuedQuestion } from "@/lib/queue";

const OPTION_KEYS = ["A", "B", "C", "D"] as const;

/**
 * Browse / self-test (spec §10): a reading list, not a drill.
 *
 * Nothing here records an attempt or touches review state — revealing an answer you already
 * knew shouldn't advance a Target, and admitting you didn't shouldn't set it back. The
 * learner scores themselves in their head; the app stays out of it.
 */
export function BrowseList({ questions }: { questions: QueuedQuestion[] }) {
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set());
  const allRevealed = revealed.size === questions.length && questions.length > 0;

  function toggle(id: string) {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() =>
            setRevealed(allRevealed ? new Set() : new Set(questions.map((q) => q.id)))
          }
          className="text-xs font-semibold text-ice-300 underline-offset-4 hover:underline"
        >
          {allRevealed ? "Hide all answers" : "Reveal all answers"}
        </button>
      </div>

      {questions.map((question) => {
        const isOpen = revealed.has(question.id);
        const options = OPTION_KEYS.map((key) => ({
          key,
          text: question[`choice${key}` as "choiceA" | "choiceB" | "choiceC" | "choiceD"],
        })).filter((option) => Boolean(option.text));

        return (
          <div
            key={question.id}
            className="rounded-2xl border border-gunmetal-800 bg-gunmetal-900/70 p-5"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.15em] text-gunmetal-500">
              <span className="font-mono normal-case text-gunmetal-400">{question.id}</span>
              <span>·</span>
              <span>{TYPE_LABELS[question.type]}</span>
              <span>·</span>
              <span>{question.target.label}</span>
              <span>·</span>
              <span>{getStatusLabel(question.target.status)}</span>
            </div>

            <p className="mt-3 text-lg font-semibold text-white">{question.prompt}</p>

            {question.type === QuestionType.CHOICE && options.length > 0 ? (
              <ul className="mt-3 space-y-1 text-sm text-gunmetal-200">
                {options.map((option) => (
                  <li key={option.key}>
                    <span
                      className={`font-mono text-xs ${
                        isOpen && option.key === question.correctOption
                          ? "text-mint-300"
                          : "text-gunmetal-500"
                      }`}
                    >
                      {option.key}
                    </span>{" "}
                    {option.text}
                  </li>
                ))}
              </ul>
            ) : null}

            {isOpen ? (
              <div className="mt-4 space-y-2 rounded-xl border border-mint-400/30 bg-mint-400/5 p-4">
                <p className="text-sm text-mint-100">
                  <span className="text-xs uppercase tracking-[0.2em] text-mint-300">Answer</span>{" "}
                  {question.answer}
                </p>
                {question.acceptedAnswers.length > 0 ? (
                  <p className="text-sm text-gunmetal-300">
                    Also accepted: {question.acceptedAnswers.join(" · ")}
                  </p>
                ) : null}
                {question.explanation ? (
                  <p className="text-sm text-gunmetal-300">{question.explanation}</p>
                ) : null}
                {question.noteUrl ? (
                  <a
                    href={question.noteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-sm text-ice-300 underline-offset-4 hover:underline"
                  >
                    {question.noteTitle || "Open note"} ↗
                  </a>
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => toggle(question.id)}
                className="mt-4 rounded-full border border-gunmetal-700 px-3 py-1.5 text-xs font-semibold text-gunmetal-200 transition hover:border-ice-400/50 hover:text-white"
              >
                Reveal answer
              </button>
            )}

            {isOpen ? (
              <button
                type="button"
                onClick={() => toggle(question.id)}
                className="mt-3 text-xs font-semibold text-gunmetal-400 underline-offset-4 hover:text-white hover:underline"
              >
                Hide
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

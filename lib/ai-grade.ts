import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { AttemptResult, QuestionType } from "@/generated/prisma/enums";

/**
 * Semantic grading for typed answers (spec §2, §5).
 *
 * The deterministic grader in lib/review.ts only accepts an exact normalized match, which
 * is far too strict for the spec: a Production answer should pass when the meaning is
 * preserved, the Target is used correctly, and the rest is natural English — none of which
 * a string comparison can see. This module is the judgment layer on top of it.
 *
 * It is deliberately *not* the last word. Every result stays overridable in the UI, because
 * spec §5 requires the learner to be able to correct the machine.
 */

const GradeSchema = z.object({
  result: z.enum(["CORRECT", "ALMOST", "INCORRECT"]),
  // One short sentence, shown to the learner under the verdict. Kept terse on purpose:
  // spec §7 asks for a *concise* explanation after a miss, not a grammar lecture.
  reason: z.string(),
});

export type AiGrade = { result: AttemptResult; reason: string };

export type GradeRequest = {
  type: QuestionType;
  targetLabel: string;
  prompt: string;
  answer: string;
  acceptedAnswers: string[];
  given: string;
};

/** Thrown when no credentials are configured, so callers can degrade instead of erroring. */
export class GraderUnavailableError extends Error {}

/**
 * The SDK constructor throws when it can't resolve credentials, so it must not run at
 * module scope — that would take down the whole route on import rather than letting the
 * caller fall back to exact-match grading.
 */
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    throw new GraderUnavailableError("No Anthropic credentials configured.");
  }
  return new Anthropic();
}

const PRODUCTION_RUBRIC = `The learner sees a Chinese prompt and writes an English answer.

Grade CORRECT when all three hold:
- the intended meaning of the Chinese prompt is preserved;
- the Target is used, and used correctly;
- the rest of the English is grammatically acceptable and natural.

The wording does NOT have to match the reference answer. English has many valid phrasings;
judge the learner's sentence on its own merits, not on its distance from the reference.

Grade ALMOST when the Target itself is substantially correct but something minor is off:
a spelling slip, a small grammar error outside the Target, or slightly unnatural wording.

Grade INCORRECT when the Target is missing, misused, or the meaning is wrong.`;

const RECOGNITION_RUBRIC = `The learner sees an English word, phrase, or sentence and writes
its main meaning in Chinese.

Grade CORRECT when the learner's Chinese conveys the same intended meaning as the reference.
Different but equivalent Chinese wording is fine — this tests comprehension, not translation
style, and only the one intended meaning is being tested.

Grade ALMOST when the general sense is right but imprecise, or captures only part of it.

Grade INCORRECT when the meaning is wrong, or is a different sense of the word than the one
being tested.`;

export async function gradeAnswerWithAi(input: GradeRequest): Promise<AiGrade> {
  const client = getClient();

  const rubric =
    input.type === QuestionType.RECOGNITION ? RECOGNITION_RUBRIC : PRODUCTION_RUBRIC;

  const references = [input.answer, ...input.acceptedAnswers].filter(Boolean).join("\n- ");

  const response = await client.messages.parse({
    model: "claude-opus-5",
    max_tokens: 1000,
    // Grading one short sentence against a clear rubric is not a reasoning-heavy task, and
    // this call sits in the learner's answer loop where latency is felt directly.
    output_config: { effort: "low", format: zodOutputFormat(GradeSchema) },
    system: `You grade answers for an English practice app used by a Chinese speaker.

${rubric}

Be fair rather than harsh — this is retrieval practice, not an exam board. But never award
CORRECT to an answer that avoids or misuses the Target; the whole point of the question is
that specific knowledge point.

Reply with the result and one short sentence of feedback addressed to the learner. When the
answer is not correct, say specifically what was wrong. Write the feedback in English.`,
    messages: [
      {
        role: "user",
        content: `Target being tested: ${input.targetLabel}
Question prompt: ${input.prompt}
Reference answer(s):
- ${references}

The learner wrote: ${input.given}`,
      },
    ],
  });

  const parsed = response.parsed_output;
  if (!parsed) {
    throw new Error("Grader returned an unparseable response.");
  }

  return { result: parsed.result as AttemptResult, reason: parsed.reason };
}

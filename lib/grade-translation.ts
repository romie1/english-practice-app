import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

const client = new Anthropic();

const GradeSchema = z.object({
  correct: z.boolean(),
});

// Called only when the fast local substring check (isAcceptedTranslation) doesn't already
// match, since valid translations vary in phrasing more than a substring check can capture.
export async function gradeTranslation(
  mandarinText: string,
  acceptedTranslations: string[],
  answer: string
): Promise<boolean> {
  const response = await client.messages.parse({
    model: "claude-opus-5",
    max_tokens: 256,
    output_config: {
      effort: "low",
      format: zodOutputFormat(GradeSchema),
    },
    system:
      "You grade English translations of Mandarin sentences for a language-learning app. " +
      "Mark an answer correct if it is a semantically faithful translation of the Mandarin " +
      "sentence, even if the phrasing differs from the reference translation(s). Minor grammar " +
      "slips that don't change the meaning are still correct. Mark it incorrect only if the " +
      "meaning is wrong, missing, or a different sentence entirely.",
    messages: [
      {
        role: "user",
        content: `Mandarin sentence: ${mandarinText}\nReference translation(s): ${acceptedTranslations.join(" / ")}\nStudent's answer: ${answer}`,
      },
    ],
  });

  return response.parsed_output?.correct ?? false;
}

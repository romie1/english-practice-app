import { createHash } from "crypto";
import { QuestionType, Skill } from "@/generated/prisma/enums";

// The literal delimiter for `Accepted Answers` (spec §8) — space-pipe-pipe-space, NOT "/",
// since answers legitimately contain slashes.
export const ACCEPTED_ANSWERS_DELIMITER = " || ";

export const QUESTION_TYPE_BY_LABEL: Record<string, QuestionType> = {
  Production: QuestionType.PRODUCTION,
  Recognition: QuestionType.RECOGNITION,
  Choice: QuestionType.CHOICE,
};

export const SKILL_BY_LABEL: Record<string, Skill> = {
  Vocabulary: Skill.VOCABULARY,
  Phrase: Skill.PHRASE,
  Pattern: Skill.PATTERN,
  Grammar: Skill.GRAMMAR,
  Synonym: Skill.SYNONYM,
  Confusable: Skill.CONFUSABLE,
};

export const CORRECT_OPTIONS = ["A", "B", "C", "D"] as const;

// Target ID prefixes (spec §9).
const TARGET_ID_PATTERN = /^(VOC|PHR|PAT|GRM|SYN|CON)-\d{4}$/;
const QUESTION_ID_PATTERN = /^(VOC|PHR|PAT|GRM|SYN|CON)-\d{4}-Q\d{2}$/;

export function splitAcceptedAnswers(raw: string) {
  return raw
    .split(ACCEPTED_ANSWERS_DELIMITER)
    .map((value) => value.trim())
    .filter(Boolean);
}

/** The content fields owned by Notion/Excel — everything an import is allowed to write. */
export type QuestionContent = {
  id: string;
  targetId: string;
  targetLabel: string;
  skill: Skill;
  type: QuestionType;
  prompt: string;
  answer: string;
  acceptedAnswers: string[];
  choiceA: string | null;
  choiceB: string | null;
  choiceC: string | null;
  choiceD: string | null;
  correctOption: string | null;
  hint: string | null;
  explanation: string | null;
  noteTitle: string | null;
  noteUrl: string | null;
  relatedNoteTitle: string | null;
  relatedNoteUrl: string | null;
  dateAdded: Date;
};

export type FieldError = { field: string; message: string };

/**
 * Validates one row's worth of content. Shared by manual entry, Notion sync, and Excel
 * import so all three enforce identical rules (spec §11) and report the same field names.
 */
export function validateQuestionContent(input: Record<string, unknown>): {
  content?: QuestionContent;
  errors: FieldError[];
} {
  const errors: FieldError[] = [];
  const text = (key: string) => String(input[key] ?? "").trim();

  const id = text("id");
  if (!id) errors.push({ field: "ID", message: "Required." });
  else if (!QUESTION_ID_PATTERN.test(id))
    errors.push({ field: "ID", message: 'Must look like "PAT-0001-Q01".' });

  const targetId = text("targetId");
  if (!targetId) errors.push({ field: "Target ID", message: "Required." });
  else if (!TARGET_ID_PATTERN.test(targetId))
    errors.push({ field: "Target ID", message: 'Must look like "PAT-0001".' });

  if (id && targetId && !id.startsWith(`${targetId}-Q`))
    errors.push({ field: "ID", message: `Must start with "${targetId}-Q" to match its Target.` });

  const targetLabel = text("targetLabel");
  if (!targetLabel) errors.push({ field: "Target", message: "Required." });

  const skill = SKILL_BY_LABEL[text("skill")];
  if (!skill)
    errors.push({
      field: "Skill",
      message: `Must be one of ${Object.keys(SKILL_BY_LABEL).join(", ")}.`,
    });

  const type = QUESTION_TYPE_BY_LABEL[text("type")];
  if (!type)
    errors.push({ field: "Type", message: "Must be Production, Recognition, or Choice." });

  const prompt = text("prompt");
  if (!prompt) errors.push({ field: "Question", message: "Required." });

  const answer = text("answer");
  if (!answer) errors.push({ field: "Answer", message: "Required." });

  const choiceA = text("choiceA") || null;
  const choiceB = text("choiceB") || null;
  const choiceC = text("choiceC") || null;
  const choiceD = text("choiceD") || null;
  const correctOptionRaw = text("correctOption").toUpperCase();
  let correctOption: string | null = correctOptionRaw || null;

  if (type === QuestionType.CHOICE) {
    if (!choiceA) errors.push({ field: "Choice A", message: "Required for Choice questions." });
    if (!choiceB) errors.push({ field: "Choice B", message: "Required for Choice questions." });
    if (!correctOption)
      errors.push({ field: "Correct Option", message: "Required for Choice questions." });
    else if (!CORRECT_OPTIONS.includes(correctOption as (typeof CORRECT_OPTIONS)[number]))
      errors.push({ field: "Correct Option", message: "Must be A, B, C, or D." });
    else {
      const filled = { A: choiceA, B: choiceB, C: choiceC, D: choiceD }[correctOption];
      if (!filled)
        errors.push({
          field: "Correct Option",
          message: `Points at Choice ${correctOption}, which is blank.`,
        });
    }
  } else {
    // Non-Choice rows carry no options; ignore anything stray rather than failing the row.
    correctOption = null;
  }

  const dateRaw = text("dateAdded");
  const dateAdded = dateRaw ? new Date(dateRaw) : new Date();
  if (dateRaw && Number.isNaN(dateAdded.getTime()))
    errors.push({ field: "Date Added", message: "Must be a date like 2026-08-24." });

  if (errors.length > 0) return { errors };

  return {
    errors: [],
    content: {
      id,
      targetId,
      targetLabel,
      skill: skill!,
      type: type!,
      prompt,
      answer,
      acceptedAnswers: splitAcceptedAnswers(text("acceptedAnswers")),
      choiceA: type === QuestionType.CHOICE ? choiceA : null,
      choiceB: type === QuestionType.CHOICE ? choiceB : null,
      choiceC: type === QuestionType.CHOICE ? choiceC : null,
      choiceD: type === QuestionType.CHOICE ? choiceD : null,
      correctOption,
      hint: type === QuestionType.CHOICE ? null : text("hint") || null,
      explanation: text("explanation") || null,
      noteTitle: text("noteTitle") || null,
      noteUrl: text("noteUrl") || null,
      relatedNoteTitle: text("relatedNoteTitle") || null,
      relatedNoteUrl: text("relatedNoteUrl") || null,
      dateAdded,
    },
  };
}

/**
 * Stable hash of the content fields only. A sync compares this against the stored
 * `contentHash` to classify a row as Unchanged without touching review state (spec §10).
 */
export function hashQuestionContent(content: QuestionContent) {
  const payload = JSON.stringify([
    content.targetId,
    content.targetLabel,
    content.skill,
    content.type,
    content.prompt,
    content.answer,
    content.acceptedAnswers,
    content.choiceA,
    content.choiceB,
    content.choiceC,
    content.choiceD,
    content.correctOption,
    content.hint,
    content.explanation,
    content.noteTitle,
    content.noteUrl,
    content.relatedNoteTitle,
    content.relatedNoteUrl,
    content.dateAdded.toISOString().slice(0, 10),
  ]);
  return createHash("sha256").update(payload).digest("hex");
}

/**
 * Shared spreadsheet/CSV shape. Excel and CSV both produce this, then the same
 * validator and upsert path run (spec §11).
 */

export const REQUIRED_HEADERS = [
  "ID",
  "Target ID",
  "Date Added",
  "Type",
  "Question",
  "Answer",
  "Target",
  "Skill",
] as const;

export type RawRow = {
  /** 1-indexed source row, so errors can point at a real place in the file. */
  rowNumber: number;
  values: Record<string, string>;
};

export type ParsedTable = {
  rows: RawRow[];
  missingHeaders: string[];
  sheetName: string;
};

export class ImportFileError extends Error {}

/** Maps exact header names onto the field names `validateQuestionContent` expects. */
export function toValidatorInput(values: Record<string, string>) {
  return {
    id: values["ID"] ?? "",
    targetId: values["Target ID"] ?? "",
    targetLabel: values["Target"] ?? "",
    skill: values["Skill"] ?? "",
    type: values["Type"] ?? "",
    prompt: values["Question"] ?? "",
    answer: values["Answer"] ?? "",
    acceptedAnswers: values["Accepted Answers"] ?? "",
    choiceA: values["Choice A"] ?? "",
    choiceB: values["Choice B"] ?? "",
    choiceC: values["Choice C"] ?? "",
    choiceD: values["Choice D"] ?? "",
    correctOption: values["Correct Option"] ?? "",
    hint: values["Hint"] ?? "",
    explanation: values["Explanation"] ?? "",
    noteTitle: values["Note Title"] ?? "",
    noteUrl: values["Note URL"] ?? "",
    relatedNoteTitle: values["Related Note Title"] ?? "",
    relatedNoteUrl: values["Related Note URL"] ?? "",
    dateAdded: values["Date Added"] ?? "",
  };
}

export function missingRequiredHeaders(present: Iterable<string>) {
  const set = new Set(present);
  return REQUIRED_HEADERS.filter((header) => !set.has(header));
}

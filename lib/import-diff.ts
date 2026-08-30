import {
  hashQuestionContent,
  validateQuestionContent,
  type FieldError,
  type QuestionContent,
} from "@/lib/question-content";

/**
 * Source-agnostic classification of incoming question rows.
 *
 * Deliberately knows nothing about Excel or Notion: it takes already-extracted field maps
 * and the current state of the database, and decides what *would* happen. Nothing here
 * writes. Spec §11 requires Excel import and Notion sync to share validation, mapping and
 * ID-based upsert rules, so both feed this same function and render the same preview.
 */

export type RowStatus = "new" | "updated" | "unchanged" | "skipped" | "error";

export type ClassifiedRow = {
  /** 1-indexed spreadsheet row (or Notion page position) so errors point at a real place. */
  rowNumber: number;
  id: string;
  status: RowStatus;
  content?: QuestionContent;
  errors: FieldError[];
  /** Non-blocking observations worth showing before the user confirms. */
  notes: string[];
  targetIdChange?: { from: string; to: string };
};

export type ImportPlan = {
  rows: ClassifiedRow[];
  counts: Record<RowStatus, number>;
  /** Rows that would actually be written — New plus Updated. */
  writeCount: number;
};

export type ExistingQuestion = {
  id: string;
  contentHash: string;
  targetId: string;
};

export type IncomingRow = {
  rowNumber: number;
  input: Record<string, unknown>;
};

function emptyCounts(): Record<RowStatus, number> {
  return { new: 0, updated: 0, unchanged: 0, skipped: 0, error: 0 };
}

export function buildImportPlan(
  incoming: IncomingRow[],
  existing: Map<string, ExistingQuestion>
): ImportPlan {
  // Pass 1 — validate every row on its own terms.
  const validated = incoming.map((row) => {
    const { content, errors } = validateQuestionContent(row.input);
    return { rowNumber: row.rowNumber, input: row.input, content, errors };
  });

  // Pass 2 — cross-row checks that a single row can't see.
  const idCounts = new Map<string, number>();
  const labelsByTargetId = new Map<string, Set<string>>();

  for (const row of validated) {
    if (!row.content) continue;
    idCounts.set(row.content.id, (idCounts.get(row.content.id) ?? 0) + 1);
    const labels = labelsByTargetId.get(row.content.targetId) ?? new Set<string>();
    labels.add(row.content.targetLabel);
    labelsByTargetId.set(row.content.targetId, labels);
  }

  // Pass 3 — classify.
  const rows: ClassifiedRow[] = validated.map((row) => {
    const id = String(row.input.id ?? "").trim();

    if (!row.content) {
      return { rowNumber: row.rowNumber, id, status: "error", errors: row.errors, notes: [] };
    }

    const content = row.content;
    const notes: string[] = [];

    // A Target ID carrying two different Target labels in one file is almost certainly a
    // content mistake, and silently letting the last row win would hide it. Not fatal — the
    // row still imports — but it is surfaced so it can be fixed at the source.
    const labels = labelsByTargetId.get(content.targetId);
    if (labels && labels.size > 1) {
      notes.push(
        `Target ${content.targetId} appears with ${labels.size} different Target labels in this file; the last row wins.`
      );
    }

    // Spec §10/§11: a duplicated ID is skipped rather than letting one copy silently win.
    if ((idCounts.get(content.id) ?? 0) > 1) {
      return {
        rowNumber: row.rowNumber,
        id: content.id,
        status: "skipped",
        errors: [],
        notes: [...notes, `ID ${content.id} appears more than once in this file.`],
      };
    }

    const previous = existing.get(content.id);

    if (!previous) {
      return { rowNumber: row.rowNumber, id: content.id, status: "new", content, errors: [], notes };
    }

    const targetIdChange =
      previous.targetId !== content.targetId
        ? { from: previous.targetId, to: content.targetId }
        : undefined;

    if (targetIdChange) {
      notes.push(
        `Moves from Target ${targetIdChange.from} to ${targetIdChange.to}. Question history follows the question; the new Target starts its own schedule.`
      );
    }

    // Identical content is skipped outright — not rewritten with the same values — so an
    // unchanged re-import never touches updatedAt or risks disturbing review state.
    if (previous.contentHash === hashQuestionContent(content) && !targetIdChange) {
      return {
        rowNumber: row.rowNumber,
        id: content.id,
        status: "unchanged",
        content,
        errors: [],
        notes,
      };
    }

    return {
      rowNumber: row.rowNumber,
      id: content.id,
      status: "updated",
      content,
      errors: [],
      notes,
      targetIdChange,
    };
  });

  const counts = emptyCounts();
  for (const row of rows) counts[row.status] += 1;

  return { rows, counts, writeCount: counts.new + counts.updated };
}

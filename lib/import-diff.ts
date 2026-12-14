import {
  hashQuestionContent,
  validateQuestionContent,
  type FieldError,
  type QuestionContent,
} from "@/lib/question-content";

/**
 * Source-agnostic classification of incoming question rows.
 *
 * Deliberately knows nothing about CSV or .xlsx: it takes already-extracted field maps
 * and the current state of the database, and decides what *would* happen. Nothing here
 * writes. Spec §11 requires every import path to share validation, mapping and ID-based
 * upsert rules, so they all feed this same function and render the same preview.
 */

export type RowStatus = "new" | "updated" | "unchanged" | "skipped" | "error";

export type ClassifiedRow = {
  /** 1-indexed row in the source file, so errors point at a real place. */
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

type ValidatedRow = {
  rowNumber: number;
  input: Record<string, unknown>;
  content?: QuestionContent;
  errors: FieldError[];
};

type Candidate = ValidatedRow & { content: QuestionContent };

function emptyCounts(): Record<RowStatus, number> {
  return { new: 0, updated: 0, unchanged: 0, skipped: 0, error: 0 };
}

/**
 * Whether two rows are the same question.
 *
 * The whole bank is re-exported on every import, so most incoming rows are already stored and
 * "have I seen this one?" is the question that matters. It is answered on ID, Question and
 * Answer, all three matching exactly. Nothing is inferred from mere similarity: the bank
 * deliberately holds near-identical Choice rows that share a prompt and a correct answer but
 * offer different distractors, and treating those as one would quietly lose a question. When
 * the three don't match, the row is a question in its own right and gets added.
 */
function isSameQuestion(a: QuestionContent, b: QuestionContent) {
  return a.id === b.id && a.prompt === b.prompt && a.answer === b.answer;
}

/** How much a row carries. Used only to break a tie between two copies of one question. */
function filledFieldCount(content: QuestionContent) {
  const optional = [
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
  ];
  return optional.filter(Boolean).length + content.acceptedAnswers.length;
}

/**
 * Which copy of one question to keep: the later `Date Added`, then the one with more fields
 * filled, then the earlier row. Decided from the file alone and never from what is already
 * stored, so the preview cannot change its mind between runs.
 */
function supersedes(candidate: Candidate, incumbent: Candidate) {
  const byDate = candidate.content.dateAdded.getTime() - incumbent.content.dateAdded.getTime();
  if (byDate !== 0) return byDate > 0;
  const byFill = filledFieldCount(candidate.content) - filledFieldCount(incumbent.content);
  if (byFill !== 0) return byFill > 0;
  return candidate.rowNumber < incumbent.rowNumber;
}

/**
 * Picks one value where a file offers several for the same Target.
 *
 * This replaces "whichever row came last", which made the Target name on screen depend on
 * which rows happened to need writing during a given import. Consensus first, then the
 * earliest-dated row, then the value itself, so one file always resolves the same way.
 */
function pickByConsensus<T extends string>(entries: Array<{ value: T; dateAdded: Date }>) {
  const tally = new Map<T, { count: number; earliest: number }>();
  for (const entry of entries) {
    const time = entry.dateAdded.getTime();
    const seen = tally.get(entry.value);
    if (seen) {
      seen.count += 1;
      seen.earliest = Math.min(seen.earliest, time);
    } else {
      tally.set(entry.value, { count: 1, earliest: time });
    }
  }

  let best: { value: T; count: number; earliest: number } | null = null;
  for (const [value, { count, earliest }] of tally) {
    if (
      !best ||
      count > best.count ||
      (count === best.count && earliest < best.earliest) ||
      (count === best.count && earliest === best.earliest && value < best.value)
    ) {
      best = { value, count, earliest };
    }
  }
  return best?.value;
}

export type ResolvedTarget = { label: string; skill: QuestionContent["skill"] };

/**
 * The label and skill each Target will be stored with, given every row that references it.
 *
 * Exported so the writer and the preview reach the same answer: the note a user reads before
 * confirming names the label they are actually going to get.
 */
export function resolveTargets(contents: QuestionContent[]): Map<string, ResolvedTarget> {
  const grouped = new Map<string, QuestionContent[]>();
  for (const content of contents) {
    const rows = grouped.get(content.targetId) ?? [];
    rows.push(content);
    grouped.set(content.targetId, rows);
  }

  const resolved = new Map<string, ResolvedTarget>();
  for (const [targetId, rows] of grouped) {
    const label = pickByConsensus(
      rows.map((row) => ({ value: row.targetLabel, dateAdded: row.dateAdded }))
    );
    const skill = pickByConsensus(
      rows.map((row) => ({ value: row.skill, dateAdded: row.dateAdded }))
    );
    if (label && skill) resolved.set(targetId, { label, skill });
  }
  return resolved;
}

export function buildImportPlan(
  incoming: IncomingRow[],
  existing: Map<string, ExistingQuestion>
): ImportPlan {
  // Pass 1 — validate every row on its own terms.
  const validated: ValidatedRow[] = incoming.map((row) => {
    const { content, errors } = validateQuestionContent(row.input);
    return { rowNumber: row.rowNumber, input: row.input, content, errors };
  });

  // Pass 2 — cross-row checks that a single row can't see.
  const byId = new Map<string, Candidate[]>();
  for (const row of validated) {
    if (!row.content) continue;
    const rows = byId.get(row.content.id) ?? [];
    rows.push(row as Candidate);
    byId.set(row.content.id, rows);
  }

  // One ID listed twice is either the same question listed twice — an export artefact, where
  // keeping a copy is right and dropping both would lose the question outright — or two
  // different questions fighting over one key, which only the source file can settle.
  const supersededBy = new Map<number, number>();
  const conflictingIds = new Set<string>();

  for (const [id, rows] of byId) {
    if (rows.length === 1) continue;

    if (!rows.every((row) => isSameQuestion(row.content, rows[0].content))) {
      conflictingIds.add(id);
      continue;
    }

    const kept = rows.reduce((best, row) => (supersedes(row, best) ? row : best));
    for (const row of rows) {
      if (row.rowNumber !== kept.rowNumber) supersededBy.set(row.rowNumber, kept.rowNumber);
    }
  }

  // Labels and skills are resolved from the rows that survive, so a copy about to be skipped
  // can't name the Target it was never going to contribute to.
  const surviving = [...byId.values()]
    .flat()
    .filter((row) => !conflictingIds.has(row.content.id) && !supersededBy.has(row.rowNumber));
  const resolvedTargets = resolveTargets(surviving.map((row) => row.content));

  const labelsByTargetId = new Map<string, Set<string>>();
  for (const row of surviving) {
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

    // A Target ID carrying several different Target labels in one file is almost certainly a
    // content mistake, and the row that wins is no longer the arbitrary last one — but the
    // disagreement is still surfaced, since only the source can really settle it.
    const labels = labelsByTargetId.get(content.targetId);
    const resolved = resolvedTargets.get(content.targetId);
    if (labels && labels.size > 1 && resolved) {
      notes.push(
        `Target ${content.targetId} is labelled ${labels.size} different ways in this file; it will be stored as "${resolved.label}".`
      );
    }

    // Spec §10/§11: one key claimed by two different questions is skipped rather than letting
    // a copy silently win, because importing either would be a guess about which is meant.
    if (conflictingIds.has(content.id)) {
      return {
        rowNumber: row.rowNumber,
        id: content.id,
        status: "skipped",
        errors: [],
        notes: [
          ...notes,
          `ID ${content.id} appears more than once in this file with a different Question or Answer.`,
        ],
      };
    }

    // The same question listed twice under one ID: one copy imports, the rest stand aside.
    const keptRow = supersededBy.get(row.rowNumber);
    if (keptRow !== undefined) {
      return {
        rowNumber: row.rowNumber,
        id: content.id,
        status: "skipped",
        errors: [],
        notes: [
          ...notes,
          `Row ${keptRow} has the same ID, Question and Answer; that row is imported instead of this copy.`,
        ],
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

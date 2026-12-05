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
 * Two rows hold the same question when they ask the same thing, in the same way, and expect
 * the same answer — whatever IDs they happen to carry. The live bank accumulated six such
 * pairs by having the same sentences entered twice on consecutive days under two different ID
 * conventions, which produced two unrelated Targets, two schedules, and one sentence drilled
 * forever. Matching on content rather than on ID is the only thing that catches that.
 *
 * `type` is part of the fingerprint on purpose: a Production row and a Recognition row built
 * from one sentence test different abilities and are not duplicates of each other.
 */
function contentFingerprint(content: QuestionContent) {
  const normalize = (value: string) =>
    value.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
  return JSON.stringify([content.type, normalize(content.prompt), normalize(content.answer)]);
}

/** How much a row carries. Used only to break a tie between two identical questions. */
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
 * Which copy of a duplicated question to keep.
 *
 * Decided by the file alone and never by what is already stored, so the preview says the same
 * thing every time it runs and a kept row cannot flip to a skipped one between imports: the
 * later entry supersedes the earlier one, the fuller row wins a same-day tie, and the ID
 * settles anything still level. Rows sharing an ID never reach here, so the order is total.
 */
function supersedes(candidate: Candidate, incumbent: Candidate) {
  const byDate = candidate.content.dateAdded.getTime() - incumbent.content.dateAdded.getTime();
  if (byDate !== 0) return byDate > 0;
  const byFill = filledFieldCount(candidate.content) - filledFieldCount(incumbent.content);
  if (byFill !== 0) return byFill > 0;
  return candidate.content.id < incumbent.content.id;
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
  const idCounts = new Map<string, number>();
  for (const row of validated) {
    if (!row.content) continue;
    idCounts.set(row.content.id, (idCounts.get(row.content.id) ?? 0) + 1);
  }

  // Only rows that pass the ID check can win or lose a duplicate match; a row already being
  // skipped for a repeated ID shouldn't also displace someone else's copy.
  const candidates = validated.filter(
    (row): row is Candidate =>
      Boolean(row.content) && (idCounts.get(row.content!.id) ?? 0) === 1
  );

  const keptByFingerprint = new Map<string, Candidate>();
  for (const row of candidates) {
    const fingerprint = contentFingerprint(row.content);
    const incumbent = keptByFingerprint.get(fingerprint);
    if (!incumbent || supersedes(row, incumbent)) keptByFingerprint.set(fingerprint, row);
  }

  // Row number -> the copy kept in its place.
  const duplicateOf = new Map<number, { rowNumber: number; id: string }>();
  for (const row of candidates) {
    const kept = keptByFingerprint.get(contentFingerprint(row.content));
    if (kept && kept.rowNumber !== row.rowNumber) {
      duplicateOf.set(row.rowNumber, { rowNumber: kept.rowNumber, id: kept.content.id });
    }
  }

  // Labels and skills are resolved from the rows that survive, so a copy about to be skipped
  // can't name the Target it was never going to contribute to.
  const surviving = candidates.filter((row) => !duplicateOf.has(row.rowNumber));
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

    // The same question under a second ID: skipped, so it can't become a second Target with a
    // schedule of its own. Nothing is deleted here — an import only ever declines to write.
    const keptInstead = duplicateOf.get(row.rowNumber);
    if (keptInstead) {
      const duplicateNotes = [
        `Same question as ${keptInstead.id} on row ${keptInstead.rowNumber}, which is kept instead of this row.`,
      ];
      if (existing.has(content.id)) {
        duplicateNotes.push(
          `An earlier import already stored this copy as ${content.id}; skipping it here will not remove it.`
        );
      }
      return {
        rowNumber: row.rowNumber,
        id: content.id,
        status: "skipped",
        errors: [],
        notes: [...notes, ...duplicateNotes],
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

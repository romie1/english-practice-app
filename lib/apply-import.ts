import { prisma } from "@/lib/prisma";
import { hashQuestionContent, type QuestionContent } from "@/lib/question-content";
import type { ClassifiedRow } from "@/lib/import-diff";

/**
 * Writes the rows an ImportPlan classified as New or Updated.
 *
 * The whole point of this module is what it does NOT write. Every `update` below lists
 * content columns only; review state (streak, stage, status, nextDueAt, counts, lastResult)
 * is never named, so a re-import cannot disturb it (spec §12). Adding a field here that
 * belongs to the review engine would silently break that guarantee.
 */

function contentColumns(content: QuestionContent) {
  return {
    targetId: content.targetId,
    type: content.type,
    prompt: content.prompt,
    answer: content.answer,
    acceptedAnswers: content.acceptedAnswers,
    choiceA: content.choiceA,
    choiceB: content.choiceB,
    choiceC: content.choiceC,
    choiceD: content.choiceD,
    correctOption: content.correctOption,
    hint: content.hint,
    explanation: content.explanation,
    noteTitle: content.noteTitle,
    noteUrl: content.noteUrl,
    relatedNoteTitle: content.relatedNoteTitle,
    relatedNoteUrl: content.relatedNoteUrl,
    dateAdded: content.dateAdded,
    contentHash: hashQuestionContent(content),
  };
}

export type ApplyResult = { created: number; updated: number };

const TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 180_000 };

export async function applyImportPlan(rows: ClassifiedRow[]): Promise<ApplyResult> {
  const writable = rows.filter(
    (row): row is ClassifiedRow & { content: QuestionContent } =>
      (row.status === "new" || row.status === "updated") && Boolean(row.content)
  );

  if (writable.length === 0) return { created: 0, updated: 0 };

  // One transaction so a failure part-way leaves nothing half-imported.
  //
  // Prisma's default interactive-transaction budget is 5s, which a real import blows through:
  // a few hundred rows means a few hundred sequential round trips to a Supabase region that
  // may be far away (224 rows took ~6s, and the transaction expired mid-write). The budget is
  // raised rather than the work split up, because partial imports are the one outcome the
  // preview gate exists to prevent. If the bank ever reaches thousands of rows, replace the
  // per-row upserts with a bulk `INSERT ... ON CONFLICT` instead of raising this again.
  return prisma.$transaction(async (tx) => {
    // Targets first — questions reference them. Deduplicated so a file with several
    // variations of one Target issues a single upsert per Target.
    const targets = new Map<string, { label: string; skill: QuestionContent["skill"] }>();
    for (const row of writable) {
      targets.set(row.content.targetId, {
        label: row.content.targetLabel,
        skill: row.content.skill,
      });
    }

    for (const [id, target] of targets) {
      await tx.target.upsert({
        where: { id },
        // Content only: an existing Target keeps its stage, streak, status and due date.
        update: { label: target.label, skill: target.skill },
        create: { id, label: target.label, skill: target.skill },
      });
    }

    let created = 0;
    let updated = 0;

    for (const row of writable) {
      const columns = contentColumns(row.content);

      if (row.status === "new") {
        await tx.question.create({ data: { id: row.content.id, ...columns } });
        created += 1;
      } else {
        await tx.question.update({ where: { id: row.content.id }, data: columns });
        updated += 1;
      }
    }

    return { created, updated };
  }, TRANSACTION_OPTIONS);
}

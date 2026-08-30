import { prisma } from "@/lib/prisma";
import { AttemptResult, TargetStatus } from "@/generated/prisma/enums";

export const PRACTICE_MODES = ["due", "mistakes", "date", "random", "target"] as const;
export type PracticeMode = (typeof PRACTICE_MODES)[number];

export const MODE_LABELS: Record<PracticeMode, { title: string; description: string }> = {
  due: {
    title: "Due review",
    description: "Targets scheduled for today or overdue.",
  },
  mistakes: {
    title: "Recent mistakes",
    description: "Questions you last got wrong or almost right.",
  },
  date: {
    title: "By date added",
    description: "Everything added on a particular day.",
  },
  random: {
    title: "Random",
    description: "A shuffled set drawn from the whole bank.",
  },
  target: {
    title: "By target",
    description: "One knowledge point and all of its variations.",
  },
};

const SESSION_SIZE = 20;

export type QueuedQuestion = Awaited<ReturnType<typeof getQueue>>[number];

function shuffle<T>(items: T[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Picks one question per Target: the least-seen variation, breaking ties on the oldest
 * review (spec §5). Keeps a session from drilling the same wording repeatedly when a
 * Target has several variations.
 */
function leastSeenPerTarget<T extends { targetId: string; timesShown: number; lastReviewedAt: Date | null }>(
  questions: T[]
) {
  const best = new Map<string, T>();

  for (const question of questions) {
    const current = best.get(question.targetId);
    if (!current) {
      best.set(question.targetId, question);
      continue;
    }
    const seenLess = question.timesShown < current.timesShown;
    const sameButOlder =
      question.timesShown === current.timesShown &&
      (question.lastReviewedAt?.getTime() ?? 0) < (current.lastReviewedAt?.getTime() ?? 0);

    if (seenLess || sameButOlder) best.set(question.targetId, question);
  }

  return [...best.values()];
}

const questionSelect = {
  include: { target: { select: { id: true, label: true, status: true, stage: true, streak: true } } },
} as const;

export async function getQueue(mode: PracticeMode, option?: string) {
  const now = new Date();

  if (mode === "mistakes") {
    // Question-level, not Target-level (spec §13) — every variation you got wrong.
    return prisma.question.findMany({
      where: { lastResult: { in: [AttemptResult.INCORRECT, AttemptResult.ALMOST] } },
      orderBy: { lastReviewedAt: "desc" },
      take: SESSION_SIZE,
      ...questionSelect,
    });
  }

  if (mode === "date" && option) {
    const start = new Date(`${option}T00:00:00.000Z`);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);
    return prisma.question.findMany({
      where: { dateAdded: { gte: start, lt: end } },
      orderBy: { id: "asc" },
      take: SESSION_SIZE,
      ...questionSelect,
    });
  }

  if (mode === "target" && option) {
    return prisma.question.findMany({
      where: { targetId: option },
      orderBy: { timesShown: "asc" },
      ...questionSelect,
    });
  }

  if (mode === "due") {
    // A Target is eligible when it's scheduled and due, or has never been reviewed at all.
    const questions = await prisma.question.findMany({
      where: {
        target: {
          OR: [{ nextDueAt: { lte: now } }, { status: TargetStatus.NEW }],
        },
      },
      ...questionSelect,
    });
    return leastSeenPerTarget(questions).slice(0, SESSION_SIZE);
  }

  // random — spec §5 asks for shuffled order so position isn't memorized.
  const questions = await prisma.question.findMany({ ...questionSelect });
  return shuffle(leastSeenPerTarget(questions)).slice(0, SESSION_SIZE);
}

export async function getModeCounts() {
  const now = new Date();
  const [due, mistakes, total] = await Promise.all([
    prisma.target.count({ where: { OR: [{ nextDueAt: { lte: now } }, { status: TargetStatus.NEW }] } }),
    prisma.question.count({
      where: { lastResult: { in: [AttemptResult.INCORRECT, AttemptResult.ALMOST] } },
    }),
    prisma.question.count(),
  ]);
  return { due, mistakes, total };
}

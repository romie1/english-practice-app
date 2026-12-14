import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { AttemptResult, TargetStatus } from "@/generated/prisma/enums";
import type { QueueFilters } from "@/lib/filters";

export type { QueueFilters };

export const PRACTICE_MODES = ["due", "mistakes", "date", "random", "target", "browse"] as const;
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
  browse: {
    title: "Browse / self-test",
    description: "A list you read at your own pace, answers hidden until you reveal them.",
  },
};

const SESSION_SIZE = 20;
const BROWSE_SIZE = 100;

// --- filters (spec §10) -----------------------------------------------------------------
// Types and query-string helpers live in lib/filters.ts so the Client Component filter bar
// can share them without pulling Prisma into the browser bundle.

function endOfDay(date: string) {
  const end = new Date(`${date}T00:00:00.000Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  return end;
}

/**
 * Filters apply to every mode, so they are built once here rather than repeated per branch.
 * Mode-specific conditions are ANDed on top by the caller.
 */
function filterWhere(filters: QueueFilters): Prisma.QuestionWhereInput {
  const where: Prisma.QuestionWhereInput = {};

  if (filters.type) where.type = filters.type;
  if (filters.targetId) where.targetId = filters.targetId;

  // Skill and Mastery Status live on the Target, not the Question.
  if (filters.skill || filters.status) {
    where.target = {
      ...(filters.skill ? { skill: filters.skill } : {}),
      ...(filters.status ? { status: filters.status } : {}),
    };
  }

  if (filters.from || filters.to) {
    where.dateAdded = {
      ...(filters.from ? { gte: new Date(`${filters.from}T00:00:00.000Z`) } : {}),
      // `to` includes the whole day, so it compares against the start of the next one.
      ...(filters.to ? { lt: endOfDay(filters.to) } : {}),
    };
  }

  return where;
}

function and(
  ...clauses: Array<Prisma.QuestionWhereInput | undefined>
): Prisma.QuestionWhereInput {
  const parts = clauses.filter((clause): clause is Prisma.QuestionWhereInput => Boolean(clause));
  return parts.length === 1 ? parts[0] : { AND: parts };
}

// --- queue building ---------------------------------------------------------------------

export type QueuedQuestion = Awaited<ReturnType<typeof getQueue>>[number];

function shuffle<T>(items: T[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

type RankableQuestion = {
  targetId: string;
  timesShown: number;
  correctCount: number;
  lastResult: AttemptResult | null;
  lastReviewedAt: Date | null;
};

/**
 * Orders the variations of one Target by how much each is worth showing (spec §4), best
 * first. The spec names three preferences without a strict precedence, so they are applied
 * in the order that keeps a Target from looking mastered on the strength of one sentence:
 *
 *   1. never yet answered correctly — unfinished business outranks everything;
 *   2. least seen — spreads practice across variations instead of drilling one;
 *   3. recently missed — a wrong answer should come back before a stale right one;
 *   4. least recently reviewed — a stable tiebreak, so order never depends on row order.
 */
function variationRank(question: RankableQuestion): [number, number, number, number] {
  const neverCorrect = question.correctCount === 0 ? 0 : 1;
  const recentlyMissed =
    question.lastResult === AttemptResult.INCORRECT || question.lastResult === AttemptResult.ALMOST
      ? 0
      : 1;
  return [
    neverCorrect,
    question.timesShown,
    recentlyMissed,
    question.lastReviewedAt?.getTime() ?? 0,
  ];
}

function compareVariations(a: RankableQuestion, b: RankableQuestion) {
  const left = variationRank(a);
  const right = variationRank(b);
  for (let i = 0; i < left.length; i++) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return 0;
}

/** Picks the single best variation per Target, so one session never repeats a knowledge point. */
function bestPerTarget<T extends RankableQuestion>(questions: T[]) {
  const best = new Map<string, T>();
  for (const question of questions) {
    const current = best.get(question.targetId);
    if (!current || compareVariations(question, current) < 0) {
      best.set(question.targetId, question);
    }
  }
  return [...best.values()];
}

const questionSelect = {
  include: {
    target: {
      select: { id: true, label: true, skill: true, status: true, stage: true, streak: true },
    },
  },
} as const;

/** A Target is eligible for Due Review when it is scheduled and due, or never reviewed at all. */
function dueTargetWhere(now: Date): Prisma.QuestionWhereInput {
  return { target: { OR: [{ nextDueAt: { lte: now } }, { status: TargetStatus.NEW }] } };
}

export async function getQueue(mode: PracticeMode, option?: string, filters: QueueFilters = {}) {
  const now = new Date();
  const base = filterWhere(filters);

  if (mode === "mistakes") {
    // Question-level, not Target-level (spec §10) — every variation you got wrong.
    return prisma.question.findMany({
      where: and(base, { lastResult: { in: [AttemptResult.INCORRECT, AttemptResult.ALMOST] } }),
      orderBy: { lastReviewedAt: "desc" },
      take: SESSION_SIZE,
      ...questionSelect,
    });
  }

  if (mode === "browse") {
    // Self-test is a reading list, not a drill: every variation is listed, newest first, and
    // no Target is collapsed down to a single question.
    return prisma.question.findMany({
      where: base,
      orderBy: [{ dateAdded: "desc" }, { id: "asc" }],
      take: BROWSE_SIZE,
      ...questionSelect,
    });
  }

  if (mode === "date") {
    // The chosen day narrows whatever the Date Added filter already allows.
    const day = option
      ? { dateAdded: { gte: new Date(`${option}T00:00:00.000Z`), lt: endOfDay(option) } }
      : undefined;
    return prisma.question.findMany({
      where: and(base, day),
      orderBy: { id: "asc" },
      take: SESSION_SIZE,
      ...questionSelect,
    });
  }

  if (mode === "target") {
    const questions = await prisma.question.findMany({
      where: and(base, option ? { targetId: option } : undefined),
      ...questionSelect,
    });
    // All variations of the one Target, best-first rather than collapsed to a single card.
    return questions.sort(compareVariations).slice(0, SESSION_SIZE);
  }

  if (mode === "due") {
    const questions = await prisma.question.findMany({
      where: and(base, dueTargetWhere(now)),
      ...questionSelect,
    });
    return bestPerTarget(questions).slice(0, SESSION_SIZE);
  }

  // random — spec §10 asks for shuffled order so position is not memorized.
  const questions = await prisma.question.findMany({ where: base, ...questionSelect });
  return shuffle(bestPerTarget(questions)).slice(0, SESSION_SIZE);
}

export async function getModeCounts(filters: QueueFilters = {}) {
  const now = new Date();
  const base = filterWhere(filters);

  const [dueTargets, mistakes, total] = await Promise.all([
    // Counted over Questions so the filter set applies, then reduced to distinct Targets —
    // Due Review practises one card per Target, so that is what the count should promise.
    prisma.question
      .groupBy({ by: ["targetId"], where: and(base, dueTargetWhere(now)) })
      .then((rows) => rows.length),
    prisma.question.count({
      where: and(base, { lastResult: { in: [AttemptResult.INCORRECT, AttemptResult.ALMOST] } }),
    }),
    prisma.question.count({ where: base }),
  ]);

  return { due: dueTargets, mistakes, total };
}

/** The days that actually have questions, newest first — drives the By Date Added picker. */
export async function getDateAddedBuckets(filters: QueueFilters = {}) {
  const questions = await prisma.question.findMany({
    where: filterWhere(filters),
    select: { dateAdded: true },
  });

  const byDay = new Map<string, number>();
  for (const { dateAdded } of questions) {
    const day = dateAdded.toISOString().slice(0, 10);
    byDay.set(day, (byDay.get(day) ?? 0) + 1);
  }

  return [...byDay.entries()]
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Targets with a question count, for the Target filter and the By Target mode. */
export async function getTargetOptions() {
  return prisma.target.findMany({
    select: {
      id: true,
      label: true,
      skill: true,
      status: true,
      _count: { select: { questions: true } },
    },
    orderBy: { id: "asc" },
  });
}

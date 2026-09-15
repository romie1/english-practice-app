import { QuestionType, Skill, TargetStatus } from "@/generated/prisma/enums";

/**
 * The shared filter set (spec §10): Question Type, Skill, Date Added, Target, Mastery Status.
 *
 * Deliberately separate from lib/queue.ts: the filter bar is a Client Component, and
 * lib/queue.ts imports Prisma, which cannot be bundled for the browser. Only the types and
 * the pure query-string helpers live here, so both sides can share them.
 */

export type QueueFilters = {
  type?: QuestionType;
  skill?: Skill;
  targetId?: string;
  status?: TargetStatus;
  /** Inclusive yyyy-mm-dd bounds on Date Added. */
  from?: string;
  to?: string;
};

/** Parses a raw query string into a typed, validated filter set. Unknown values are dropped. */
export function parseFilters(params: Record<string, string | undefined>): QueueFilters {
  const filters: QueueFilters = {};

  if (params.type && params.type in QuestionType) filters.type = params.type as QuestionType;
  if (params.skill && params.skill in Skill) filters.skill = params.skill as Skill;
  if (params.status && params.status in TargetStatus)
    filters.status = params.status as TargetStatus;
  if (params.targetId) filters.targetId = params.targetId;
  if (params.from && !Number.isNaN(Date.parse(params.from))) filters.from = params.from;
  if (params.to && !Number.isNaN(Date.parse(params.to))) filters.to = params.to;

  return filters;
}

/** True when at least one filter is active — drives the "clear filters" affordance. */
export function hasFilters(filters: QueueFilters) {
  return Object.values(filters).some(Boolean);
}

export function filtersToQuery(filters: QueueFilters) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, String(value));
  }
  return query;
}

/** Appends the active filters to a mode link so a session inherits the current filter set. */
export function withFilters(href: string, filters: QueueFilters) {
  const query = filtersToQuery(filters).toString();
  if (!query) return href;
  return `${href}${href.includes("?") ? "&" : "?"}${query}`;
}

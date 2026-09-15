"use client";

import { usePathname, useRouter } from "next/navigation";
import { QuestionType, Skill, TargetStatus } from "@/generated/prisma/enums";
import { getStatusLabel } from "@/lib/review";
import { filtersToQuery, hasFilters, type QueueFilters } from "@/lib/filters";

/**
 * The shared filter set (spec §10): Question Type, Skill, Date Added, Target, Mastery Status.
 *
 * Filters live in the query string rather than component state, so they survive a reload,
 * can be linked to, and — critically — are read by the server component that builds the
 * queue. The bar never fetches anything itself; it only rewrites the URL.
 */

export const TYPE_LABELS: Record<QuestionType, string> = {
  PRODUCTION: "Production",
  RECOGNITION: "Recognition",
  CHOICE: "Choice",
};

export const SKILL_LABELS: Record<Skill, string> = {
  VOCABULARY: "Vocabulary",
  PHRASE: "Phrase",
  PATTERN: "Pattern",
  GRAMMAR: "Grammar",
  SYNONYM: "Synonym",
  CONFUSABLE: "Confusable",
};

export type TargetOption = { id: string; label: string };

const selectStyles =
  "w-full rounded-xl border border-gunmetal-700 bg-gunmetal-950/80 px-3 py-2 text-sm text-white outline-none focus:border-ice-400/60";

const fieldLabelStyles = "block text-xs uppercase tracking-[0.2em] text-gunmetal-400";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className={fieldLabelStyles}>{label}</span>
      {children}
    </label>
  );
}

export function FilterBar({
  filters,
  targets,
}: {
  filters: QueueFilters;
  targets: TargetOption[];
}) {
  const router = useRouter();
  const pathname = usePathname();

  // Replace rather than push: flipping through filters shouldn't bury the previous page
  // under a dozen history entries.
  function apply(next: QueueFilters) {
    const query = filtersToQuery(next).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function set<K extends keyof QueueFilters>(key: K, value: string) {
    apply({ ...filters, [key]: value || undefined });
  }

  return (
    <div className="rounded-2xl border border-gunmetal-800 bg-gunmetal-900/70 p-5">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-gunmetal-300">
          Filters
        </h2>
        {hasFilters(filters) ? (
          <button
            type="button"
            onClick={() => apply({})}
            className="text-xs font-semibold text-ice-300 underline-offset-4 hover:underline"
          >
            Clear all
          </button>
        ) : null}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Question type">
          <select
            className={selectStyles}
            value={filters.type ?? ""}
            onChange={(event) => set("type", event.target.value)}
          >
            <option value="">Any type</option>
            {Object.values(QuestionType).map((type) => (
              <option key={type} value={type}>
                {TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Skill">
          <select
            className={selectStyles}
            value={filters.skill ?? ""}
            onChange={(event) => set("skill", event.target.value)}
          >
            <option value="">Any skill</option>
            {Object.values(Skill).map((skill) => (
              <option key={skill} value={skill}>
                {SKILL_LABELS[skill]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Mastery status">
          <select
            className={selectStyles}
            value={filters.status ?? ""}
            onChange={(event) => set("status", event.target.value)}
          >
            <option value="">Any status</option>
            {Object.values(TargetStatus).map((status) => (
              <option key={status} value={status}>
                {getStatusLabel(status)}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Target">
          <select
            className={selectStyles}
            value={filters.targetId ?? ""}
            onChange={(event) => set("targetId", event.target.value)}
          >
            <option value="">Any target</option>
            {targets.map((target) => (
              <option key={target.id} value={target.id}>
                {target.id} · {target.label}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Added from">
          <input
            type="date"
            className={selectStyles}
            value={filters.from ?? ""}
            onChange={(event) => set("from", event.target.value)}
          />
        </Field>

        <Field label="Added to">
          <input
            type="date"
            className={selectStyles}
            value={filters.to ?? ""}
            onChange={(event) => set("to", event.target.value)}
          />
        </Field>
      </div>
    </div>
  );
}

/**
 * Read-only echo of the active filters, for pages that inherit a filter set but shouldn't
 * offer to change it mid-session (the practice screen).
 */
export function FilterSummary({
  filters,
  className = "",
}: {
  filters: QueueFilters;
  className?: string;
}) {
  if (!hasFilters(filters)) return null;

  const chips: string[] = [];
  if (filters.type) chips.push(TYPE_LABELS[filters.type]);
  if (filters.skill) chips.push(SKILL_LABELS[filters.skill]);
  if (filters.status) chips.push(getStatusLabel(filters.status));
  if (filters.targetId) chips.push(filters.targetId);
  if (filters.from) chips.push(`from ${filters.from}`);
  if (filters.to) chips.push(`to ${filters.to}`);

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`.trim()}>
      <span className="text-xs uppercase tracking-[0.2em] text-gunmetal-500">Filtered by</span>
      {chips.map((chip) => (
        <span
          key={chip}
          className="rounded-full border border-gunmetal-700 px-3 py-1 text-xs text-gunmetal-200"
        >
          {chip}
        </span>
      ))}
    </div>
  );
}

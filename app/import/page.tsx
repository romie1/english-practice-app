"use client";

import { useRef, useState } from "react";
import { Button, Card, FeedbackBanner, PageHero } from "@/components/site-shell";

type RowStatus = "new" | "updated" | "unchanged" | "skipped" | "error";

type ClassifiedRow = {
  rowNumber: number;
  id: string;
  status: RowStatus;
  errors: { field: string; message: string }[];
  notes: string[];
};

type Preview = {
  applied: boolean;
  counts: Record<RowStatus, number>;
  writeCount: number;
  sheetName: string;
  totalRows: number;
  rows: ClassifiedRow[];
};

type Applied = {
  applied: true;
  created: number;
  updated: number;
  counts: Record<RowStatus, number>;
};

const STATUS_ORDER: RowStatus[] = ["error", "skipped", "updated", "new", "unchanged"];

const STATUS_META: Record<RowStatus, { label: string; note: string; chip: string; tone: string }> = {
  new: {
    label: "New",
    note: "Not in the app yet",
    chip: "border-ice-400/35 bg-ice-400/10 text-ice-300",
    tone: "text-ice-300",
  },
  updated: {
    label: "Updated",
    note: "Content changed",
    chip: "border-amber-400/35 bg-amber-400/10 text-amber-300",
    tone: "text-amber-300",
  },
  unchanged: {
    label: "Unchanged",
    note: "Identical — skipped",
    chip: "border-gunmetal-700 text-gunmetal-400",
    tone: "text-gunmetal-400",
  },
  skipped: {
    label: "Skipped",
    note: "Duplicate ID in file",
    chip: "border-gunmetal-700 text-gunmetal-400",
    tone: "text-gunmetal-400",
  },
  error: {
    label: "Error",
    note: "Fix and re-import",
    chip: "border-flare-400/35 bg-flare-400/10 text-flare-300",
    tone: "text-flare-300",
  },
};

export default function ImportPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [applied, setApplied] = useState<Applied | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<RowStatus | null>(null);

  function reset() {
    setPreview(null);
    setApplied(null);
    setError(null);
    setFilter(null);
  }

  async function send(mode: "preview" | "apply") {
    if (!file) return;
    setBusy(true);
    setError(null);

    const body = new FormData();
    body.append("file", file);
    body.append("mode", mode);

    try {
      const response = await fetch("/api/import", { method: "POST", body });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "The import failed.");
        setPreview(null);
      } else if (mode === "apply") {
        setApplied(data);
      } else {
        setPreview(data);
      }
    } catch {
      setError("Couldn't reach the server.");
    } finally {
      setBusy(false);
    }
  }

  const visibleRows =
    preview?.rows.filter((row) => !filter || row.status === filter) ?? [];

  const sortedRows = [...visibleRows].sort(
    (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.rowNumber - b.rowNumber
  );

  return (
    <main className="space-y-8">
      <PageHero
        eyebrow="Import"
        title="Import the exam bank from a CSV or spreadsheet."
        description="Notion CSV exports and .xlsx workbooks both work. Columns are matched by exact header name — no manual mapping. Nothing is written until you review what changes and confirm."
      />

      <Card
        title="Choose a file"
        description="A Notion Exam Bank .csv, or an .xlsx workbook with an “Exam Bank” sheet. Re-importing the same file changes nothing."
      >
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="block w-full max-w-md text-sm text-gunmetal-300 file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-gunmetal-800 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-gunmetal-700"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              reset();
            }}
          />
          <Button onClick={() => send("preview")} disabled={!file || busy}>
            {busy && !applied ? "Checking..." : "Check file"}
          </Button>
        </div>

        {error ? (
          <div className="mt-4">
            <FeedbackBanner tone="error" title="Couldn't import this file" message={error} />
          </div>
        ) : null}
      </Card>

      {applied ? (
        <Card
          title={`${applied.created + applied.updated} change${applied.created + applied.updated === 1 ? "" : "s"} applied`}
          description="Review history was preserved throughout — the import writes content columns only."
        >
          <ul className="mt-3 space-y-1 text-sm text-gunmetal-300">
            <li>{applied.created} question{applied.created === 1 ? "" : "s"} created.</li>
            <li>{applied.updated} updated.</li>
            <li>{applied.counts.unchanged} unchanged, nothing rewritten.</li>
            {applied.counts.error + applied.counts.skipped > 0 ? (
              <li className="text-flare-300">
                {applied.counts.error + applied.counts.skipped} row
                {applied.counts.error + applied.counts.skipped === 1 ? "" : "s"} not imported — fix
                the source and import again.
              </li>
            ) : null}
          </ul>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => {
              setFile(null);
              if (inputRef.current) inputRef.current.value = "";
              reset();
            }}
          >
            Import another file
          </Button>
        </Card>
      ) : null}

      {preview && !applied ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {STATUS_ORDER.map((status) => {
              const meta = STATUS_META[status];
              const isActive = filter === status;
              return (
                <button
                  key={status}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setFilter(isActive ? null : status)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    isActive
                      ? "border-ice-400/60 bg-gunmetal-800"
                      : "border-gunmetal-800 bg-gunmetal-900/70 hover:border-gunmetal-700"
                  }`}
                >
                  <p className={`text-2xl font-bold tabular-nums ${meta.tone}`}>
                    {preview.counts[status]}
                  </p>
                  <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-gunmetal-300">
                    {meta.label}
                  </p>
                  <p className="mt-0.5 text-xs text-gunmetal-500">{meta.note}</p>
                </button>
              );
            })}
          </div>

          <Card
            title="Rows"
            description={
              filter
                ? `Showing ${STATUS_META[filter].label.toLowerCase()} rows only — click the tile again to show all.`
                : `${preview.totalRows} rows read from “${preview.sheetName}”. Problems are listed first.`
            }
          >
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[42rem] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-gunmetal-800 text-left text-xs uppercase tracking-[0.1em] text-gunmetal-500">
                    <th className="py-2 pr-4 font-semibold">Status</th>
                    <th className="py-2 pr-4 font-semibold">Row</th>
                    <th className="py-2 pr-4 font-semibold">ID</th>
                    <th className="py-2 font-semibold">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((row) => {
                    const meta = STATUS_META[row.status];
                    return (
                      <tr key={`${row.rowNumber}-${row.id}`} className="border-b border-gunmetal-800/60 align-top">
                        <td className="py-3 pr-4">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.chip}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-3 pr-4 tabular-nums text-gunmetal-400">{row.rowNumber}</td>
                        <td className="py-3 pr-4 font-mono text-xs text-white">
                          {row.id || <span className="italic text-gunmetal-500">no ID</span>}
                        </td>
                        <td className="py-3 text-gunmetal-300">
                          {row.errors.map((e) => (
                            <p key={e.field + e.message} className="text-flare-300">
                              <span className="font-semibold">{e.field}</span> — {e.message}
                            </p>
                          ))}
                          {row.notes.map((note) => (
                            <p key={note} className="text-gunmetal-400">
                              {note}
                            </p>
                          ))}
                          {row.errors.length === 0 && row.notes.length === 0 ? (
                            <span className="text-gunmetal-500">—</span>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                  {sortedRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-gunmetal-500">
                        No rows in this group.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="flex flex-wrap items-center gap-4">
            <Button onClick={() => send("apply")} disabled={busy || preview.writeCount === 0}>
              {busy
                ? "Applying..."
                : preview.writeCount === 0
                  ? "Nothing to apply"
                  : `Apply ${preview.writeCount} change${preview.writeCount === 1 ? "" : "s"}`}
            </Button>
            <p className="text-sm text-gunmetal-400">
              {preview.counts.unchanged} unchanged
              {preview.counts.error + preview.counts.skipped > 0
                ? ` · ${preview.counts.error + preview.counts.skipped} will not be imported`
                : ""}
            </p>
          </div>
        </>
      ) : null}
    </main>
  );
}

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { applyImportPlan } from "@/lib/apply-import";
import { parseCsv } from "@/lib/csv-import";
import { buildImportPlan, type ExistingQuestion } from "@/lib/import-diff";
import { ImportFileError, toValidatorInput, type ParsedTable } from "@/lib/import-table";
import { parseWorkbook } from "@/lib/xlsx-import";

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Both phases of the import run through here.
 *
 * `mode: "preview"` validates and diffs without writing; `mode: "apply"` re-parses and
 * re-diffs the same file before writing. Re-deriving the plan at apply time (rather than
 * trusting a plan posted back by the browser) means the write is always based on the real
 * current database, and the client cannot hand us rows we never validated.
 */
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const mode = String(form?.get("mode") ?? "preview");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Choose a .csv or .xlsx file to import." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "That file is larger than 5 MB. Split it into smaller batches." },
      { status: 413 }
    );
  }

  let parsed: ParsedTable;
  try {
    parsed = await parseImportFile(file);
  } catch (error) {
    const message =
      error instanceof ImportFileError ? error.message : "That file couldn't be read.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  // A missing required column would make every row fail for the same reason; report the
  // schema problem once instead of emitting one error per row.
  if (parsed.missingHeaders.length > 0) {
    return NextResponse.json(
      {
        error: `The file is missing required column${parsed.missingHeaders.length > 1 ? "s" : ""}: ${parsed.missingHeaders.join(", ")}. Column names are case-sensitive.`,
      },
      { status: 400 }
    );
  }

  if (parsed.rows.length === 0) {
    return NextResponse.json({ error: "That file has no data rows." }, { status: 400 });
  }

  const incoming = parsed.rows.map((row) => ({
    rowNumber: row.rowNumber,
    input: toValidatorInput(row.values),
  }));

  const ids = incoming.map((row) => String(row.input.id)).filter(Boolean);
  const existingRows = await prisma.question.findMany({
    where: { id: { in: ids } },
    select: { id: true, contentHash: true, targetId: true },
  });
  const existing = new Map<string, ExistingQuestion>(existingRows.map((row) => [row.id, row]));

  const plan = buildImportPlan(incoming, existing);

  if (mode === "apply") {
    const result = await applyImportPlan(plan.rows);
    return NextResponse.json({
      applied: true,
      ...result,
      counts: plan.counts,
      sheetName: parsed.sheetName,
      rows: plan.rows,
    });
  }

  return NextResponse.json({
    applied: false,
    counts: plan.counts,
    writeCount: plan.writeCount,
    sheetName: parsed.sheetName,
    totalRows: parsed.rows.length,
    rows: plan.rows,
  });
}

async function parseImportFile(file: File): Promise<ParsedTable> {
  const name = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();

  if (name.endsWith(".csv") || file.type === "text/csv" || file.type === "text/plain") {
    return parseCsv(buffer, file.name);
  }

  if (
    name.endsWith(".xlsx") ||
    file.type === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  ) {
    return parseWorkbook(buffer);
  }

  throw new ImportFileError("Choose a .csv or .xlsx file to import.");
}

import { unzipSync, strFromU8 } from "fflate";
import { XMLParser } from "fast-xml-parser";

/**
 * A deliberately small .xlsx reader.
 *
 * Why not a spreadsheet library: SheetJS's npm build is pinned at 0.18.5 with unfixed
 * prototype-pollution and ReDoS advisories in the very code path that parses uploads, and
 * exceljs cannot open openpyxl-generated workbooks like the sample (it builds its model in
 * zip-entry order and those files put [Content_Types].xml and _rels/.rels last). fflate
 * reads the zip central directory, so entry order is irrelevant, and the sheet format we
 * need — a flat grid of strings — is a small subset of the spec.
 */

export const SHEET_NAME = "Exam Bank";

// Exact, case-sensitive headers from spec §8, so import needs no manual mapping step.
export const REQUIRED_HEADERS = [
  "ID",
  "Target ID",
  "Date Added",
  "Type",
  "Question",
  "Answer",
  "Target",
  "Skill",
] as const;

export type RawRow = {
  /** 1-indexed spreadsheet row, so errors can point at a real place in the file. */
  rowNumber: number;
  values: Record<string, string>;
};

export type ParsedWorkbook = {
  rows: RawRow[];
  missingHeaders: string[];
  sheetName: string;
};

export class WorkbookError extends Error {}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  // Producers differ on namespace prefixes for the identical format — this sample writes
  // <x:workbook><x:sheet>, openpyxl writes <workbook><sheet>. Stripping prefixes lets one
  // set of lookups handle both. Note it also turns r:id into a plain id attribute.
  removeNSPrefix: true,
  // Elements that may legitimately appear once must still arrive as arrays, otherwise a
  // one-row sheet or one-cell row parses to a different shape than a larger one.
  isArray: (name) => ["sheet", "Relationship", "row", "c", "si", "r"].includes(name),
});

function asArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

/** "BC12" -> 55. Column letters are base-26 with A=1. */
function columnIndex(cellRef: string): number {
  const letters = cellRef.match(/^[A-Z]+/)?.[0] ?? "";
  let index = 0;
  for (const char of letters) index = index * 26 + (char.charCodeAt(0) - 64);
  return index;
}

/** Concatenates the text runs of one shared-string entry (rich text splits across runs). */
function sharedStringText(entry: unknown): string {
  if (entry === null || entry === undefined) return "";
  if (typeof entry === "string" || typeof entry === "number") return String(entry);

  const node = entry as Record<string, unknown>;
  if (node.t !== undefined && node.r === undefined) {
    const t = node.t as Record<string, unknown> | string | number;
    return typeof t === "object" && t !== null ? String((t as { "#text"?: unknown })["#text"] ?? "") : String(t);
  }

  return asArray(node.r as unknown[])
    .map((run) => {
      const t = (run as Record<string, unknown>).t;
      if (t === null || t === undefined) return "";
      return typeof t === "object" ? String((t as { "#text"?: unknown })["#text"] ?? "") : String(t);
    })
    .join("");
}

// Excel serial dates count days from 1899-12-30. Only applied to the Date Added column, so
// an ordinary number elsewhere is never silently reinterpreted as a date.
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
function serialToIsoDate(serial: number): string {
  return new Date(EXCEL_EPOCH_MS + Math.round(serial) * 86_400_000).toISOString().slice(0, 10);
}

type SheetCell = { column: number; value: string; isNumeric: boolean };

function readCell(cell: Record<string, unknown>, sharedStrings: string[]): SheetCell | null {
  const ref = String(cell["@_r"] ?? "");
  if (!ref) return null;

  const type = String(cell["@_t"] ?? "");
  const column = columnIndex(ref);

  if (type === "inlineStr") {
    const is = cell.is as Record<string, unknown> | undefined;
    return { column, value: sharedStringText(is), isNumeric: false };
  }

  const raw = cell.v;
  if (raw === undefined || raw === null) return { column, value: "", isNumeric: false };

  const text = typeof raw === "object" ? String((raw as { "#text"?: unknown })["#text"] ?? "") : String(raw);

  if (type === "s") {
    const index = Number(text);
    return { column, value: sharedStrings[index] ?? "", isNumeric: false };
  }
  if (type === "b") return { column, value: text === "1" ? "TRUE" : "FALSE", isNumeric: false };

  // No type attribute means numeric; "str"/"d" are already text.
  return { column, value: text, isNumeric: type === "" };
}

export async function parseWorkbook(buffer: ArrayBuffer): Promise<ParsedWorkbook> {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(buffer));
  } catch {
    throw new WorkbookError("That file couldn't be read as an .xlsx workbook.");
  }

  const read = (path: string) => (files[path] ? strFromU8(files[path]) : null);

  const workbookXml = read("xl/workbook.xml");
  if (!workbookXml) throw new WorkbookError("That file isn't a valid .xlsx workbook.");

  // Sheet name -> relationship id, then relationship id -> file path.
  const workbook = parser.parse(workbookXml);
  const sheetEntries = asArray(workbook?.workbook?.sheets?.sheet as Record<string, unknown>[]);
  if (sheetEntries.length === 0) throw new WorkbookError("The workbook has no sheets.");

  const relsXml = read("xl/_rels/workbook.xml.rels");
  const relTargets = new Map<string, string>();
  if (relsXml) {
    for (const rel of asArray(parser.parse(relsXml)?.Relationships?.Relationship as Record<string, unknown>[])) {
      relTargets.set(String(rel["@_Id"]), String(rel["@_Target"]));
    }
  }

  // Prefer the named sheet so a workbook with extra tabs (the sample has a Schema Guide)
  // imports the right one; fall back to the first sheet if it has been renamed.
  const chosen =
    sheetEntries.find((sheet) => String(sheet["@_name"]) === SHEET_NAME) ?? sheetEntries[0];
  const sheetName = String(chosen["@_name"] ?? "Sheet1");
  // removeNSPrefix has already reduced r:id to id.
  const relId = String(chosen["@_id"] ?? chosen["@_r:id"] ?? "");

  let target = relTargets.get(relId) ?? `worksheets/sheet${sheetEntries.indexOf(chosen) + 1}.xml`;
  target = target.replace(/^\/?xl\//, "").replace(/^\//, "");
  const sheetXml = read(`xl/${target}`);
  if (!sheetXml) throw new WorkbookError(`Couldn't read the “${sheetName}” sheet.`);

  const sharedXml = read("xl/sharedStrings.xml");
  const sharedStrings = sharedXml
    ? asArray(parser.parse(sharedXml)?.sst?.si as unknown[]).map(sharedStringText)
    : [];

  const sheet = parser.parse(sheetXml);
  const sheetRows = asArray(sheet?.worksheet?.sheetData?.row as Record<string, unknown>[]);

  // Row 1 is the header; everything after maps onto it by column position.
  const headerByColumn = new Map<number, string>();
  const dataRows: Array<{ rowNumber: number; cells: SheetCell[] }> = [];

  for (const row of sheetRows) {
    const rowNumber = Number(row["@_r"] ?? 0);
    const cells = asArray(row.c as Record<string, unknown>[])
      .map((cell) => readCell(cell, sharedStrings))
      .filter((cell): cell is SheetCell => cell !== null);

    if (rowNumber === 1) {
      for (const cell of cells) {
        const name = cell.value.trim();
        if (name) headerByColumn.set(cell.column, name);
      }
    } else if (rowNumber > 1) {
      dataRows.push({ rowNumber, cells });
    }
  }

  const present = new Set(headerByColumn.values());
  const missingHeaders = REQUIRED_HEADERS.filter((header) => !present.has(header));

  const rows: RawRow[] = [];
  for (const { rowNumber, cells } of dataRows) {
    const values: Record<string, string> = {};
    for (const header of headerByColumn.values()) values[header] = "";

    let hasContent = false;
    for (const cell of cells) {
      const header = headerByColumn.get(cell.column);
      if (!header) continue;

      let text = cell.value.trim();
      if (header === "Date Added" && cell.isNumeric && text) {
        const serial = Number(text);
        if (Number.isFinite(serial) && serial > 0) text = serialToIsoDate(serial);
      }

      values[header] = text;
      if (text) hasContent = true;
    }

    // Blank trailing rows are normal in hand-edited sheets, not errors.
    if (hasContent) rows.push({ rowNumber, values });
  }

  return { rows, missingHeaders, sheetName };
}

/** Maps spreadsheet headers onto the field names `validateQuestionContent` expects. */
export function toValidatorInput(values: Record<string, string>) {
  return {
    id: values["ID"] ?? "",
    targetId: values["Target ID"] ?? "",
    targetLabel: values["Target"] ?? "",
    skill: values["Skill"] ?? "",
    type: values["Type"] ?? "",
    prompt: values["Question"] ?? "",
    answer: values["Answer"] ?? "",
    acceptedAnswers: values["Accepted Answers"] ?? "",
    choiceA: values["Choice A"] ?? "",
    choiceB: values["Choice B"] ?? "",
    choiceC: values["Choice C"] ?? "",
    choiceD: values["Choice D"] ?? "",
    correctOption: values["Correct Option"] ?? "",
    hint: values["Hint"] ?? "",
    explanation: values["Explanation"] ?? "",
    noteTitle: values["Note Title"] ?? "",
    noteUrl: values["Note URL"] ?? "",
    relatedNoteTitle: values["Related Note Title"] ?? "",
    relatedNoteUrl: values["Related Note URL"] ?? "",
    dateAdded: values["Date Added"] ?? "",
  };
}

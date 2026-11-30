import {
  ImportFileError,
  missingRequiredHeaders,
  type ParsedTable,
  type RawRow,
} from "@/lib/import-table";

/**
 * RFC 4180 CSV reader for Notion "Export as CSV" exam-bank files.
 *
 * Quoted fields may contain commas, newlines, and escaped quotes (""). A UTF-8 BOM
 * from Windows/Notion exports is stripped. Completely blank rows are dropped.
 */
export function parseCsv(buffer: ArrayBuffer, sourceName = "CSV"): ParsedTable {
  let text = new TextDecoder("utf-8").decode(buffer);
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  const records = parseCsvRecords(text);
  if (records.length === 0) {
    return { rows: [], missingHeaders: missingRequiredHeaders([]), sheetName: sourceName };
  }

  const headers = records[0].map((header) => header.trim());
  const missingHeaders = missingRequiredHeaders(headers.filter(Boolean));

  const rows: RawRow[] = [];
  for (let index = 1; index < records.length; index++) {
    const cells = records[index];
    const values: Record<string, string> = {};
    for (const header of headers) {
      if (header) values[header] = "";
    }

    let hasContent = false;
    for (let column = 0; column < headers.length; column++) {
      const header = headers[column];
      if (!header) continue;
      const value = (cells[column] ?? "").trim();
      values[header] = value;
      if (value) hasContent = true;
    }

    if (hasContent) rows.push({ rowNumber: index + 1, values });
  }

  return { rows, missingHeaders, sheetName: sourceName };
}

function parseCsvRecords(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;

  const endRow = () => {
    row.push(field);
    field = "";
    const isTrailingBlank = row.length === 1 && row[0] === "";
    if (!isTrailingBlank) rows.push(row);
    row = [];
  };

  while (i < input.length) {
    const char = input[i];

    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += char;
      i += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }

    if (char === ",") {
      row.push(field);
      field = "";
      i += 1;
      continue;
    }

    if (char === "\r" || char === "\n") {
      if (char === "\r" && input[i + 1] === "\n") i += 1;
      endRow();
      i += 1;
      continue;
    }

    field += char;
    i += 1;
  }

  if (inQuotes) {
    throw new ImportFileError("That CSV has an unclosed quote.");
  }

  if (field.length > 0 || row.length > 0) endRow();

  return rows;
}

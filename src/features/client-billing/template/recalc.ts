import FormulaParser from "fast-formula-parser";
import type { CellValue, Workbook, Worksheet } from "exceljs";

/**
 * Works out every formula of the client's workbook again (as Excel does on opening it), after the
 * app has written a bill's figures into it: each formula cell gets its new result, so totals, GST,
 * MOP and the covering letter's links show this bill. `fixed` cells keep the value the app wrote even
 * where the template has a formula (e.g. a total the app works out itself). A formula the engine
 * can't read (a link to another file, `[1]...`) keeps the result saved in the file.
 */

type Plain = number | string | boolean | null;

const key = (sheet: string, row: number, col: number) => `${sheet}!${row}!${col}`;

/** A stored value as the formula engine wants it. */
export function plainValue(value: CellValue): Plain {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" || typeof value === "string" || typeof value === "boolean") return value;
  if (value instanceof Date) return value.getTime() / 86_400_000 + 25_569; // Excel's day number
  if (typeof value === "object") {
    const record = value as unknown as Record<string, unknown>;
    if ("result" in record) return plainValue(record.result as CellValue);
    if ("richText" in record && Array.isArray(record.richText)) return (record.richText as { text: string }[]).map((part) => part.text).join("");
    if ("text" in record) return String(record.text ?? "");
    if ("error" in record) return null;
  }
  return null;
}

/** A cell's value as Excel shows it (a formula's result, 0 included: ExcelJS's `value` leaves a 0 result out). */
export function cellPlain(cell: { value: CellValue; result?: unknown }): Plain {
  const value = cell.value as unknown;
  if (value && typeof value === "object" && ("formula" in value || "sharedFormula" in value)) return plainValue((cell.result ?? null) as CellValue);
  return plainValue(cell.value);
}

/** A cell's formula text, or "" (also for a shared formula whose first cell no longer holds it). */
export function formulaText(cell: { formula?: string }): string {
  try {
    return cell.formula ?? "";
  } catch {
    return "";
  }
}

const formulaOf = (sheet: Worksheet, row: number, col: number): string | null => {
  const cell = sheet.getCell(row, col);
  const value = cell.value as unknown as Record<string, unknown> | null;
  if (!value || typeof value !== "object") return null;
  if (!("formula" in value || "sharedFormula" in value)) return null;
  try {
    return cell.formula || null;
  } catch {
    // A shared formula whose first cell no longer holds it (the app wrote a value there): keep the saved result.
    return null;
  }
};

export function recalcWorkbook(workbook: Workbook, fixed: Set<string> = new Set()) {
  const byName = new Map<string, Worksheet>();
  for (const sheet of workbook.worksheets) {
    byName.set(sheet.name, sheet);
    byName.set(sheet.name.toLowerCase(), sheet);
    byName.set(sheet.name.trim().toLowerCase(), sheet);
  }
  const sheetOf = (name: string) => byName.get(name) ?? byName.get(name.toLowerCase()) ?? byName.get(name.trim().toLowerCase());
  const memo = new Map<string, Plain>();
  const busy = new Set<string>();
  let depth = 0;

  const valueAt = (sheet: Worksheet, row: number, col: number): Plain => {
    const id = key(sheet.name, row, col);
    if (memo.has(id)) return memo.get(id)!;
    const formula = fixed.has(id) ? null : formulaOf(sheet, row, col);
    if (!formula) {
      const plain = cellPlain(sheet.getCell(row, col));
      memo.set(id, plain);
      return plain;
    }
    if (busy.has(id)) return 0; // a circular link: Excel shows 0 too
    busy.add(id);
    let result: Plain = cellPlain(sheet.getCell(row, col));
    try {
      const out = parserAt(depth++).parse(formula, { sheet: sheet.name, row, col });
      if (typeof out === "number" || typeof out === "string" || typeof out === "boolean") result = out;
      else if (out === null || out === undefined) result = 0;
      else if (Array.isArray(out)) result = plainValue((out[0]?.[0] ?? null) as CellValue);
      // An Excel error (#REF!, a link to another file...) keeps what the file had.
    } catch {
      // keep the file's saved result
    } finally {
      depth--;
    }
    busy.delete(id);
    memo.set(id, result);
    return result;
  };

  const makeParser = () => new FormulaParser({
    onCell: ({ sheet, row, col }) => {
      const target = sheetOf(sheet);
      return target ? valueAt(target, row, col) : null;
    },
    onRange: ({ sheet, from, to }) => {
      const target = sheetOf(sheet);
      if (!target) return [[]];
      const lastRow = Math.min(to.row, Math.max(target.rowCount, from.row));
      const lastCol = Math.min(to.col, Math.max(target.columnCount, from.col));
      const rows: Plain[][] = [];
      for (let row = from.row; row <= lastRow; row++) {
        const line: Plain[] = [];
        for (let col = from.col; col <= lastCol; col++) line.push(valueAt(target, row, col));
        rows.push(line);
      }
      return rows;
    },
  });
  // A formula reads cells whose formulas are worked out on the way, and a parser can't be used again
  // while it is still reading one ("#ERROR!", which left the file's old result in the cell): one per level.
  const parsers: ReturnType<typeof makeParser>[] = [];
  const parserAt = (level: number) => (parsers[level] ??= makeParser());

  // Every formula cell gets its new result (the formula itself stays, for the Excel download).
  for (const sheet of workbook.worksheets) {
    sheet.eachRow({ includeEmpty: false }, (excelRow, row) => {
      excelRow.eachCell({ includeEmpty: false }, (cell, col) => {
        const formula = formulaOf(sheet, row, col);
        if (!formula) return;
        const result = valueAt(sheet, row, col);
        const id = key(sheet.name, row, col);
        const value = cell.value as unknown as Record<string, unknown>;
        if ("sharedFormula" in value) cell.value = { sharedFormula: value.sharedFormula as string, result: (fixed.has(id) ? cellPlain(cell) : result) as never };
        else cell.value = { formula, result: (fixed.has(id) ? cellPlain(cell) : result) as never };
      });
    });
  }
}

/** Marks a cell whose value the app sets itself (kept by recalcWorkbook). */
export const fixedKey = key;

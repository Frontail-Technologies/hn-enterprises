import type ExcelJS from "exceljs";

export type ExportColumn<T> = {
  label: string;
  getValue: (row: T) => string | number | boolean | null | undefined;
};

async function loadExcelJS() {
  const mod = await import("exceljs");
  return (mod.default ?? mod) as typeof ExcelJS;
}

const HEADER_FONT: Partial<ExcelJS.Font> = { bold: true, color: { argb: "FFFFFFFF" } };
const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF1F2937" },
};
const BORDER_STYLE: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFD1D5DB" } },
  left: { style: "thin", color: { argb: "FFD1D5DB" } },
  bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
  right: { style: "thin", color: { argb: "FFD1D5DB" } },
};

function columnWidth(label: string) {
  return Math.min(Math.max(label.length + 4, 12), 40);
}

function styleHeaderRow(row: ExcelJS.Row) {
  row.height = 20;
  row.eachCell((cell) => {
    cell.font = HEADER_FONT;
    cell.fill = HEADER_FILL;
    cell.border = BORDER_STYLE;
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });
}

function styleClientHeaderRow(row: ExcelJS.Row) {
  row.height = 42;
  row.eachCell((cell) => {
    cell.font = { bold: true, size: 11, name: "Calibri", color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFF7900" } };
    cell.border = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
}

function styleDataRow(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.border = BORDER_STYLE;
    cell.alignment = { vertical: "middle", wrapText: true };
  });
}

async function downloadWorkbook(filename: string, workbook: ExcelJS.Workbook) {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** First sheet of an .xlsx as objects keyed by the header row (cell text, trimmed). */
export async function readExcelRows(file: File): Promise<Record<string, string>[]> {
  const ExcelJSMod = await loadExcelJS();
  const workbook = new ExcelJSMod.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];
  const headers: string[] = [];
  sheet.getRow(1).eachCell((cell, column) => {
    headers[column] = cell.text.trim();
  });
  const rows: Record<string, string>[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const record: Record<string, string> = {};
    headers.forEach((header, column) => {
      if (header) record[header] = row.getCell(column).text.trim();
    });
    if (Object.values(record).some(Boolean)) rows.push(record);
  });
  return rows;
}

/**
 * Download rows as .xlsx. A "Sr. No." column comes first (1, 2, 3...) unless
 * `serial: false` - e.g. for a sheet that is filled in and imported back.
 */
export async function exportRowsToExcel<T>(filename: string, columns: ExportColumn<T>[], rows: T[], options: { serial?: boolean } = {}) {
  const serial = options.serial ?? true;
  const ExcelJSMod = await loadExcelJS();
  const workbook = new ExcelJSMod.Workbook();
  const sheet = workbook.addWorksheet("Sheet1");
  const headers = [...(serial ? ["Sr. No."] : []), ...columns.map((column) => column.label)];
  sheet.columns = headers.map((label) => ({ header: label, width: label === "Sr. No." ? 8 : columnWidth(label) }));
  styleHeaderRow(sheet.getRow(1));
  rows.forEach((row, index) => {
    const values = columns.map((column) => column.getValue(row) ?? "");
    const excelRow = sheet.addRow(serial ? [index + 1, ...values] : values);
    styleDataRow(excelRow);
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  await downloadWorkbook(filename, workbook);
}

/** One column of an import template. A plain string is a free-text column. */
export type TemplateColumn = {
  label: string;
  required?: boolean;
  /** Cells get a dropdown of these values; anything else is refused by Excel. */
  options?: readonly string[];
  /** false: a value outside the list only warns (e.g. a new project code). Default true. */
  strict?: boolean;
  type?: "text" | "date" | "number" | "yesno";
  /** Extra hint shown in the header's note. */
  note?: string;
  width?: number;
};

/** Rows of the template that get the dropdowns / checks. */
const TEMPLATE_ROWS = 1000;
const REQUIRED_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFB45309" } };
const YES_NO = ["Yes", "No"] as const;

function columnLetter(index: number) {
  let letter = "";
  for (let n = index; n > 0; n = Math.floor((n - 1) / 26)) letter = String.fromCharCode(65 + ((n - 1) % 26)) + letter;
  return letter;
}

/**
 * An empty import sheet: header row only, plus per column a dropdown
 * (values on a hidden "Lists" sheet), number / date checks, required headers
 * in amber, and a note on each header saying what it takes.
 */
export async function exportColumnTemplate(
  filename: string,
  columns: Array<string | TemplateColumn>,
  /** `clientHeader`: the client's own look (orange, centred, wrapped) and the columns' given widths. */
  options: { sheetName?: string; clientHeader?: boolean } = {},
) {
  const ExcelJSMod = await loadExcelJS();
  const workbook = new ExcelJSMod.Workbook();
  const sheet = workbook.addWorksheet(options.sheetName ?? "Sheet1");
  const specs = columns.map((column) => (typeof column === "string" ? { label: column } : column));
  sheet.columns = specs.map((spec) => ({ header: spec.label, width: spec.width ?? columnWidth(spec.label) }));
  if (options.clientHeader) styleClientHeaderRow(sheet.getRow(1));
  else styleHeaderRow(sheet.getRow(1));
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  let lists: ExcelJS.Worksheet | undefined;
  let listColumn = 0;

  specs.forEach((spec, index) => {
    const col = index + 1;
    const header = sheet.getRow(1).getCell(col);
    const choices = spec.type === "yesno" ? YES_NO : spec.options?.filter((option) => option.trim());
    const notes: string[] = [];
    if (spec.required) {
      header.fill = REQUIRED_FILL;
      notes.push("Required.");
    }

    let validation: ExcelJS.DataValidation | undefined;
    if (choices?.length) {
      lists ??= workbook.addWorksheet("Lists", { state: "veryHidden" });
      listColumn += 1;
      const letter = columnLetter(listColumn);
      choices.forEach((option, row) => {
        lists!.getCell(row + 1, listColumn).value = option;
      });
      validation = {
        type: "list",
        allowBlank: true,
        formulae: [`Lists!$${letter}$1:$${letter}$${choices.length}`],
        showErrorMessage: true,
        errorStyle: spec.strict === false ? "warning" : "stop",
        errorTitle: spec.label,
        error: spec.strict === false ? "This value is not in the list. Keep it anyway?" : "Pick a value from the list.",
      };
      const shown = choices.slice(0, 12).join(", ");
      notes.push(`Pick from the list: ${shown}${choices.length > 12 ? ", ..." : ""}`);
      if (!spec.width) sheet.getColumn(col).width = Math.max(columnWidth(spec.label), Math.min(Math.max(...choices.map((o) => o.length)) + 4, 40));
    } else if (spec.type === "number") {
      validation = {
        type: "decimal",
        operator: "greaterThanOrEqual",
        allowBlank: true,
        formulae: [-1e12],
        showErrorMessage: true,
        errorStyle: "warning",
        errorTitle: spec.label,
        error: "This should be a number. Keep it anyway?",
      };
      notes.push("Number.");
    } else if (spec.type === "date") {
      sheet.getColumn(col).numFmt = "dd-mm-yyyy";
      notes.push("Date, day first: DD-MM-YYYY (e.g. 05-11-2026).");
    }

    if (spec.note) notes.push(spec.note);
    if (notes.length) header.note = notes.join("\n");
    if (validation) {
      for (let row = 2; row <= TEMPLATE_ROWS + 1; row += 1) {
        sheet.getRow(row).getCell(col).dataValidation = validation;
      }
    }
  });

  await downloadWorkbook(filename, workbook);
}

export type GridCell = string | number | { value: string | number; bold?: boolean };

export async function exportGridToExcel(filename: string, grid: GridCell[][]) {
  const ExcelJSMod = await loadExcelJS();
  const workbook = new ExcelJSMod.Workbook();
  const sheet = workbook.addWorksheet("Sheet1");
  grid.forEach((rowCells) => {
    const excelRow = sheet.addRow(rowCells.map((cell) => (typeof cell === "object" ? cell.value : cell)));
    excelRow.eachCell((cell, colNumber) => {
      const source = rowCells[colNumber - 1];
      if (typeof source === "object" && source.bold) cell.font = { bold: true };
      cell.border = BORDER_STYLE;
      cell.alignment = { vertical: "middle", wrapText: true };
    });
  });
  sheet.columns.forEach((column) => {
    column.width = 24;
  });
  await downloadWorkbook(filename, workbook);
}

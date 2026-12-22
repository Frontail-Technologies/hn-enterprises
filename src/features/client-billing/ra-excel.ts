import type { Workbook, Worksheet } from "exceljs";
import { CHECK_LIST } from "./check-list";
import { PIPE_SIZES, shortDate, longDate, type RaBillView } from "./ra-bill";
import { MARKER_KEYS, MARKER_LABELS, SIV_MATERIALS } from "./types";

/**
 * The RA bill as the client's workbook (SAP BILL): their sheet names and layout, with the sheets linked
 * by formulas as theirs are: GST INVOICE holds the header (every title reads it), the LAYING /
 * COMMISSIONING and MARKER sheets total into FINAL MEASUREMENT SUMMARY, which gives AOM's current
 * quantities; AOP prices AOM; GST INVOICE / MOP / COVERING LETTER take AOP's totals; SIV totals feed FIM.
 * Amounts in words are written from the app's figures (Excel has no words function).
 */

const FONT = "Arial";
const thin = { style: "thin" as const };
const BORDER = { top: thin, left: thin, bottom: thin, right: thin };
const HEAD = "'GST INVOICE'";
const NUM = "#,##0.00";
const QTY = "#,##0.###";

type Cell = { formula: string; result?: number | string } | number | string | null;
const f = (formula: string, result?: number | string): Cell => ({ formula, result });

function col(index: number) {
  let name = "";
  let n = index;
  while (n > 0) {
    const rest = (n - 1) % 26;
    name = String.fromCharCode(65 + rest) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function sheetOf(workbook: Workbook, name: string, widths: number[], landscape = true) {
  const sheet = workbook.addWorksheet(name, { pageSetup: { orientation: landscape ? "landscape" : "portrait", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  sheet.columns = widths.map((width) => ({ width }));
  return sheet;
}

/** Writes a row of cells from column 1; returns the row number. */
function put(sheet: Worksheet, row: number, values: Cell[], style: { bold?: boolean; border?: boolean; number?: string; wrap?: boolean; size?: number; fill?: string } = {}) {
  values.forEach((value, index) => {
    if (value === undefined) return;
    const cell = sheet.getCell(row, index + 1);
    cell.value = value as never;
    cell.font = { name: FONT, size: style.size ?? 10, bold: style.bold };
    cell.alignment = { vertical: "middle", wrapText: style.wrap ?? true };
    if (style.border) cell.border = BORDER;
    if (typeof value === "number" || (value && typeof value === "object")) cell.numFmt = style.number ?? QTY;
    if (style.fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: style.fill } };
  });
  return row;
}

/** The client / consultant / contractor / LOA / RO block and the sheet title; returns the next free row. */
function titleBlock(sheet: Worksheet, view: RaBillView, title: string, span: number) {
  const h = view.header;
  [
    ["CLIENT", h.client],
    ["CONSULTANT", h.consultant],
    ["CONTRACTOR", h.contractor],
    ["LOA NO & DATE", h.loa],
    ["RO NO & DATE", h.ro],
  ].forEach(([label, value], index) => put(sheet, index + 1, [`${label}   : ${value}`], { wrap: false }));
  sheet.mergeCells(7, 1, 7, span);
  put(sheet, 7, [title], { bold: true, size: 12 });
  sheet.getCell(7, 1).alignment = { horizontal: "center" };
  put(sheet, 8, [f(`${HEAD}!D13`, h.raNo)], { bold: true, wrap: false });
  put(sheet, 8, [null, null, null, f(`"MEASUREMENT PERIOD. "&${HEAD}!D12`, `MEASUREMENT PERIOD. ${h.periodText}`)], { bold: true, wrap: false });
  return 10;
}

function headerRow(sheet: Worksheet, row: number, labels: string[]) {
  put(sheet, row, labels, { bold: true, border: true, fill: "FFF2F2F2" });
  sheet.getRow(row).height = 42;
  return row + 1;
}

/** A cell of the workbook where the bill's current quantity of a payment stage is typed (AOM column J). */
export type EditableCell = { breakupId: string; from: "measure" | "typed" | "none" };

/** Downloads the bill's workbook. */
export async function downloadRaBillWorkbook(view: RaBillView, fileName: string) {
  const { workbook } = await buildRaBillWorkbook(view);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** The workbook, and which AOM cells hold a stage's current quantity ("AOM!J12" -> stage). */
export async function buildRaBillWorkbook(view: RaBillView): Promise<{ workbook: Workbook; editable: Record<string, EditableCell> }> {
  const editable: Record<string, EditableCell> = {};
  const mod = await import("exceljs");
  const ExcelJS = (mod.default ?? mod) as typeof import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const h = view.header;
  /** Where FINAL MEASUREMENT SUMMARY's totals sit, by measure key (AOM reads them). */
  const measureCell: Record<string, string> = {};

  // ---- POLE & ROUTE MARKER SUMMARY ----
  const markerSheet = sheetOf(workbook, "POLE&ROUTE MARKER SUMMARY", [6, 11, 34, ...MARKER_KEYS.map(() => 11), 22, 9]);
  let row = titleBlock(markerSheet, view, "SUMMARY OF POLE MARKER & ROUTE MARKER", 5 + MARKER_KEYS.length);
  row = headerRow(markerSheet, row, ["S.NO", "DATE", "LOCATION", ...MARKER_KEYS.map((key) => MARKER_LABELS[key].toUpperCase()), "LATITUDE AND LONGITUDE", "PCC"]);
  const markerFirst = row;
  view.markers.rows.forEach((marker, index) => {
    put(markerSheet, row++, [index + 1, shortDate(marker.date), marker.location, ...MARKER_KEYS.map((key) => marker.counts[key] || 0), marker.latLng, marker.pcc || 0], { border: true });
  });
  const markerLast = Math.max(row - 1, markerFirst);
  const markerTotal = row;
  put(markerSheet, markerTotal, [null, null, "TOTAL", ...MARKER_KEYS.map((key, index) => f(`SUM(${col(4 + index)}${markerFirst}:${col(4 + index)}${markerLast})`, view.markers.total[key])), null, f(`SUM(${col(5 + MARKER_KEYS.length)}${markerFirst}:${col(5 + MARKER_KEYS.length)}${markerLast})`, view.markers.pcc)], { bold: true, border: true });

  // ---- 32/63/90... MM LAYING / COMMISNING ----
  const layingTotals: Record<string, { laying?: number; commissioning?: number }> = {};
  const sizesShown = PIPE_SIZES.filter((size) => ["32", "63", "90"].includes(size) || view.laying.find((sheet) => sheet.size === size)?.rows.length || view.commissioning.find((sheet) => sheet.size === size)?.rows.length);
  for (const size of sizesShown) {
    for (const kind of ["laying", "commissioning"] as const) {
      const data = (kind === "laying" ? view.laying : view.commissioning).find((sheet) => sheet.size === size)!;
      const sheet = sheetOf(workbook, `${size}MM ${kind === "laying" ? "LAYING" : "COMMISNING"}`, [6, 11, 36, 18, 10, 10, 9, 9, 9, 9, 9]);
      let r = titleBlock(sheet, view, `SUMMARY OF ${kind === "laying" ? "LAYING/TESTING" : "TESTING/COMMISSIONING"} OF ${size} MM PE PIPE LINE`, 11);
      r = headerRow(sheet, r, ["S.NO", kind === "laying" ? "LAYING DATE" : "COMMISSIONING DATE", "LOCATION", "REPORT NO", `OPEN CUT ${size} MM`, "HDD", "CUPLER", "TEE", "SADDLE", "ENDCAP", "PCC"]);
      const first = r;
      data.rows.forEach((item, index) => put(sheet, r++, [index + 1, shortDate(item.date), item.location, item.reportNo, item.openCut, item.hdd, item.coupler, item.tee, item.saddle, item.endcap, item.pcc], { border: true }));
      const last = Math.max(r - 1, first);
      const totals = [data.total.openCut, data.total.hdd, data.total.coupler, data.total.tee, data.total.saddle, data.total.endcap, data.total.pcc];
      put(sheet, r, [null, null, "TOTAL", null, ...totals.map((value, index) => f(`SUM(${col(5 + index)}${first}:${col(5 + index)}${last})`, value))], { bold: true, border: true });
      layingTotals[size] = { ...layingTotals[size], [kind]: r };
    }
  }

  // ---- FINAL MESUREMENT SUMMARY ----
  const finalCols = [
    ...sizesShown.flatMap((size) => [
      { key: `pe${size}.laying`, label: `${size}MM LAYING` },
      { key: `pe${size}.commissioning`, label: `${size}MM TESTING, COMMISSIONING` },
    ]),
    { key: "restoration.pcc", label: "RESTORATION PCC" },
    ...MARKER_KEYS.map((key) => ({ key: `marker.${key}`, label: MARKER_LABELS[key].toUpperCase() })),
  ];
  const finalSheet = sheetOf(workbook, "FINAL MESUREMENT SUMMARY", [34, 26, ...finalCols.map(() => 12)]);
  row = titleBlock(finalSheet, view, "FINAL SUMMARY", 2 + finalCols.length);
  row = headerRow(finalSheet, row, ["LOCATION", "REPORT NO", ...finalCols.map((column) => column.label)]);
  const finalFirst = row;
  const colOf = (key: string) => 3 + finalCols.findIndex((column) => column.key === key);
  for (const size of sizesShown) {
    const summary = view.finalSummary.find((item) => item.size === size);
    const values: Cell[] = [summary?.location ?? `${size} MM`, summary?.reportRange ?? ""];
    const totals = layingTotals[size];
    values[colOf(`pe${size}.laying`) - 1] = f(`'${size}MM LAYING'!E${totals.laying}+'${size}MM LAYING'!F${totals.laying}`, view.measures[`pe${size}.laying`] ?? 0);
    values[colOf(`pe${size}.commissioning`) - 1] = f(`'${size}MM COMMISNING'!E${totals.commissioning}+'${size}MM COMMISNING'!F${totals.commissioning}`, view.measures[`pe${size}.commissioning`] ?? 0);
    values[colOf("restoration.pcc") - 1] = f(`'${size}MM LAYING'!K${totals.laying}`, view.laying.find((sheet) => sheet.size === size)?.total.pcc ?? 0);
    put(finalSheet, row++, values, { border: true });
  }
  {
    const values: Cell[] = ["MARKERS, VALVE CHAMBERS, PE VALVES", ""];
    MARKER_KEYS.forEach((key, index) => {
      values[colOf(`marker.${key}`) - 1] = f(`'POLE&ROUTE MARKER SUMMARY'!${col(4 + index)}${markerTotal}`, view.markers.total[key]);
    });
    values[colOf("restoration.pcc") - 1] = f(`'POLE&ROUTE MARKER SUMMARY'!${col(5 + MARKER_KEYS.length)}${markerTotal}`, view.markers.pcc);
    put(finalSheet, row++, values, { border: true });
  }
  const finalTotal = row;
  put(finalSheet, finalTotal, ["TOTAL", "", ...finalCols.map((column, index) => f(`SUM(${col(3 + index)}${finalFirst}:${col(3 + index)}${finalTotal - 1})`, view.measures[column.key] ?? 0))], { bold: true, border: true });
  finalCols.forEach((column, index) => (measureCell[column.key] = `'FINAL MESUREMENT SUMMARY'!${col(3 + index)}${finalTotal}`));

  // ---- SIV SUMMARY ----
  const sivSheet = sheetOf(workbook, "SIV SUMMARY", [12, 22, ...SIV_MATERIALS.map(() => 11)]);
  row = titleBlock(sivSheet, view, "SIV SUMMARY", 2 + SIV_MATERIALS.length);
  row = headerRow(sivSheet, row, ["DATE", "SIV NO", ...SIV_MATERIALS.map((material) => `${material.group} ${material.short}`)]);
  const sivFirst = row;
  view.siv.rows.forEach((siv) => put(sivSheet, row++, [longDate(siv.date), siv.sivNo, ...SIV_MATERIALS.map(({ key }) => siv.quantities[key] ?? 0)], { border: true }));
  const sivTotal = row;
  put(sivSheet, sivTotal, ["TOTAL", "", ...SIV_MATERIALS.map(({ key }, index) => f(`SUM(${col(3 + index)}${sivFirst}:${col(3 + index)}${Math.max(sivTotal - 1, sivFirst)})`, view.siv.total[key]))], { bold: true, border: true });

  // ---- FIM ----
  const history = view.fim[0]?.history.map((entry) => entry.raNo) ?? [];
  const fimSheet = sheetOf(workbook, "FIM", [6, 26, 7, 13, ...history.map(() => 12), 12, 13, 12, 14, 12, 14]);
  row = titleBlock(fimSheet, view, "FREE ISSUE MATERIAL RECONCILIATION STATEMENT", 10 + history.length);
  row = headerRow(fimSheet, row, ["Sr. No.", "Description of Material", "UoM", "Qty. issued (A)", ...history, `${h.raNo} (This Bill)`, "Total Qty. Consumed (B)", "Material Returned (C)", "Balance (E) = (A)-(B)-(C)", "Unit rate (X)", "Value (Y) = (E)*(X)"]);
  view.fim.forEach((item, index) => {
    const sivCol = col(3 + SIV_MATERIALS.findIndex((material) => material.key === item.key));
    const thisCol = 5 + history.length;
    const thisBill = item.key.startsWith("mdpe") && measureCell[`pe${item.key.slice(4)}.laying`] ? f(measureCell[`pe${item.key.slice(4)}.laying`], item.thisBill) : item.thisBill;
    put(
      fimSheet,
      row,
      [
        index + 1,
        item.label,
        item.unit,
        f(`'SIV SUMMARY'!${sivCol}${sivTotal}`, item.issued),
        ...item.history.map((entry) => entry.qty),
        thisBill,
        f(`SUM(${col(5)}${row}:${col(thisCol)}${row})`, item.consumed),
        item.returned,
        f(`${col(4)}${row}-${col(thisCol + 1)}${row}-${col(thisCol + 2)}${row}`, item.balance),
        0,
        f(`${col(thisCol + 3)}${row}*${col(thisCol + 4)}${row}`, 0),
      ],
      { border: true },
    );
    row += 1;
  });

  // ---- AOM / AOP ----
  const items = view.aom.filter((item) => item.lines.length || item.item.code);
  const aom = sheetOf(workbook, "AOM", [8, 60, 8, 10, 10, 12, 9, 12, 13, 13, 13]);
  const aop = sheetOf(workbook, "AOP", [8, 60, 8, 10, 10, 12, 9, 12, 13, 13, 13, 16, 16, 16]);
  for (const [sheet, title] of [
    [aom, "ABSTRACT OF MESUREMENT"],
    [aop, "ABSTRACT OF PAYMENT"],
  ] as const) {
    put(sheet, 1, [title], { bold: true, size: 12, wrap: false });
    put(sheet, 2, [`PROJECT : ${h.projectName}`], { wrap: false });
    put(sheet, 3, [`NATURE OF WORK : ${h.natureOfWork}`], { wrap: false });
    put(sheet, 4, [`CLIENT : ${h.client}`], { wrap: false });
    put(sheet, 5, [`CONSULTANT : ${h.consultant}`], { wrap: false });
    put(sheet, 6, [`CONTRACTOR : ${h.contractor}`], { wrap: false });
    put(sheet, 7, [`LOA NO & Date : ${h.loa}`], { wrap: false });
    put(sheet, 7, [null, null, null, null, null, null, null, null, f(`"RA BILL NO. "&${HEAD}!D13`, `RA BILL NO. ${h.raNo}`)], { bold: true, wrap: false });
    put(sheet, 8, [f(`"MEASUREMENT PERIOD. "&${HEAD}!D12`, `MEASUREMENT PERIOD. ${h.periodText}`)], { wrap: false });
    headerRow(sheet, 9, ["Item No.", "Activity", "Unit", "SOR Qty", "RO Qty", "Unit Rate", "Break Up", "Break Up Rate", "Previous Qty", "Current Qty", "Cummulative Qty", ...(sheet === aop ? ["Previous Amount", "Current Amount", "Cummulative Amount"] : [])]);
  }
  row = 10;
  for (const entry of items) {
    put(aom, row, [entry.item.code, entry.item.title], { bold: true, border: true });
    put(aop, row, [entry.item.code, entry.item.title], { bold: true, border: true });
    row += 1;
    entry.lines.forEach((line, index) => {
      const first = index === 0;
      const rateCell = `$F$${row - index}`;
      const current: Cell = line.currentFrom === "measure" && line.breakup.measure && measureCell[line.breakup.measure] ? f(measureCell[line.breakup.measure], line.current) : line.current;
      editable[`AOM!J${row}`] = { breakupId: line.breakup.id, from: line.currentFrom };
      put(aom, row, [null, line.breakup.label, first ? (entry.item.unit ?? "") : null, first ? Number(entry.item.sorQty ?? 0) || null : null, first ? Number(entry.item.roQty ?? 0) || null : null, first ? entry.rate : null, line.breakup.percent, f(`${rateCell}*G${row}`, line.breakupRate), line.previous, current, f(`I${row}+J${row}`, line.cumulative)], { border: true });
      put(
        aop,
        row,
        [
          null,
          line.breakup.label,
          first ? (entry.item.unit ?? "") : null,
          first ? Number(entry.item.sorQty ?? 0) || null : null,
          first ? Number(entry.item.roQty ?? 0) || null : null,
          first ? entry.rate : null,
          line.breakup.percent,
          f(`${rateCell}*G${row}`, line.breakupRate),
          f(`AOM!I${row}`, line.previous),
          f(`AOM!J${row}`, line.current),
          f(`I${row}+J${row}`, line.cumulative),
          f(`H${row}*I${row}`, line.previousAmount),
          f(`H${row}*J${row}`, line.currentAmount),
          f(`L${row}+M${row}`, line.cumulativeAmount),
        ],
        { border: true },
      );
      for (const sheet of [aom, aop]) {
        sheet.getCell(row, 7).numFmt = "0%";
        sheet.getCell(row, 6).numFmt = NUM;
        sheet.getCell(row, 8).numFmt = NUM;
      }
      for (const c of [12, 13, 14]) aop.getCell(row, c).numFmt = NUM;
      row += 1;
    });
  }
  const totalRow = row;
  const gstRate = h.gstPercent / 100;
  const sumOf = (c: string) => `SUM(${c}10:${c}${totalRow - 1})`;
  put(aop, totalRow, [null, "Total Price (including all taxes and duties but excluding GST)", null, null, null, null, null, null, null, null, null, f(sumOf("L"), view.totals.previous), f(sumOf("M"), view.totals.current), f(sumOf("N"), view.totals.cumulative)], { bold: true, border: true, number: NUM });
  put(aop, totalRow + 1, [null, `GST : ${h.gstPercent}% on above (CGST)`, null, null, null, null, null, null, null, null, null, f(`L${totalRow}*${gstRate}`, view.mop.cgst.previous), f(`M${totalRow}*${gstRate}`, view.mop.cgst.current), f(`N${totalRow}*${gstRate}`, view.mop.cgst.cumulative)], { border: true, number: NUM });
  put(aop, totalRow + 2, [null, `GST : ${h.gstPercent}% on above (SGST)`, null, null, null, null, null, null, null, null, null, f(`L${totalRow}*${gstRate}`, view.mop.sgst.previous), f(`M${totalRow}*${gstRate}`, view.mop.sgst.current), f(`N${totalRow}*${gstRate}`, view.mop.sgst.cumulative)], { border: true, number: NUM });
  const withGst = 1 + 2 * gstRate;
  put(aop, totalRow + 3, [null, "Total Amount including GST", null, null, null, null, null, null, null, null, null, f(`SUM(L${totalRow}:L${totalRow + 2})`, view.totals.previous * withGst), f(`SUM(M${totalRow}:M${totalRow + 2})`, view.totals.current * withGst), f(`SUM(N${totalRow}:N${totalRow + 2})`, view.totals.cumulative * withGst)], { bold: true, border: true, number: NUM });

  // ---- MOP ----
  const mop = sheetOf(workbook, "MOP ", [6, 52, 3, 18, 18, 18], false);
  const m = view.mop;
  put(mop, 1, [h.client.toUpperCase()], { bold: true, size: 12, wrap: false });
  put(mop, 2, ["MEMORANDUM OF PAYMENT (MOP)"], { bold: true, wrap: false });
  put(mop, 3, [null, null, f(`"RA BILL NO. "&${HEAD}!$D$13`, `RA BILL NO. ${h.raNo}`)], { bold: true, wrap: false });
  put(mop, 4, [f(`"MEASUREMENT PERIOD.- "&${HEAD}!$D$12`, `MEASUREMENT PERIOD.- ${h.periodText}`)], { wrap: false });
  const info: [string, string, Cell][] = [
    ["1", "Name of the Agency", h.contractor],
    ["2", "RO No & Date", h.ro],
    ["3", "LOA No & Date", h.loa],
    ["5", "BILL No. & Invoice Date", f(`${HEAD}!$D$14&"    Date: "&${HEAD}!$D$15`, `${h.invoiceNo}    Date: ${h.invoiceDate}`)],
    ["6", "Period of Measurement", f(`${HEAD}!D12`, h.periodText)],
    ["7", "PAN CARD NO", h.companyPan],
    ["8", "GST NO", h.companyGstin],
    ["9", "Total ARC Contract Value (Inc GST)", m.contractValue],
  ];
  row = 5;
  for (const [no, label, value] of info) {
    // The value spans D:F, as on the client's MOP.
    mop.mergeCells(row, 4, row, 6);
    put(mop, row++, [no, label, ":", value], { border: true, number: NUM, wrap: false });
  }
  const doneRow = row;
  put(mop, row++, ["10", "Total ARC Work done Value (Inc GST)", ":", null], { border: true, number: NUM });
  put(mop, row, ["11", "Percentage of Work Done (ARC)", ":", f(`IF(D${doneRow - 1}=0,0,D${doneRow}/D${doneRow - 1})`, m.workDonePercent)], { border: true });
  mop.getCell(row, 4).numFmt = "0.00%";
  row += 1;
  put(mop, row++, ["Sl.No.", "Description", ":", "Upto Previous Bill (Rs.)", "In This Bill (Rs.)", "Cum.till Date (Rs.)"], { bold: true, border: true, fill: "FFF2F2F2" });
  const at: Record<string, number> = {};
  /** A MOP row: previous / this bill typed or by formula, cumulative = D + E (with the app's figures as results). */
  const line = (key: string, no: string, label: string, figures: { previous: number; current: number; cumulative: number }, previousFormula?: string, currentFormula?: string) => {
    at[key] = row;
    put(
      mop,
      row,
      [no, label, ":", previousFormula ? f(previousFormula, figures.previous) : figures.previous, currentFormula ? f(currentFormula, figures.current) : figures.current, f(`D${row}+E${row}`, figures.cumulative)],
      { border: true, number: NUM },
    );
    row += 1;
  };
  line("work", "1", "Value of Work Done Excluding GST", m.workDone, undefined, `AOP!M${totalRow}`);
  line("extra", "2", "Value of extra Work Done Excluding GST", m.extraWork);
  line("total", "3", "Total Value of Work Done Excluding GST (1+2)", m.totalWork, `SUM(D${at.work}:D${at.extra})`, `SUM(E${at.work}:E${at.extra})`);
  line("sgst", "4", `SGST @ ${h.gstPercent}% on above amount of sr. 3`, m.sgst, `D${at.total}*${gstRate}`, `E${at.total}*${gstRate}`);
  line("cgst", "5", `CGST @ ${h.gstPercent}% on above amount of sr. 3`, m.cgst, `D${at.total}*${gstRate}`, `E${at.total}*${gstRate}`);
  line("incl", "6", "Total Value of Work Done value including GST (3+4+5)", m.totalInclGst, `D${at.total}+D${at.sgst}+D${at.cgst}`, `E${at.total}+E${at.sgst}+E${at.cgst}`);
  put(mop, row++, ["7", "DEDUCTION"], { bold: true, border: true });
  const itRate = m.totalWork.current ? m.incomeTaxTds.current / m.totalWork.current : m.totalWork.previous ? m.incomeTaxTds.previous / m.totalWork.previous : 0.01;
  const gstTdsRate = m.totalWork.current ? m.gstTds.current / m.totalWork.current : m.totalWork.previous ? m.gstTds.previous / m.totalWork.previous : 0.02;
  line("it", "8", `Income Tax TDS @${Math.round(itRate * 10000) / 100}% on Sr. 3`, m.incomeTaxTds, `D${at.total}*${itRate}`, `E${at.total}*${itRate}`);
  line("gtds", "9", `GST TDS @${Math.round(gstTdsRate * 10000) / 100}% on Sr. 3`, m.gstTds, `D${at.total}*${gstTdsRate}`, `E${at.total}*${gstTdsRate}`);
  line("ded", "10", "Total Deduction Amount (8+9)", m.totalDeduction, `D${at.it}+D${at.gtds}`, `E${at.it}+E${at.gtds}`);
  put(mop, row++, ["11", "RETENTION"], { bold: true, border: true });
  line("ret", "13", "Total Retention Amount", m.retention);
  line("rel", "16", "Retention Release-BOCW", m.retentionRelease);
  line("net", "18", "Net Payable Amount (sr. 6-10-13-16)", m.netPayable, `D${at.incl}-D${at.ded}-D${at.ret}-D${at.rel}`, `E${at.incl}-E${at.ded}-E${at.ret}-E${at.rel}`);
  mop.getCell(doneRow, 4).value = { formula: `F${at.incl}`, result: m.totalInclGst.cumulative } as never;
  mop.getCell(doneRow, 4).numFmt = NUM;
  put(mop, row + 1, ["Net Amount Payable (In Words)", view.netWords], { bold: true });
  put(mop, row + 4, ["Contractor's Representative", null, null, `${h.consultant}'s Representative`, null, `${h.client}'s Representative`], { bold: true, wrap: false });

  // ---- GST INVOICE (the header every sheet reads) ----
  const invoice = sheetOf(workbook, "GST INVOICE", [6, 30, 3, 56, 6, 20], false);
  put(invoice, 7, [null, "TAX INVOICE"], { bold: true, size: 13, wrap: false });
  const pairs: [number, string, string][] = [
    [8, "LOA NO. & DATE", h.loa],
    [9, "RO NO. & DATE", h.ro],
    [10, "PAN NO.", h.companyPan],
    [11, "GSTIN NO.", h.companyGstin],
    [12, "MEASUREMENT PERIOD.", h.periodText],
    [13, "RA BILL NO.", h.raNo],
    [14, "INVOICE NO", h.invoiceNo],
    [15, "INVOICE DATE", h.invoiceDate],
  ];
  for (const [r, label, value] of pairs) put(invoice, r, [null, label, ":", value], { border: true });
  put(invoice, 16, [null, "INVOICE TO", ":", h.client], { bold: true });
  h.clientAddress.split(/\n/).forEach((text, index) => put(invoice, 17 + index, [null, null, null, text], { wrap: false }));
  put(invoice, 19, [null, null, null, h.clientPan ? `PAN No:- ${h.clientPan}` : ""], { wrap: false });
  put(invoice, 20, [null, null, null, h.clientGstin ? `GST NO:- ${h.clientGstin}` : ""], { wrap: false });
  put(invoice, 22, ["SL. No.", "DESCRIPTION", null, null, null, "AMOUNT PAYABLE (Rs.)"], { bold: true, border: true });
  put(invoice, 23, ["A", h.natureOfWork, null, null, null, f(`'MOP '!E${at.total}`, view.gst.taxable)], { border: true, number: NUM });
  put(invoice, 24, ["B", `CGST @ ${h.gstPercent}%`, null, null, null, f(`F23*${gstRate}`, view.gst.cgst)], { border: true, number: NUM });
  put(invoice, 25, ["C", `SGST @ ${h.gstPercent}%`, null, null, null, f(`F23*${gstRate}`, view.gst.sgst)], { border: true, number: NUM });
  put(invoice, 26, ["D", "Total (A+B+C)", null, null, null, f("SUM(F23:F25)", view.gst.total)], { bold: true, border: true, number: NUM });
  put(invoice, 28, [null, "Net Amount in Words:", null, view.gst.words], { bold: true });
  put(invoice, 30, [null, null, null, `FOR ${h.signatory || h.contractor}`], { bold: true, wrap: false });
  put(invoice, 32, [null, null, null, "AUTHORISED SIGNATORY"], { bold: true, wrap: false });

  // ---- COVERING LETTER ----
  const letter = sheetOf(workbook, "COVERING LETTER", [100], false);
  const letterLines: Cell[] = [
    "COVERING LETTER",
    f(`"Date: "&${HEAD}!$D$15`, `Date: ${h.invoiceDate}`),
    "To,",
    `M/s ${h.client}`,
    ...h.clientAddress.split(/\n/),
    "",
    "Ref. No",
    `1. LOA No : ${h.loa}`,
    `2. RO No : ${h.ro}`,
    f(`"3. Invoice No : "&${HEAD}!$D$14&"  Date: "&${HEAD}!$D$15`, `3. Invoice No : ${h.invoiceNo}  Date: ${h.invoiceDate}`),
    "",
    f(`"Subject: Requesting to release of payment against running bill no. "&${HEAD}!D13`, `Subject: Requesting to release of payment against running bill no. ${h.raNo}`),
    "Dear Sir,",
    `With reference to the above referred LOA issued to us for ${h.natureOfWork.toLowerCase() || "the work"} for the project of ${h.client}, we are submitting our bill no. ${h.raNo} for work carried out${h.workLocation ? ` at ${h.workLocation}` : ""}, amounting to:`,
    f(`"Rs. "&TEXT(${HEAD}!$F$26,"#,##0.00")`, `Rs. ${view.gst.total.toFixed(2)}`),
    view.gst.words,
    "This is for your kind information and further necessary action please.",
    "",
    "Thanks & Regards",
    h.signatory || h.contractor,
  ];
  letterLines.forEach((value, index) => put(letter, index + 1, [value], { bold: index === 0 }));

  // ---- BILL CHK LIST ----
  const check = sheetOf(workbook, "BILL CHK LIST", [8, 40, 10, 14, 16, 14], false);
  row = titleBlock(check, view, "BILL CHECK LIST", 6);
  row = headerRow(check, row, ["Sr No", "Document Description", "Yes/No", "Contractor", h.consultant || "Consultant", h.client || "Client"]);
  CHECK_LIST.forEach((doc, index) => put(check, row++, [index + 1, doc, "Yes", null, null, null], { border: true }));

  // ---- BILL STYKER ----
  const sticker = sheetOf(workbook, "BILL STYKER", [18, 80], false);
  [
    ["CONTRACTOR", h.contractor],
    ["SUBJECT", h.natureOfWork],
    ["LOA NO", h.loa],
  ].forEach(([label, value], index) => put(sticker, 4 + index, [label, value], { bold: index === 0, border: true }));
  put(sticker, 7, ["BILL NO", f(`${HEAD}!D13`, h.raNo)], { border: true });

  return { workbook, editable };
}

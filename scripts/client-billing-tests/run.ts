/**
 * Client billing calculation tests, with the client's own Excel as the oracle.
 *
 *   bun scripts/client-billing-tests/run.ts [reportPath]
 *
 * RA-10 (BILL DETAILS-10) is the bill before; RA-11 (BILL DETAILS-11 (1)) is worked out by the app from
 * RA-10 and RA-11's own laying / commissioning sheets, and compared cell by cell with what Excel works
 * out in the RA-11 workbook. Every scenario changes one thing on both sides (a cell in the workbook, the
 * same input in the app) and compares again. Windows + Excel needed (excel-oracle.ps1 drives it).
 * Files: CLIENT_BILL_10 / CLIENT_BILL_11, else references/reports in the workspace.
 */
import { execFileSync } from "child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { dirname, join, resolve } from "path";
import { fileURLToPath } from "url";
import ExcelJS from "exceljs";
import { importBillWorkbook } from "../../src/features/client-billing/import-workbook";
import { buildRaBill, type RaBillView } from "../../src/features/client-billing/ra-bill";
import type { BillSnapshot, ProjectSiv, RaBillOverrides, SorItem } from "../../src/features/client-billing/types";
import { fillWorkbook } from "../../src/features/client-billing/template/bill-template";
import { cellPlain } from "../../src/features/client-billing/template/recalc";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const FILE_10 = process.env.CLIENT_BILL_10 ?? join(ROOT, "references/reports/BILL DETAILS-10.xlsx");
const FILE_11 = process.env.CLIENT_BILL_11 ?? join(ROOT, "references/reports/BILL DETAILS-11 (1).xlsx");
for (const file of [FILE_10, FILE_11]) if (!existsSync(file)) throw new Error(`Missing ${file}`);

const load = async (file: string) => {
  const bytes = readFileSync(file);
  return importBillWorkbook(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
};
const ra10 = await load(FILE_10);
const ra11 = await load(FILE_11);

// ---------------------------------------------------------------- the app side

type AppInput = {
  sheetRows: NonNullable<BillSnapshot["sheetRows"]>;
  overrides: RaBillOverrides;
  sor: (SorItem & { id: string })[];
  previous: BillSnapshot;
  sivs: ProjectSiv[];
  contract: Record<string, unknown>;
};

const clone = <T>(value: T): T => structuredClone(value);
const baseInput = (): AppInput => ({
  sheetRows: clone(ra11.opening!.snapshot.sheetRows!),
  overrides: {},
  sor: ra10.items.map((item, index) => ({ ...clone(item), id: `sor-${index}` })),
  previous: clone(ra10.opening!.snapshot),
  sivs: ra11.sivs.map((siv, index) => ({ ...clone(siv), id: `siv-${index}`, projectId: "p", remarks: null, date: siv.date ?? null })) as ProjectSiv[],
  contract: { contractValueInclGst: 87465949.06 },
});

function appView(input: AppInput): RaBillView {
  return buildRaBill(
    {
      bill: { id: "b", projectId: "p", raNo: ra11.opening!.raNo, sequence: 11, periodFrom: "2026-10-01", periodTo: "2026-10-31", invoiceNo: "", invoiceDate: "", status: "draft", overrides: input.overrides, snapshot: null },
      project: { id: "p", name: "Rangia", contract: input.contract, reportSettings: { values: {} }, contractValue: null, contractor: null, client: null, consultant: null, city: null },
      company: {},
      previous: { id: "prev", raNo: ra10.opening!.raNo, sequence: 10, snapshot: input.previous, status: "submitted" },
      sor: input.sor,
      shots: [],
      markers: [],
      sivs: input.sivs,
    } as never,
    { sheetRows: input.sheetRows },
  );
}

// ---------------------------------------------------------------- scenarios

type Edit = { sheet: string; cell: string; value?: string | number; formula?: string };
type Scenario = { name: string; what: string; excel: Edit[]; app: (input: AppInput) => void };

const itemOf = (input: AppInput, breakupId: string) => input.sor.find((item) => item.breakups.some((breakup) => breakup.id === breakupId))!;
const lastRow = (rows: { hdd: number; openCut: number; pcc: number }[] | undefined) => rows![rows!.length - 1];

const SCENARIOS: Scenario[] = [
  { name: "base", what: "RA-11 as it is", excel: [], app: () => {} },
  {
    name: "lay90+150",
    what: "90 mm laying sheet: last shot's HDD 150 → 300 (commissioning sheet unchanged)",
    excel: [{ sheet: "90MM LAYING", cell: "F37", value: 300 }],
    app: (input) => (lastRow(input.sheetRows.laying["90"]).hdd = 300),
  },
  {
    name: "com90+150",
    what: "90 mm commissioning sheet: last shot's HDD 150 → 300 (laying unchanged)",
    excel: [{ sheet: "90MM COMMISNING", cell: "F37", value: 300 }],
    app: (input) => (lastRow(input.sheetRows.commissioning["90"]).hdd = 300),
  },
  {
    name: "both90+150",
    what: "90 mm laying and commissioning: last shot's HDD 150 → 300",
    excel: [
      { sheet: "90MM LAYING", cell: "F37", value: 300 },
      { sheet: "90MM COMMISNING", cell: "F37", value: 300 },
    ],
    app: (input) => {
      lastRow(input.sheetRows.laying["90"]).hdd = 300;
      lastRow(input.sheetRows.commissioning["90"]).hdd = 300;
    },
  },
  {
    name: "open90",
    what: "90 mm: last shot laid 50 m open cut as well (laying + commissioning; PCC 50)",
    excel: [
      { sheet: "90MM LAYING", cell: "E37", value: 50 },
      { sheet: "90MM LAYING", cell: "K37", value: 50 },
      { sheet: "90MM COMMISNING", cell: "E37", value: 50 },
    ],
    app: (input) => {
      const lay = lastRow(input.sheetRows.laying["90"]);
      lay.openCut = 50;
      lay.pcc = 50;
      lastRow(input.sheetRows.commissioning["90"]).openCut = 50;
    },
  },
  {
    name: "new32",
    what: "32 mm: a new 200 m open-cut shot (laying + commissioning, PCC 200)",
    excel: [
      { sheet: "32MM LAYING", cell: "A11", value: 1 },
      { sheet: "32MM LAYING", cell: "B11", value: "05.10.26" },
      { sheet: "32MM LAYING", cell: "C11", value: "TEST ROAD" },
      { sheet: "32MM LAYING", cell: "D11", value: "PKG/LAY/32/99" },
      { sheet: "32MM LAYING", cell: "E11", value: 200 },
      { sheet: "32MM LAYING", cell: "K11", value: 200 },
      { sheet: "32MM COMMISNING", cell: "E11", value: 200 },
    ],
    app: (input) => {
      const row = { date: "2026-10-05", location: "TEST ROAD", reportNo: "PKG/LAY/32/99", openCut: 200, hdd: 0, coupler: 0, tee: 0, saddle: 0, endcap: 0, pcc: 200 };
      input.sheetRows.laying["32"] = [...(input.sheetRows.laying["32"] ?? []), row];
      input.sheetRows.commissioning["32"] = [...(input.sheetRows.commissioning["32"] ?? []), { ...row, pcc: 0 }];
    },
  },
  {
    name: "new63",
    what: "63 mm: a new 150 m HDD shot (laying + commissioning)",
    excel: [
      { sheet: "63MM LAYING", cell: "F11", value: 150 },
      { sheet: "63MM COMMISNING", cell: "F11", value: 150 },
    ],
    app: (input) => {
      const row = { date: "2026-10-06", location: "TEST ROAD", reportNo: "PKG/LAY/63/99", openCut: 0, hdd: 150, coupler: 0, tee: 0, saddle: 0, endcap: 0, pcc: 0 };
      input.sheetRows.laying["63"] = [...(input.sheetRows.laying["63"] ?? []), row];
      input.sheetRows.commissioning["63"] = [...(input.sheetRows.commissioning["63"] ?? []), row];
    },
  },
  {
    name: "rate90",
    what: "SOR rate of 90 mm pipe 820.11 → 900",
    excel: [
      { sheet: "AOP", cell: "F56", value: 900 },
      { sheet: "AOM", cell: "F55", value: 900 },
    ],
    app: (input) => (itemOf(input, "R56").rate = 900),
  },
  {
    name: "typed125",
    what: "125 mm laying: 50 m typed as this bill's quantity",
    excel: [{ sheet: "AOM", cell: "J60", value: 50 }],
    app: (input) => (input.overrides.currentQty = { ...input.overrides.currentQty, R61: 50 }),
  },
  {
    name: "prev90+100",
    what: "RA-10 changed: its 90 mm laying cumulative +100 (this bill's 'previous')",
    excel: [{ sheet: "AOM", cell: "I55", value: 12415.6 }],
    app: (input) => (input.previous.cumulative.R56 = (input.previous.cumulative.R56 ?? 0) + 100),
  },
  {
    name: "release",
    what: "Retention release 10,000 in this bill",
    excel: [{ sheet: "MOP", cell: "E31", value: 10000 }],
    app: (input) => (input.overrides.retentionRelease = 10000),
  },
  {
    name: "retention",
    what: "Retention 5,000 in this bill",
    excel: [{ sheet: "MOP", cell: "E27", value: 5000 }],
    app: (input) => (input.overrides.retention = 5000),
  },
  {
    name: "extra",
    what: "Extra work 1,00,000 excl. GST in this bill",
    excel: [{ sheet: "MOP", cell: "E17", value: 100000 }],
    app: (input) => (input.overrides.extraWork = 100000),
  },
];

// ---------------------------------------------------------------- the Excel side

const READS = [
  { sheet: "AOP", range: "G10:N372" },
  { sheet: "AOP", range: "L384:N387" },
  { sheet: "MOP", range: "D12:F33" },
  { sheet: "GST INVOICE", range: "F23:F26" },
];
const work = mkdtempSync(join(tmpdir(), "cb-tests-"));
function oracle(file: string, scenarios: { name: string; edits: Edit[] }[], reads: { sheet: string; range: string }[]) {
  writeFileSync(join(work, "in.json"), JSON.stringify({ file, scenarios, reads }));
  execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(HERE, "excel-oracle.ps1"), "-InputPath", join(work, "in.json"), "-OutputPath", join(work, "out.json")], { stdio: "inherit" });
  return JSON.parse(readFileSync(join(work, "out.json"), "utf8").replace(/^\uFEFF/, "")) as Record<string, Record<string, unknown[][]>>;
}
const excel = oracle(FILE_11, SCENARIOS.map(({ name, excel: edits }) => ({ name, edits })), READS);

// ---------------------------------------------------------------- compare

const num = (value: unknown) => (typeof value === "number" ? value : 0);
type Check = { where: string; excel: number; app: number };

function compare(view: RaBillView, cells: Record<string, unknown[][]>): Check[] {
  const checks: Check[] = [];
  const add = (where: string, excelValue: unknown, app: number) => checks.push({ where, excel: num(excelValue), app });
  // AOP lines (rows 10..372; G..N = break-up %, rate, previous / current / cumulative qty and amount).
  const aop = cells["AOP!G10:N372"];
  const lines = new Map(view.aom.flatMap((item) => item.lines.map((line) => [line.breakup.id, line])));
  aop.forEach((row, index) => {
    const percent = row[0];
    if (typeof percent !== "number" || percent <= 0 || percent > 1) return;
    const id = `R${index + 10}`;
    const line = lines.get(id);
    if (!line) return add(`AOP ${id} (no app line)`, row[3], NaN);
    add(`AOP ${id} previous qty`, row[2], line.previous);
    add(`AOP ${id} current qty`, row[3], line.current);
    add(`AOP ${id} cumulative qty`, row[4], line.cumulative);
    add(`AOP ${id} previous amount`, row[5], line.previousAmount);
    add(`AOP ${id} current amount`, row[6], line.currentAmount);
    add(`AOP ${id} cumulative amount`, row[7], line.cumulativeAmount);
  });
  const totals = cells["AOP!L384:N387"];
  const g = view.mop;
  (["previous", "current", "cumulative"] as const).forEach((key, col) => {
    add(`AOP total ${key}`, totals[0][col], view.totals[key]);
    add(`AOP GST ${key}`, totals[1][col], view.totals[key] * 0.09);
    add(`AOP total incl. GST ${key}`, totals[3][col], view.totals[key] * (1 + 2 * 0.09));
  });
  // MOP D12:F33 (row 12 = index 0).
  const mop = cells["MOP!D12:F33"];
  const at = (row: number) => mop[row - 12];
  add("MOP work done incl. GST (D13)", at(13)[0], g.totalInclGst.cumulative);
  add("MOP % work done (D14)", at(14)[0], g.workDonePercent);
  const rows: [number, string, keyof typeof g][] = [
    [16, "work done", "workDone"],
    [17, "extra work", "extraWork"],
    [18, "total work", "totalWork"],
    [19, "SGST", "sgst"],
    [20, "CGST", "cgst"],
    [21, "total incl. GST", "totalInclGst"],
    [23, "income tax TDS", "incomeTaxTds"],
    [24, "GST TDS", "gstTds"],
    [25, "total deduction", "totalDeduction"],
    [27, "retention", "retention"],
    [31, "retention release", "retentionRelease"],
    [33, "net payable", "netPayable"],
  ];
  for (const [row, label, key] of rows)
    (["previous", "current", "cumulative"] as const).forEach((column, col) => {
      const figure = g[key] as { previous: number; current: number; cumulative: number };
      add(`MOP ${label} ${column}`, at(row)[col], figure[column]);
    });
  const gst = cells["GST INVOICE!F23:F26"];
  add("GST invoice A (taxable)", gst[0][0], view.gst.taxable);
  add("GST invoice CGST", gst[1][0], view.gst.cgst);
  add("GST invoice SGST", gst[2][0], view.gst.sgst);
  add("GST invoice total", gst[3][0], view.gst.total);
  return checks;
}

const tolerance = (where: string) => (/qty|%/.test(where) ? 1e-6 : 0.01);
const fmt = (value: number) => (Number.isNaN(value) ? "—" : new Intl.NumberFormat("en-IN", { maximumFractionDigits: 4 }).format(value));
const report: string[] = ["# Client billing calculation tests", "", `RA-10: ${FILE_10}`, `RA-11: ${FILE_11}`, ""];
let failedScenarios = 0;
const baseApp = compare(appView(baseInput()), excel.base);
for (const scenario of SCENARIOS) {
  const input = baseInput();
  scenario.app(input);
  const view = appView(input);
  const checks = compare(view, excel[scenario.name]);
  const failed = checks.filter((check) => Number.isNaN(check.app) || Math.abs(check.app - check.excel) > tolerance(check.where));
  // What changed against the base (Excel side), to show the change reached where it should.
  const moved = scenario.name === "base" ? [] : compare(view, excel.base).map((check, index) => ({ where: check.where, from: baseApp[index]?.excel, to: checks[index]?.excel })).filter((row) => row.from !== undefined && Math.abs((row.to ?? 0) - row.from) > 1e-9);
  if (failed.length) failedScenarios++;
  report.push(`## ${failed.length ? "FAIL" : "PASS"} · ${scenario.name}: ${scenario.what}`, "", `${checks.length} checks, ${failed.length} differ.${moved.length ? ` ${moved.length} Excel figures moved from the base.` : ""}`, "");
  if (failed.length) {
    report.push("| Where | Excel | App | Difference |", "|---|---:|---:|---:|");
    for (const check of failed.slice(0, 40)) report.push(`| ${check.where} | ${fmt(check.excel)} | ${fmt(check.app)} | ${fmt(check.app - check.excel)} |`);
    if (failed.length > 40) report.push(`| … ${failed.length - 40} more | | | |`);
    report.push("");
  }
}
report.push(`**${SCENARIOS.length - failedScenarios} of ${SCENARIOS.length} scenarios match Excel.**`, "");

// Amounts in words: the client types them; the app writes them from the amount as shown (one decimal).
{
  const words = oracle(FILE_11, [{ name: "words", edits: [] }], [
    { sheet: "GST INVOICE", range: "D28" },
    { sheet: "MOP", range: "D34" },
  ]).words;
  const plain = (text: unknown) => String(text ?? "").toLowerCase().replace(/rupees|only|and|paisa|paise|point/g, "").replace(/[^a-z]/g, "");
  const view = appView(baseInput());
  const rows: [string, unknown, string][] = [
    ["GST invoice words", words["GST INVOICE!D28"]?.[0]?.[0], view.gst.words],
    ["MOP net payable words", words["MOP!D34"]?.[0]?.[0], view.netWords],
  ];
  for (const [label, client, app] of rows) report.push(`- ${plain(client) === plain(app) ? "PASS" : "DIFF"} · ${label}: client "${String(client ?? "").trim()}" · app "${app}"`);
  report.push("");
}

// ---------------------------------------------------------------- RA-10 on its own workbook
// RA-10's file links its sheets differently (63 mm, restoration linked); RA-10 is worked out from its own
// "previous" columns (as if RA-09 were in the app) and its laying / commissioning sheets.
{
  const prev10: BillSnapshot = { version: 1, cumulative: clone(ra10.opening!.snapshot.previousQty ?? {}), mop: clone(ra10.opening!.snapshot.mopPrevious!), fim: clone(ra10.opening!.snapshot.fim.slice(0, -2)) };
  const input10 = (): AppInput => ({ ...baseInput(), sheetRows: clone(ra10.opening!.snapshot.sheetRows!), previous: clone(prev10) });
  const view10 = (input: AppInput) =>
    buildRaBill(
      {
        bill: { id: "b", projectId: "p", raNo: ra10.opening!.raNo, sequence: 10, periodFrom: "2026-09-01", periodTo: "2026-09-30", invoiceNo: "", invoiceDate: "", status: "draft", overrides: input.overrides, snapshot: null },
        project: { id: "p", name: "Rangia", contract: input.contract, reportSettings: { values: {} }, contractValue: null, contractor: null, client: null, consultant: null, city: null },
        company: {},
        previous: { id: "prev", raNo: "RO-01 OF RA-09", sequence: 9, snapshot: input.previous, status: "submitted" },
        sor: input.sor,
        shots: [],
        markers: [],
        sivs: input.sivs,
      } as never,
      { sheetRows: input.sheetRows },
    );
  const last = (rows: { hdd: number; openCut: number; pcc: number }[] | undefined, reportNo?: string) => (reportNo ? (rows as { reportNo: string; hdd: number; openCut: number; pcc: number }[]).find((row) => row.reportNo === reportNo)! : rows![rows!.length - 1]);
  const S10: Scenario[] = [
    { name: "base", what: "RA-10 as it is", excel: [], app: () => {} },
    {
      name: "63both+150",
      what: "63 mm: shot PKG/LAY/63/69 HDD 252 → 402 (laying + commissioning)",
      excel: [
        { sheet: "63MM LAYING", cell: "F43", value: 402 },
        { sheet: "63MM COMMISNING", cell: "F43", value: 402 },
      ],
      app: (input) => {
        last(input.sheetRows.laying["63"], "PKG/LAY/63/69").hdd = 402;
        last(input.sheetRows.commissioning["63"], "PKG/LAY/63/69").hdd = 402;
      },
    },
    {
      name: "32both+100",
      what: "32 mm: shot PKG/LAY/32/61 open cut 600 → 700 (laying + commissioning, PCC follows)",
      excel: [
        { sheet: "32MM LAYING", cell: "E15", value: 700 },
        { sheet: "32MM COMMISNING", cell: "E15", value: 700 },
      ],
      app: (input) => {
        const lay = last(input.sheetRows.laying["32"], "PKG/LAY/32/61");
        lay.openCut = 700;
        lay.pcc = 700;
        last(input.sheetRows.commissioning["32"], "PKG/LAY/32/61").openCut = 700;
      },
    },
    {
      name: "63open+50",
      what: "63 mm: shot PKG/LAY/63/37 open cut 132 → 182 (laying + commissioning, PCC follows)",
      excel: [
        { sheet: "63MM LAYING", cell: "E11", value: 182 },
        { sheet: "63MM COMMISNING", cell: "E11", value: 182 },
      ],
      app: (input) => {
        const lay = last(input.sheetRows.laying["63"], "PKG/LAY/63/37");
        lay.openCut = 182;
        lay.pcc = 182;
        last(input.sheetRows.commissioning["63"], "PKG/LAY/63/37").openCut = 182;
      },
    },
  ];
  const xl10 = oracle(FILE_10, S10.map(({ name, excel: edits }) => ({ name, edits })), READS);
  let failed10 = 0;
  for (const scenario of S10) {
    const input = input10();
    scenario.app(input);
    const checks = compare(view10(input), xl10[scenario.name]);
    const failed = checks.filter((check) => Number.isNaN(check.app) || Math.abs(check.app - check.excel) > tolerance(check.where));
    if (failed.length) failed10++;
    report.push(`## ${failed.length ? "FAIL" : "PASS"} · RA-10 ${scenario.name}: ${scenario.what}`, "", `${checks.length} checks, ${failed.length} differ.`, "");
    if (failed.length) {
      report.push("| Where | Excel | App | Difference |", "|---|---:|---:|---:|");
      for (const check of failed.slice(0, 40)) report.push(`| ${check.where} | ${fmt(check.excel)} | ${fmt(check.app)} | ${fmt(check.app - check.excel)} |`);
      report.push("");
    }
  }
  report.push(`**RA-10: ${S10.length - failed10} of ${S10.length} scenarios match Excel.**`, "");
}

// ---------------------------------------------------------------- the print engine
// The app fills the client's workbook with the bill (RA-11 into its own file) and works its formulas out;
// Excel then works the same filled file out. Every printed cell must agree.
{
  const book = new ExcelJS.Workbook();
  const bytes = readFileSync(FILE_11);
  await book.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const { workbook, fixed } = fillWorkbook(book as never, appView(baseInput()));
  const ours = new Map<string, unknown>();
  const PRINTED = ["GST INVOICE", "COVERING LETTER", "MOP", "AOP", "AOM", "FIM", "SIV SUMMARY", "FINAL MESUREMENT SUMMARY", "90MM LAYING", "90MM COMMISNING", "32MM LAYING", "63MM LAYING"];
  const reads: { sheet: string; range: string }[] = [];
  const norm = (name: string) => name.replace(/\s+/g, "").toUpperCase();
  for (const sheet of workbook.worksheets) {
    if (!PRINTED.some((name) => norm(name) === norm(sheet.name))) continue;
    const range = sheet.pageSetup.printArea ?? `A1:${sheet.getColumn(sheet.columnCount).letter}${sheet.rowCount}`;
    reads.push({ sheet: sheet.name, range });
    const [from, to] = range.replace(/\$/g, "").split(":");
    const top = Number(from.replace(/\D+/g, ""));
    const bottom = Number(to.replace(/\D+/g, ""));
    const left = sheet.getColumn(from.replace(/\d+/g, "")).number;
    const right = sheet.getColumn(to.replace(/\d+/g, "")).number;
    for (let row = top; row <= bottom; row++)
      for (let col = left; col <= right; col++) {
        const cell = sheet.getCell(row, col);
        // A merged range's other cells repeat its first cell's value in ExcelJS; Excel has them empty.
        if (!cell.isMerged || cell.master === cell) ours.set(`${sheet.name}!${range}!${row - top}!${col - left}`, cellPlain(cell as never));
        // Cells the app sets over a formula go to Excel as plain values (else Excel would work them out again).
        if (fixed.has(`${sheet.name}!${row}!${col}`)) cell.value = cellPlain(cell as never) as never;
      }
  }
  // Fixed cells on sheets not printed (none expected) too.
  for (const id of fixed) {
    const [name, row, col] = id.split("!");
    const cell = workbook.getWorksheet(name)?.getCell(Number(row), Number(col));
    if (cell && typeof cell.value === "object" && cell.value) cell.value = cellPlain(cell as never) as never;
  }
  const raw = join(work, "filled-exceljs.xlsx");
  const filled = join(work, "filled.xlsx");
  await workbook.xlsx.writeFile(raw);
  // Excel won't open ExcelJS's file of this workbook as it is; openpyxl writes the same cells and formulas in a form it opens.
  execFileSync("python", ["-W", "ignore", "-c", "import sys, openpyxl; openpyxl.load_workbook(sys.argv[1]).save(sys.argv[2])", raw, filled], { stdio: "inherit" });
  const xl = oracle(filled, [{ name: "filled", edits: [] }], reads).filled;
  const diffs: string[] = [];
  let compared = 0;
  for (const { sheet, range } of reads) {
    const grid = xl[`${sheet}!${range}`] ?? [];
    grid.forEach((line, r) =>
      line.forEach((value, c) => {
        const id = `${sheet}!${range}!${r}!${c}`;
        if (!ours.has(id)) return;
        const mine = ours.get(id);
        if (typeof value !== "number" && typeof mine !== "number") return;
        compared++;
        if (Math.abs(num(value) - num(mine)) > 0.005) diffs.push(`| ${sheet.trim()} | ${range.split(":")[0].replace(/\d+/g, "")}+${c} row ${Number(range.replace(/\$/g, "").split(":")[0].replace(/\D+/g, "")) + r} | ${fmt(num(value))} | ${fmt(num(mine))} |`);
      }),
    );
  }
  report.push(`## ${diffs.length ? "FAIL" : "PASS"} · print engine: the filled workbook worked out by the app vs by Excel`, "", `${compared} numeric cells on ${reads.length} printed sheets compared, ${diffs.length} differ.`, "");
  if (diffs.length) report.push("| Sheet | Cell | Excel | App |", "|---|---|---:|---:|", ...diffs.slice(0, 60), "");
}
const out = process.argv[2] ?? join(work, "report.md");
writeFileSync(out, report.join("\n"));
console.log(report.filter((line) => line.startsWith("## ") || line.startsWith("**")).join("\n"));
console.log(`\nReport: ${out}`);

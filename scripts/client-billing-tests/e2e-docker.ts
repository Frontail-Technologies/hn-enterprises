/**
 * End-to-end on the Docker test stack (API on 127.0.0.1:4555, never the live server):
 *   bun scripts/client-billing-tests/e2e-docker.ts <loginFile> <projectId> [reportPath]
 *
 * Imports RA-10 then RA-11 (the client's Excel, as the import page sends it), checks the chain, makes
 * RA-12 in the app (quantities typed), submits it as the bill page does, makes RA-13 and checks its
 * "previous" is RA-12's cumulative, reopens / changes / resubmits RA-12 and checks RA-13 follows, and
 * checks every submitted bill's Payments ledger row. The project's RA bills must be cleared first.
 */
import { existsSync, readFileSync, writeFileSync } from "fs";
import { dirname, join, resolve } from "path";
import { fileURLToPath } from "url";
import { importBillWorkbook } from "../../src/features/client-billing/import-workbook";
import { buildRaBill, snapshotOf, type RaBillView } from "../../src/features/client-billing/ra-bill";
import type { BillData, RaBill } from "../../src/features/client-billing/types";

const API = "http://127.0.0.1:4555/api";
const [loginFile, projectId, reportPath] = process.argv.slice(2);
if (!loginFile || !projectId) throw new Error("usage: e2e-docker.ts <loginFile> <projectId> [reportPath]");
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const FILE_10 = process.env.CLIENT_BILL_10 ?? join(ROOT, "references/reports/BILL DETAILS-10.xlsx");
const FILE_11 = process.env.CLIENT_BILL_11 ?? join(ROOT, "references/reports/BILL DETAILS-11 (1).xlsx");
for (const file of [FILE_10, FILE_11]) if (!existsSync(file)) throw new Error(`Missing ${file}`);

const creds = Object.fromEntries(readFileSync(loginFile, "utf8").split(/\r?\n/).filter(Boolean).map((line) => [line.split(":")[0].trim(), line.slice(line.indexOf(":") + 1).trim()]));
let cookie = "";
async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API}${path}`, { method, headers: { "Content-Type": "application/json", cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
  const setCookie = response.headers.getSetCookie?.() ?? [];
  if (setCookie.length) cookie = setCookie.map((value) => value.split(";")[0]).join("; ");
  const payload = (await response.json().catch(() => null)) as { success?: boolean; data?: T; message?: string } | null;
  if (!response.ok || payload?.success === false) throw new Error(`${method} ${path}: ${response.status} ${payload?.message ?? ""}`);
  return payload?.data as T;
}

const results: { name: string; ok: boolean; detail: string }[] = [];
const check = (name: string, ok: boolean, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
};
const near = (a: number, b: number, tolerance = 0.01) => Math.abs(a - b) <= tolerance;
const inr = (value: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value);

const load = async (file: string) => {
  const bytes = readFileSync(file);
  return importBillWorkbook(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
};

await call("POST", "/auth/login", { identifier: creds.Username, password: creds.Password });
const existing = await call<RaBill[]>("GET", `/client-billing/projects/${projectId}/bills`);
if (existing.length) throw new Error(`The project still has ${existing.length} RA bills: clear them first`);

// ---- 1. Import RA-10, then RA-11 (as the import page does: items + SIVs + opening bill) ----
const ra10 = await load(FILE_10);
const ra11 = await load(FILE_11);
await call("POST", `/client-billing/projects/${projectId}/bills/import`, { items: ra10.items, sivs: ra10.sivs, opening: ra10.opening });
let bills = await call<RaBill[]>("GET", `/client-billing/projects/${projectId}/bills`);
const b10 = bills.find((bill) => bill.sequence === 10)!;
check("RA-10 imported", !!b10 && b10.snapshot?.imported === true, b10 ? `${b10.raNo}, incl. GST ₹${inr(Number(b10.totalInclGst))}` : "");
check("RA-10 totals = its Excel", near(Number(b10.totalInclGst), 9441278.85) && near(Number(b10.netPayable), 9201246.34), `incl. GST ₹${inr(Number(b10.totalInclGst))}, net ₹${inr(Number(b10.netPayable))}`);

// The import page's continuity check, worked out the same way.
const appDone = b10.snapshot!.mop.workDone;
const xlPrevious = ra11.opening!.snapshot.mopPrevious!.workDone;
check("RA-11 carries on from RA-10 (Upto previous bill)", near(appDone, xlPrevious, 1), `Excel ₹${inr(xlPrevious)} vs app ₹${inr(appDone)}`);
const lineGaps = Object.entries(ra11.opening!.snapshot.previousQty ?? {}).filter(([id, qty]) => id in b10.snapshot!.cumulative && Math.abs(qty - b10.snapshot!.cumulative[id]) > 1e-6);
check("RA-11 previous qty = RA-10 cumulative, every line", lineGaps.length === 0, lineGaps.length ? `${lineGaps.length} lines differ` : "");

await call("POST", `/client-billing/projects/${projectId}/bills/import`, { items: ra11.items, sivs: ra11.sivs, opening: ra11.opening });
bills = await call<RaBill[]>("GET", `/client-billing/projects/${projectId}/bills`);
const b11 = bills.find((bill) => bill.sequence === 11)!;
check("RA-11 imported", !!b11, b11 ? `incl. GST ₹${inr(Number(b11.totalInclGst))}, net ₹${inr(Number(b11.netPayable))}` : "");
check("RA-11 totals = its Excel", near(Number(b11.totalInclGst), 4143141.59) && near(Number(b11.netPayable), 4037807.48));

// ---- 2. RA-12 made in the app: quantities typed, submitted as the bill page does ----
const typed = { R56: 300, R57: 300, R58: 300, R46: 120 }; // 90 mm laying / testing / pre-commissioning 300 m, 32 mm laying 120 m
const created = await call<RaBill>("POST", `/client-billing/projects/${projectId}/bills`, { sequence: 12, raNo: "RO-01 OF RA-12", periodFrom: "2026-11-01", periodTo: "2026-11-30", invoiceNo: "PBGPL/PKG/17/26-27", invoiceDate: "2026-12-20", overrides: { currentQty: typed } });

async function viewOf(id: string) {
  const data = await call<BillData>("GET", `/client-billing/bills/${id}/data`);
  return { data, view: buildRaBill(data) };
}
const submit = async (id: string) => {
  const { data, view } = await viewOf(id);
  await call("POST", `/client-billing/bills/${id}/submit`, {
    snapshot: snapshotOf(view, data),
    totals: {
      totalExclGst: view.totals.current + view.mop.extraWork.current,
      gst: view.gst.cgst + view.gst.sgst,
      totalInclGst: view.gst.total,
      netPayable: view.mop.netPayable.current,
      incomeTaxTds: view.mop.incomeTaxTds.current,
      gstTds: view.mop.gstTds.current,
      retention: view.mop.retention.current - view.mop.retentionRelease.current,
    },
  });
  return view;
};
const lineOf = (view: RaBillView, id: string) => view.aom.flatMap((item) => item.lines).find((line) => line.breakup.id === id)!;

const { data: data12, view: draft12 } = await viewOf(created.id);
check("RA-12's previous bill is RA-11", data12.previous?.sequence === 11, data12.previous?.raNo ?? "none");
const l56 = lineOf(draft12, "R56");
check("RA-12 90 mm laying: previous = RA-11 cumulative (17,072.6), current 300", near(l56.previous, 17072.6, 1e-6) && l56.current === 300, `previous ${l56.previous}, current ${l56.current}, cumulative ${l56.cumulative}`);
check("RA-12 90 mm laying amount = 300 × 820.11 × 75%", near(l56.currentAmount, 300 * 820.11 * 0.75), `₹${inr(l56.currentAmount)}`);
const expected12 = Object.entries(typed).reduce((sum, [id, qty]) => sum + qty * lineOf(draft12, id).breakupRate, 0);
check("RA-12 total = sum of typed lines × break-up rates", near(draft12.totals.current, expected12), `₹${inr(draft12.totals.current)} vs ₹${inr(expected12)}`);
check("RA-12 MOP previous = RA-11 cumulative", near(draft12.mop.workDone.previous, 65316561.85, 0.01), `₹${inr(draft12.mop.workDone.previous)}`);
const view12 = await submit(created.id);

// Ledger row of RA-12.
const ledgerOf = async (bill: RaBill) => (await call<RaBill[]>("GET", `/client-billing/projects/${projectId}/bills`)).find((row) => row.id === bill.id)!;
const s12 = await ledgerOf(created);
check("RA-12 submitted with its ledger row", s12.status === "submitted" && !!s12.ledgerBillId);
check("RA-12 stored totals = the bill's", near(Number(s12.totalInclGst), view12.gst.total) && near(Number(s12.netPayable), view12.mop.netPayable.current), `incl. GST ₹${inr(Number(s12.totalInclGst))}, net ₹${inr(Number(s12.netPayable))}`);
check("RA-12 Payments: net receivable = MOP net payable", near(Number(s12.payment?.netReceivable ?? NaN), view12.mop.netPayable.current, 0.05), `ledger ₹${inr(Number(s12.payment?.netReceivable ?? NaN))} vs MOP ₹${inr(view12.mop.netPayable.current)}`);

// ---- 3. RA-13 follows RA-12 ----
const b13 = await call<RaBill>("POST", `/client-billing/projects/${projectId}/bills`, { sequence: 13, raNo: "RO-01 OF RA-13", periodFrom: "2026-12-01", periodTo: "2026-12-31", invoiceNo: "PBGPL/PKG/18/26-27", invoiceDate: "2027-01-05", overrides: {} });
let v13 = (await viewOf(b13.id)).view;
check("RA-13 90 mm laying previous = RA-12 cumulative (17,372.6)", near(lineOf(v13, "R56").previous, 17372.6, 1e-6), `${lineOf(v13, "R56").previous}`);
check("RA-13 MOP previous = RA-12 cumulative", near(v13.mop.workDone.previous, view12.mop.workDone.cumulative), `₹${inr(v13.mop.workDone.previous)} vs ₹${inr(view12.mop.workDone.cumulative)}`);
check("RA-13 FIM: RA-12's 300 m of 90 mm in earlier bills", (v13.fim.find((row) => row.key === "mdpe90")?.history.find((entry) => entry.raNo === "RO-01 OF RA-12")?.qty ?? 0) === 300);

// ---- 4. RA-12 reopened, changed, resubmitted: RA-13 follows ----
await call("POST", `/client-billing/bills/${created.id}/reopen`);
await call("PATCH", `/client-billing/bills/${created.id}`, { overrides: { currentQty: { ...typed, R56: 350 } } });
const view12b = await submit(created.id);
v13 = (await viewOf(b13.id)).view;
check("After RA-12 changed (350 m), RA-13 previous = 17,422.6", near(lineOf(v13, "R56").previous, 17422.6, 1e-6), `${lineOf(v13, "R56").previous}`);
const s12b = await ledgerOf(created);
check("RA-12 ledger updated after resubmit", near(Number(s12b.totalInclGst), view12b.gst.total), `₹${inr(Number(s12b.totalInclGst))}`);

// ---- 5. A submitted bill can't be deleted; RA-13 (draft) can ----
let refused = false;
try {
  await call("DELETE", `/client-billing/bills/${created.id}`);
} catch {
  refused = true;
}
check("Submitted RA-12 can't be deleted", refused);
await call("DELETE", `/client-billing/bills/${b13.id}`);
check("Draft RA-13 deleted", !(await call<RaBill[]>("GET", `/client-billing/projects/${projectId}/bills`)).some((bill) => bill.id === b13.id));

const passed = results.filter((result) => result.ok).length;
const report = ["# Client billing end-to-end (Docker)", "", "| Check | Result | Detail |", "|---|---|---|", ...results.map((result) => `| ${result.name} | ${result.ok ? "PASS" : "FAIL"} | ${result.detail} |`), "", `**${passed} of ${results.length} checks pass.**`];
if (reportPath) writeFileSync(reportPath, report.join("\n"));
console.log(`\n${passed} of ${results.length} checks pass.`);

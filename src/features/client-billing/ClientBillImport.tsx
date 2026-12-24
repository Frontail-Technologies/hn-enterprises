"use client";

import { useMemo, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ImportWorkspace, type ImportPreviewColumn, type ImportRowDraft, type ImportWorkspaceConfig, type RowEditorProps } from "@/components/shared/import-workspace";
import { FormField } from "@/components/shared/FormField";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api-client";
import { uploadFile } from "@/lib/upload";
import { clientBillingApi } from "./client-billing.api";
import { importBillWorkbook, type ImportedWorkbook } from "./import-workbook";
import { longDate } from "./ra-bill";
import { qty, rupees } from "./sheet-ui";
import { SIV_MATERIALS, type ProjectContract, type RaBill } from "./types";

/**
 * Client Billing → Import the client's Excel bill (SAP BILL workbook), on the same import page as the
 * app's other imports: upload, review every row (the opening RA bill, each priced item of the schedule
 * of rates, each SIV), fix a rate or leave a row out, then import (all in one go).
 */

type Row = {
  kind: "Opening bill" | "Rate" | "SIV";
  /** RA no. / item code / SIV no. */
  ref: string;
  title: string;
  detail: string;
  /** Unit rate (Rate rows; can be corrected). */
  rate: string;
  /** Index in the workbook's items / sivs. */
  index: number;
};

const COLUMNS: ImportPreviewColumn<Row>[] = [
  { key: "kind", label: "What", width: 120, getValue: (row) => row.data.kind },
  { key: "ref", label: "No.", width: 170, getValue: (row) => row.data.ref },
  { key: "title", label: "Description", width: 360, getValue: (row) => row.data.title },
  { key: "rate", label: "Rate", width: 110, getValue: (row) => (row.data.kind === "Rate" ? row.data.rate : "") },
  { key: "detail", label: "Details", width: 320, getValue: (row) => row.data.detail },
];

function RowEditor({ data, onChange, errors }: RowEditorProps<Row>) {
  return (
    <div className="space-y-3">
      {errors.length ? (
        <ul className="list-inside list-disc rounded-lg border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">
          {errors.map((error, index) => (
            <li key={index}>{error.message}</li>
          ))}
        </ul>
      ) : null}
      <p className="text-sm">
        <b>{data.ref}</b> {data.title}
      </p>
      <p className="text-xs text-muted-foreground">{data.detail}</p>
      {data.kind === "Rate" ? (
        <FormField label="Unit rate (Rs.)" required>
          <Input inputMode="decimal" value={data.rate} onChange={(event) => onChange({ ...data, rate: event.target.value })} />
        </FormField>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing to change here: leave the row out with Remove if it shouldn&apos;t be imported.</p>
      )}
    </div>
  );
}

const inr = (value: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value);

/**
 * Does this Excel carry on from the bill before it in the app? Its "previous" must be that bill's
 * cumulative (else work is billed twice or left out), and its period must come after that bill's.
 */
function continuityWarnings(opening: NonNullable<ImportedWorkbook["opening"]>, bills: RaBill[]) {
  const before = bills.filter((bill) => bill.sequence < opening.sequence && bill.snapshot).sort((a, b) => b.sequence - a.sequence)[0];
  if (!before?.snapshot) return [];
  const warnings: string[] = [];
  const appDone = before.snapshot.mop?.workDone;
  const xlPrevious = opening.snapshot.mopPrevious?.workDone;
  if (typeof appDone === "number" && typeof xlPrevious === "number" && Math.abs(appDone - xlPrevious) > 1)
    warnings.push(`"Upto previous bill" here is ₹${inr(xlPrevious)}, but ${before.raNo} in the app comes to ₹${inr(appDone)} (difference ₹${inr(xlPrevious - appDone)}): this Excel doesn't carry on from ${before.raNo}`);
  const lines = Object.entries(opening.snapshot.previousQty ?? {}).filter(([id, qty]) => id in (before.snapshot?.cumulative ?? {}) && Math.abs(qty - (before.snapshot?.cumulative[id] ?? 0)) > 1e-6);
  if (lines.length) warnings.push(`${lines.length} line(s) have a previous quantity different from ${before.raNo}'s cumulative (AOP rows ${lines.slice(0, 6).map(([id]) => id.replace(/^R/, "")).join(", ")}${lines.length > 6 ? "…" : ""})`);
  if (before.periodTo && opening.periodFrom && opening.periodFrom.slice(0, 10) <= before.periodTo.slice(0, 10))
    warnings.push(`Measurement period starts ${longDate(opening.periodFrom)}, not after ${before.raNo}'s period (to ${longDate(before.periodTo)})`);
  return warnings;
}

/** Upload the workbook and make it the project's bill template (the contract's other fields are kept). */
async function saveTemplate(projectId: string, file: File, raNo: string) {
  const uploaded = await uploadFile(file, "client-bills", projectId);
  const project = await apiRequest<{ contract?: ProjectContract | null }>(`/projects/${projectId}`);
  await clientBillingApi.saveContract(projectId, { ...(project.contract ?? {}), billTemplate: { url: uploaded.url, fileName: file.name, raNo, savedAt: new Date().toISOString() } });
}

const check = (data: Row) => (data.kind === "Rate" && !(Number(data.rate) >= 0 && data.rate.trim() !== "") ? "Rate must be a number" : undefined);

export function ClientBillImport() {
  const projectId = useSearchParams().get("projectId") ?? "";
  const queryClient = useQueryClient();
  // The workbook read at preview; the commit sends it (with the rows kept and rates corrected).
  const workbook = useRef<ImportedWorkbook | null>(null);
  // The file itself: a bill workbook is kept as the project's print template (its sheets print every RA bill).
  const source = useRef<File | null>(null);

  const config = useMemo<ImportWorkspaceConfig<Row>>(
    () => ({
      module: "client-bills",
      title: "Import the client's Excel bill",
      description:
        "The client's SAP BILL workbook (AOP, MOP, FIM, GST INVOICE, SIV SUMMARY sheets): its AOP becomes the project's schedule of rates, the bill itself the opening RA bill (the next bill's \"previous\" carries on from it), and its SIV rows go to the project's SIVs. Review every row, correct a rate or remove a row, then import.",
      entityLabelPlural: "rows",
      columns: COLUMNS,
      renderEditor: (props) => <RowEditor {...props} />,

      async preview(file) {
        if (!projectId) throw new Error("Open the import from Client Billing → RA Bills (the project is missing)");
        const [parsed, bills, sivs] = await Promise.all([importBillWorkbook(await file.arrayBuffer()), clientBillingApi.bills(projectId), clientBillingApi.sivs(projectId).catch(() => [])]);
        workbook.current = parsed;
        source.current = file;
        const rows: ImportRowDraft<Row>[] = [];
        let number = 1;
        const push = (data: Row, error?: string, warnings: string[] = []) =>
          rows.push({
            tempId: `${data.kind}-${data.index}`,
            rowNumber: number++,
            data,
            status: error ? "invalid" : warnings.length ? "warning" : "valid",
            errors: error ? [{ message: error }] : [],
            warnings: warnings.map((message) => ({ message })),
            isEdited: false,
            isRemoved: false,
          });

        const opening = parsed.opening;
        if (!opening)
          push(
            { kind: "Opening bill", ref: "-", title: "No RA bill number found (GST INVOICE sheet)", detail: "Only the schedule of rates will be imported", rate: "", index: -1 },
            undefined,
            ["No opening bill in this workbook", ...parsed.warnings],
          );
        if (opening) {
          const clash = bills.find((bill) => bill.sequence === opening.sequence && !bill.snapshot?.imported);
          const later = bills.filter((bill) => bill.sequence > opening.sequence);
          const continuity = continuityWarnings(opening, bills);
          push(
            {
              kind: "Opening bill",
              ref: opening.raNo,
              title: `${longDate(opening.periodFrom)} to ${longDate(opening.periodTo)} · invoice ${opening.invoiceNo || "-"}`,
              detail: `This bill ${rupees(opening.totals.totalInclGst)} incl. GST, net ${rupees(opening.totals.netPayable)}; next bill no. ${opening.sequence + 1}`,
              rate: "",
              index: 0,
            },
            clash ? `${clash.raNo} already exists in the app (${clash.status}): delete it first, or import a later bill` : undefined,
            [
              ...continuity,
              ...parsed.warnings,
              ...(later.length ? [`The app already has ${later.map((bill) => bill.raNo).join(", ")} after this one: their "previous" figures will come from this import`] : []),
            ],
          );
        }
        parsed.items.forEach((item, index) => {
          if (!item.breakups.length) return;
          push({
            kind: "Rate",
            ref: item.code,
            title: item.title,
            detail: item.breakups.map((breakup) => `${Math.round(breakup.percent * 100)}%${breakup.measure ? " (from app work)" : ""}`).join(" · ") + (item.unit ? ` · per ${item.unit}` : ""),
            rate: item.rate === null || item.rate === undefined ? "" : String(item.rate),
            index,
          });
        });
        const known = new Set(sivs.map((siv) => `${siv.sivNo.replace(/\s+/g, "").toUpperCase()}|${(siv.date ?? "").slice(0, 10)}`));
        parsed.sivs.forEach((siv, index) => {
          const quantities = SIV_MATERIALS.filter(({ key }) => siv.quantities?.[key]).map(({ key, short }) => `${short} ${qty(siv.quantities?.[key] ?? 0)}`);
          const already = known.has(`${siv.sivNo.replace(/\s+/g, "").toUpperCase()}|${(siv.date ?? "").slice(0, 10)}`);
          push({ kind: "SIV", ref: siv.sivNo, title: longDate(siv.date) || "", detail: quantities.join(" · "), rate: "", index }, undefined, already ? ["Already in the project's SIVs: it will be skipped"] : []);
        });
        return { rows };
      },

      async validateRow(row) {
        const error = row.data.kind === "Opening bill" ? row.errors[0]?.message : check(row.data);
        return { data: row.data, status: error ? "invalid" : row.warnings.length ? "warning" : "valid", errors: error ? [{ message: error }] : [], warnings: row.warnings };
      },

      async commit(rows) {
        const parsed = workbook.current;
        if (!parsed) throw new Error("Upload the workbook again");
        const kept = (kind: Row["kind"]) => rows.filter((row) => row.data.kind === kind && !row.isRemoved);
        const rates = new Map(kept("Rate").map((row) => [row.data.index, Number(row.data.rate)]));
        // Items left out keep no rate and no stages (so nothing is billed on them).
        const items = parsed.items.map((item, index) => (item.breakups.length && !rates.has(index) ? { ...item, breakups: [] } : rates.has(index) ? { ...item, rate: rates.get(index)! } : item));
        const sivs = kept("SIV").map((row) => parsed.sivs[row.data.index]);
        const bill = kept("Opening bill").find((row) => row.data.index === 0);
        try {
          if (parsed.opening && bill) await clientBillingApi.importBill(projectId, { items, sivs, opening: parsed.opening });
          else await clientBillingApi.saveSor(projectId, items);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Couldn't import the workbook";
          return { imported: 0, failed: rows.map((row) => ({ tempId: row.tempId, message })) };
        }
        if (parsed.opening && bill && source.current) {
          try {
            await saveTemplate(projectId, source.current, parsed.opening.raNo);
          } catch {
            toast.warning("Imported, but the Excel couldn't be kept as the print template");
          }
        }
        await queryClient.invalidateQueries({ queryKey: ["client-billing"] });
        return { imported: rows.length, failed: [] };
      },
    }),
    [projectId, queryClient],
  );

  return <ImportWorkspace config={config} backHref={`/billing?tab=client&projectId=${projectId}`} backLabel="Back to Client Billing" />;
}

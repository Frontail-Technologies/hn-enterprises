"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowCounterClockwiseIcon, CheckCircleIcon, FileXlsIcon, FloppyDiskIcon, PrinterIcon, TrashIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { DatePicker } from "@/components/shared/DatePicker";
import { DeleteConfirmDialog } from "@/components/shared/DeleteConfirmDialog";
import { FormField } from "@/components/shared/FormField";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageLoading } from "@/components/shared/PageLoading";
import { SectionCard } from "@/components/shared/SectionCard";
import { UnderlineTabs } from "@/components/shared/UnderlineTabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUrlTab } from "@/hooks/useUrlTab";
import { useBreadcrumbLabel } from "@/components/layout/BreadcrumbLabelContext";
import { buildRaBill, longDate, snapshotOf, type RaBillView } from "./ra-bill";
import { AbstractSheet, CheckListSheet, CoveringLetter, FimSheet, FinalSummarySheet, GstInvoiceSheet, LayingSheets, MarkerSheet, MopSheet, SivSheet, StickerSheet } from "./RaBillSheets";
import { downloadRaBillWorkbook } from "./ra-excel";
import { rupees } from "./sheet-ui";
import type { BillData, RaBillOverrides } from "./types";
import { useRaBillActions, useRaBillData } from "./useClientBilling";

const SHEETS = ["laying", "commissioning", "markers", "final", "aom", "aop", "mop", "invoice", "siv", "fim", "letter", "checklist", "sticker"] as const;
type Sheet = (typeof SHEETS)[number];
const SHEET_TABS: { id: Sheet; label: string }[] = [
  { id: "laying", label: "Laying" },
  { id: "commissioning", label: "Commissioning" },
  { id: "markers", label: "Marker Summary" },
  { id: "final", label: "Final Summary" },
  { id: "aom", label: "AOM" },
  { id: "aop", label: "AOP" },
  { id: "mop", label: "MOP" },
  { id: "invoice", label: "GST Invoice" },
  { id: "siv", label: "SIV" },
  { id: "fim", label: "FIM" },
  { id: "letter", label: "Covering Letter" },
  { id: "checklist", label: "Check List" },
  { id: "sticker", label: "Sticker" },
];

type Draft = { raNo: string; periodFrom: string; periodTo: string; invoiceNo: string; invoiceDate: string; overrides: RaBillOverrides };

/** One RA bill: its details, every sheet of the client's workbook, and submit / reopen. */
export function RaBillPage({ id }: { id: string }) {
  const router = useRouter();
  const { data, isLoading, isError } = useRaBillData(id);
  const [sheet, setSheet] = useUrlTab<Sheet>(SHEETS, "laying", "sheet");
  const [draft, setDraft] = useState<Draft | null>(null);
  const actions = useRaBillActions(id, data?.bill.projectId ?? "");
  useBreadcrumbLabel(id, data?.bill.raNo);

  const bill = data?.bill;
  const imported = Boolean(bill?.snapshot?.imported);
  const editable = bill?.status === "draft";
  const shown = useMemo<Draft | null>(
    () => (bill ? (draft ?? { raNo: bill.raNo, periodFrom: bill.periodFrom, periodTo: bill.periodTo, invoiceNo: bill.invoiceNo ?? "", invoiceDate: bill.invoiceDate ?? "", overrides: bill.overrides ?? {} }) : null),
    [bill, draft],
  );

  // A submitted bill shows what was frozen; a draft is worked out live (with the unsaved changes).
  const view = useMemo<RaBillView | null>(() => {
    if (!data || !shown) return null;
    const frozen = data.bill.status === "submitted" ? (data.bill.snapshot?.view as RaBillView | undefined) : undefined;
    if (frozen) return frozen;
    const live: BillData = { ...data, bill: { ...data.bill, ...shown, invoiceNo: shown.invoiceNo || null, invoiceDate: shown.invoiceDate || null } };
    return buildRaBill(live);
  }, [data, shown]);

  if (isLoading) return <PageLoading />;
  if (isError || !data || !bill || !shown) return <p className="p-6 text-sm text-destructive">Couldn&apos;t load this RA bill.</p>;

  const edit = (patch: Partial<Draft>) => setDraft({ ...shown, ...patch });
  const setOverride = (patch: Partial<RaBillOverrides>) => edit({ overrides: { ...shown.overrides, ...patch } });
  const typeQty = (breakupId: string, value: number | undefined) => {
    const next = { ...(shown.overrides.currentQty ?? {}) };
    if (value === undefined) delete next[breakupId];
    else next[breakupId] = value;
    setOverride({ currentQty: next });
  };
  const save = () =>
    draft &&
    actions.update.mutate(
      { raNo: draft.raNo, periodFrom: draft.periodFrom, periodTo: draft.periodTo, invoiceNo: draft.invoiceNo, invoiceDate: draft.invoiceDate, overrides: draft.overrides },
      { onSuccess: () => setDraft(null) },
    );
  const submit = async () => {
    if (!view) return;
    if (draft) await actions.update.mutateAsync({ raNo: draft.raNo, periodFrom: draft.periodFrom, periodTo: draft.periodTo, invoiceNo: draft.invoiceNo, invoiceDate: draft.invoiceDate, overrides: draft.overrides });
    setDraft(null);
    await actions.submit.mutateAsync({
      snapshot: snapshotOf(view, data),
      totals: { totalExclGst: view.totals.current + view.mop.extraWork.current, gst: view.gst.cgst + view.gst.sgst, totalInclGst: view.gst.total, netPayable: view.mop.netPayable.current },
    });
  };
  const back = `/billing?tab=client&projectId=${bill.projectId}`;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={bill.raNo}
        eyebrow={`Client Billing · ${data.project.name}`}
        iconName="billing"
        backHref={back}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {view && !imported ? (
              <>
                <Button type="button" variant="outline" onClick={() => window.print()} title="Print the open sheet">
                  <PrinterIcon /> Print
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    void downloadRaBillWorkbook(view, `${bill.raNo.replace(/[^\w.-]+/g, "_")}.xlsx`).catch((error: Error) => toast.error(error.message || "Couldn't make the workbook"))
                  }
                >
                  <FileXlsIcon /> Excel
                </Button>
              </>
            ) : null}
            <span className={editable ? "text-xs font-semibold text-warning-foreground" : "text-xs font-semibold text-success"}>{imported ? "Imported from Excel" : editable ? "Draft" : `Submitted ${longDate(bill.submittedAt)}`}</span>
            {editable ? (
              <>
                <DeleteConfirmDialog
                  itemName={bill.raNo}
                  onConfirm={() => actions.remove.mutate(undefined, { onSuccess: () => router.push(back) })}
                  trigger={
                    <Button type="button" variant="outline">
                      <TrashIcon /> Delete
                    </Button>
                  }
                />
                <Button type="button" variant="outline" disabled={!draft || actions.update.isPending} onClick={save}>
                  <FloppyDiskIcon /> Save
                </Button>
                <Button type="button" disabled={actions.submit.isPending || !data.sor.length} onClick={() => void submit()}>
                  <CheckCircleIcon /> Submit bill
                </Button>
              </>
            ) : imported ? null : (
              <Button type="button" variant="outline" disabled={actions.reopen.isPending} onClick={() => actions.reopen.mutate()}>
                <ArrowCounterClockwiseIcon /> Reopen
              </Button>
            )}
          </div>
        }
      />

      <SectionCard title="Bill">
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <FormField label="RA bill no." className="xl:col-span-2">
            <Input className="h-9" value={shown.raNo} disabled={!editable} onChange={(event) => edit({ raNo: event.target.value })} />
          </FormField>
          <FormField label="Period from">{editable ? <DatePicker value={shown.periodFrom} onChange={(value) => edit({ periodFrom: value })} /> : <Input className="h-9" disabled value={longDate(shown.periodFrom)} />}</FormField>
          <FormField label="Period to">{editable ? <DatePicker value={shown.periodTo} onChange={(value) => edit({ periodTo: value })} /> : <Input className="h-9" disabled value={longDate(shown.periodTo)} />}</FormField>
          <FormField label="Invoice no.">
            <Input className="h-9" value={shown.invoiceNo} disabled={!editable} onChange={(event) => edit({ invoiceNo: event.target.value })} />
          </FormField>
          <FormField label="Invoice date">{editable ? <DatePicker value={shown.invoiceDate} onChange={(value) => edit({ invoiceDate: value })} /> : <Input className="h-9" disabled value={longDate(shown.invoiceDate)} />}</FormField>
          {editable ? (
            <>
              <FormField label="Extra work excl. GST (Rs.)">
                <Input className="h-9" type="number" step="any" value={shown.overrides.extraWork ?? ""} onChange={(event) => setOverride({ extraWork: event.target.value === "" ? undefined : Number(event.target.value) })} />
              </FormField>
              <FormField label="Retention this bill (Rs.)">
                <Input className="h-9" type="number" step="any" value={shown.overrides.retention ?? ""} placeholder="auto" onChange={(event) => setOverride({ retention: event.target.value === "" ? undefined : Number(event.target.value) })} />
              </FormField>
              <FormField label="Retention release (Rs.)">
                <Input className="h-9" type="number" step="any" value={shown.overrides.retentionRelease ?? ""} onChange={(event) => setOverride({ retentionRelease: event.target.value === "" ? undefined : Number(event.target.value) })} />
              </FormField>
            </>
          ) : null}
        </div>
        {view ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            {[
              ["This bill excl. GST", view.totals.current + view.mop.extraWork.current],
              ["GST (CGST + SGST)", view.gst.cgst + view.gst.sgst],
              ["This bill incl. GST", view.gst.total],
              ["Net payable", view.mop.netPayable.current],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-lg font-bold tabular-nums">{rupees(Number(value))}</p>
              </div>
            ))}
          </div>
        ) : null}
        {!data.sor.length ? <p className="mt-3 text-sm text-warning-foreground">This project has no schedule of rates yet: import it (Client Billing → Schedule of Rates) before submitting.</p> : null}
      </SectionCard>

      {view && !imported ? (
        <div className="rounded-card border border-border bg-card p-4 shadow-card">
          <UnderlineTabs items={SHEET_TABS} active={sheet} onChange={(next) => setSheet(next as Sheet)} />
          <div className="ra-print-area pt-4">
            {sheet === "laying" || sheet === "commissioning" ? <LayingSheets view={view} kind={sheet} /> : null}
            {sheet === "markers" ? <MarkerSheet view={view} /> : null}
            {sheet === "final" ? <FinalSummarySheet view={view} /> : null}
            {sheet === "aom" || sheet === "aop" ? <AbstractSheet view={view} kind={sheet} editable={editable} typed={shown.overrides.currentQty ?? {}} onType={typeQty} /> : null}
            {sheet === "mop" ? <MopSheet view={view} /> : null}
            {sheet === "invoice" ? <GstInvoiceSheet view={view} /> : null}
            {sheet === "siv" ? <SivSheet view={view} /> : null}
            {sheet === "fim" ? <FimSheet view={view} /> : null}
            {sheet === "letter" ? <CoveringLetter view={view} /> : null}
            {sheet === "checklist" ? <CheckListSheet view={view} /> : null}
            {sheet === "sticker" ? <StickerSheet view={view} /> : null}
          </div>
        </div>
      ) : imported ? (
        <p className="rounded-card border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">This is the last bill made in Excel, kept for its cumulative figures (the next bill&apos;s &quot;previous&quot;). Its sheets stay in the Excel file.</p>
      ) : null}
    </div>
  );
}

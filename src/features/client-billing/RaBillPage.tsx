"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowCounterClockwiseIcon, CheckCircleIcon, FileXlsIcon, FloppyDiskIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { DatePicker } from "@/components/shared/DatePicker";
import { DeleteConfirmDialog } from "@/components/shared/DeleteConfirmDialog";
import { LockedMark, LockToggle } from "@/components/shared/RecordLock";
import { FormField } from "@/components/shared/FormField";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageLoading } from "@/components/shared/PageLoading";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBreadcrumbLabel } from "@/components/layout/BreadcrumbLabelContext";
import { buildRaBill, longDate, snapshotOf, type RaBillView } from "./ra-bill";
import { downloadRaBillWorkbook } from "./ra-excel";
import { EditRaBillDialog } from "./EditRaBillDialog";
import { RaBillTables } from "./RaBillTables";
import { RaDocumentButtons } from "./RaDocuments";
import { BILL_TEMPLATE_URL } from "./template/sheet-names";
import { rupees } from "./sheet-ui";
import type { BillData, BillSnapshot, RaBillOverrides } from "./types";
import { useDeleteRaBill, useDeleteSiv, useRaBillActions, useRaBillData } from "./useClientBilling";

type Draft = { raNo: string; periodFrom: string; periodTo: string; invoiceNo: string; invoiceDate: string; overrides: RaBillOverrides };

/** One RA bill: its details, every sheet of the client's workbook, and submit / reopen. */
export function RaBillPage({ id }: { id: string }) {
  const router = useRouter();
  const { data, isLoading, isError } = useRaBillData(id);
  const [draft, setDraft] = useState<Draft | null>(null);
  const actions = useRaBillActions(id, data?.bill.projectId ?? "");
  const deleteSiv = useDeleteSiv(data?.bill.projectId ?? "");
  const removeBill = useDeleteRaBill(data?.bill.projectId ?? "");
  useBreadcrumbLabel(id, data?.bill.raNo);

  const bill = data?.bill;
  const imported = Boolean(bill?.snapshot?.imported);
  const editable = bill?.status === "draft";
  const lock = data?.lock ?? { isLocked: false, lockedByName: "" };
  const locked = lock.isLocked;
  const [editingDetails, setEditingDetails] = useState(false);
  const shown = useMemo<Draft | null>(
    () => (bill ? (draft ?? { raNo: bill.raNo, periodFrom: bill.periodFrom, periodTo: bill.periodTo, invoiceNo: bill.invoiceNo ?? "", invoiceDate: bill.invoiceDate ?? "", overrides: bill.overrides ?? {} }) : null),
    [bill, draft],
  );

  // A submitted bill shows what was frozen; a draft is worked out live (with the unsaved changes).
  // The bill imported from Excel is shown from its own figures: its AOP's previous / current
  // quantities and its MOP's "up to previous bill" column stand in for the bill before it.
  const view = useMemo<RaBillView | null>(() => {
    if (!data || !shown) return null;
    const frozen = data.bill.status === "submitted" ? (data.bill.snapshot?.view as RaBillView | undefined) : undefined;
    if (frozen) return frozen;
    const snapshot = data.bill.snapshot;
    if (snapshot?.imported) {
      const previousQty = snapshot.previousQty ?? snapshot.cumulative;
      const currentQty = snapshot.currentQty ?? Object.fromEntries(Object.keys(snapshot.cumulative).map((key) => [key, 0]));
      const before: BillSnapshot = {
        version: 1,
        cumulative: previousQty,
        mop: snapshot.mopPrevious ?? { workDone: 0, extraWork: 0, incomeTaxTds: 0, gstTds: 0, retention: 0, retentionRelease: 0 },
        fim: snapshot.fim.filter((entry) => entry.raNo !== data.bill.raNo),
        fimReturned: snapshot.fimReturned,
      };
      const asImported: BillData = {
        ...data,
        previous: { ...data.bill, snapshot: before },
        bill: { ...data.bill, overrides: { ...data.bill.overrides, currentQty, retentionRelease: snapshot.mop.retentionRelease - (snapshot.mopPrevious?.retentionRelease ?? 0) } },
      };
      return buildRaBill(asImported, { fimThisBill: snapshot.fim.find((entry) => entry.raNo === data.bill.raNo)?.qty ?? {}, sheetRows: snapshot.sheetRows });
    }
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
      totals: { totalExclGst: view.gst.taxable, gst: view.gst.cgst + view.gst.sgst, totalInclGst: view.gst.total, netPayable: view.mop.netPayable.current,
        incomeTaxTds: view.mop.incomeTaxTds.current,
        gstTds: view.mop.gstTds.current,
        retention: view.mop.retention.current - view.mop.retentionRelease.current,
      },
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
            {view ? (
              <>
                <RaDocumentButtons view={view} projectId={bill.projectId} templateUrl={BILL_TEMPLATE_URL} />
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
            {locked ? <LockedMark record={lock} /> : null}
            {bill.ledgerBillId ? <LockToggle full type="bill" id={bill.ledgerBillId} record={lock} /> : null}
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
            ) : null}
            {!editable && !locked ? (
              <Button type="button" variant="outline" onClick={() => setEditingDetails(true)}>
                <PencilSimpleIcon /> Edit
              </Button>
            ) : null}
            {!editable && !locked ? (
              <DeleteConfirmDialog
                itemName={bill.raNo}
                description={`${bill.raNo} will be deleted with its Payments entry. A bill with payments entered can't be deleted: delete the payments first.`}
                isConfirming={removeBill.isPending}
                onConfirm={() => removeBill.mutate(bill, { onSuccess: () => router.push(back) })}
                trigger={
                  <Button type="button" variant="outline">
                    <TrashIcon /> Delete
                  </Button>
                }
              />
            ) : null}
            {editable ? null : imported || locked ? null : (
              <Button type="button" variant="outline" disabled={actions.reopen.isPending} onClick={() => actions.reopen.mutate()}>
                <ArrowCounterClockwiseIcon /> Reopen
              </Button>
            )}
          </div>
        }
      />

      {/* A submitted / imported bill's details and totals are on the RA bills list: only a draft shows them here, to edit. */}
      {editable ? (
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
      ) : null}

      {editingDetails && bill ? <EditRaBillDialog bill={bill} onClose={() => setEditingDetails(false)} /> : null}
      {view ? <RaBillTables view={view} projectId={bill.projectId} templateUrl={BILL_TEMPLATE_URL} editable={editable} typed={shown.overrides.currentQty ?? {}} onType={editable ? typeQty : undefined} onDeleteSiv={(sivId) => deleteSiv.mutate(sivId)} /> : null}
    </div>
  );
}

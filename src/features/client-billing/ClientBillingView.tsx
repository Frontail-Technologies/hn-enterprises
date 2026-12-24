"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CoinsIcon, FileArrowUpIcon, PencilSimpleIcon, HourglassIcon, ListBulletsIcon, PlusIcon, ReceiptIcon, TrashIcon } from "@phosphor-icons/react";
import { ActionTooltip } from "@/components/shared/ActionTooltip";
import { DeleteConfirmDialog } from "@/components/shared/DeleteConfirmDialog";
import { LockedMark, LockToggle } from "@/components/shared/RecordLock";
import { CompactStatGrid } from "@/components/shared/CompactStatGrid";
import { DashboardStatCard } from "@/components/shared/DashboardStatCard";
import { PaymentDialog } from "@/features/commercial/components/billing/PaymentDialog";
import { cn } from "@/lib/utils";
import { DatePicker } from "@/components/shared/DatePicker";
import { FormField } from "@/components/shared/FormField";
import { PageShell } from "@/components/shared/PageShell";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { SectionCard } from "@/components/shared/SectionCard";
import { UnderlineTabs } from "@/components/shared/UnderlineTabs";
import { ListTable, useClientRows, useListState, type ListColumn } from "@/components/shared/list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProjectsQuery } from "@/features/projects/hooks/useProjects";
import { useUrlTab } from "@/hooks/useUrlTab";
import { EditRaBillDialog } from "./EditRaBillDialog";
import { MEASURES, longDate } from "./ra-bill";
import { SheetTable, rupees } from "./sheet-ui";
import { type RaBill, type SorItem } from "./types";
import {
  useCreateRaBill,
  useDeleteRaBill,
  useRaBills,
  useSaveSor,
  useSor,
} from "./useClientBilling";

const LAST_PROJECT = "hn:client-billing:project";
const VIEWS = ["bills", "sor"] as const;
/** Tabs not shown for now (RA bills, SIV, schedule of rates, contract, payments); their links still open them. */
const HIDDEN_VIEWS = new Set<string>([]);
type View = (typeof VIEWS)[number];
const VIEW_TABS: { id: View; label: string }[] = [
  { id: "bills", label: "RA Bills" },
  { id: "sor", label: "Schedule of Rates" },
];


/**
 * Billing → Client Billing: per project (contract), the RA bills raised to the client in their SAP BILL
 * format, and what they are made from: markers, SIVs (material issued), the schedule of rates and the
 * contract details. "Payments" is the ledger of submitted bills (amount received, TDS) as before.
 */
export function ClientBillingView({ topTabs }: { topTabs: ReactNode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: projects = [] } = useProjectsQuery();
  const [view, setView] = useUrlTab<View>(VIEWS, "bills", "cb");
  const fromUrl = searchParams.get("projectId") ?? "";
  // The last project chosen here (read once, on the client).
  const [stored] = useState(() => (typeof window === "undefined" ? "" : (window.localStorage.getItem(LAST_PROJECT) ?? "")));
  const projectId = (fromUrl && projects.some((project) => project.id === fromUrl) ? fromUrl : projects.find((project) => project.id === stored)?.id) ?? "";
  const choose = (id: string) => {
    window.localStorage.setItem(LAST_PROJECT, id);
    const params = new URLSearchParams(window.location.search);
    params.set("projectId", id);
    router.replace(`/billing?${params.toString()}`, { scroll: false });
  };

  const tabs = (
    <div className="space-y-1">
      {topTabs}
      <UnderlineTabs items={VIEW_TABS.filter((tab) => !HIDDEN_VIEWS.has(tab.id) || tab.id === view)} active={view} onChange={(id) => setView(id as View)} />
    </div>
  );

  return (
    <PageShell
      title="Billing"
      tabs={tabs}
      actions={
        <div className="w-72">
          <SearchableSelect options={projects.map((project) => ({ value: project.id, label: project.name }))} value={projectId} onValueChange={(id) => id && choose(id)} placeholder="Select project (contract)" searchPlaceholder="Search project..." />
        </div>
      }
    >
      {!projectId ? (
        <p className="rounded-card border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">Pick the project (contract) to bill.</p>
      ) : view === "bills" ? (
        <RaBillsPanel projectId={projectId} />
      ) : (
        <SorPanel projectId={projectId} />
      )}
    </PageShell>
  );
}

// ---------------------------------------------------------------- RA bills

/** "RO-01 OF RA-10" -> "RO-01 OF RA-11" (keeps the zero padding). */
export function nextRaNo(raNo: string, sequence: number) {
  if (!raNo) return `RA-${String(sequence).padStart(2, "0")}`;
  return raNo.replace(/(RA[-\s]*)(\d+)(?!.*\d)/i, (_match, prefix: string, digits: string) => `${prefix}${String(sequence).padStart(digits.length, "0")}`);
}
const dayAfter = (iso: string) => {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};

type BillRow = RaBill & { period: string; invoice: string; statusLabel: string };

/** Received in full / part / not yet, from its Payments row. */
const paymentLabel = (row: RaBill) =>
  !row.payment ? "Submitted" : row.payment.status === "completed" ? "Received" : row.payment.status === "overdue" ? "Overdue" : row.payment.received > 0 ? "Part received" : "Pending";

const BILL_COLUMNS: ListColumn<BillRow>[] = [
  {
    id: "raNo",
    header: "RA bill no.",
    width: 180,
    isTitle: true,
    value: (row) => row.raNo,
    sortable: true,
    cell: (row) => (
      <span className="inline-flex items-center gap-1.5">
        {row.payment?.locked ? <LockedMark record={{ isLocked: true, lockedByName: row.payment.lockedByName ?? "" }} /> : null}
        <Link href={`/billing/client/ra/${row.id}`} className="font-semibold text-primary hover:underline">
          {row.raNo}
        </Link>
      </span>
    ),
  },
  { id: "period", header: "Measurement period", width: 190, value: (row) => row.periodFrom, cell: (row) => row.period, sortable: true },
  { id: "invoice", header: "Invoice", width: 200, grow: true, value: (row) => row.invoice, sortable: true },
  {
    id: "status",
    header: "Status",
    width: 150,
    // A draft, else where its payment stands (from Excel bills marked so).
    value: (row) => (row.status === "draft" ? "Draft" : paymentLabel(row)),
    cell: (row) =>
      row.status === "draft" ? (
        <Badge variant="warning">Draft</Badge>
      ) : (
        <span className="inline-flex items-center gap-1.5">
          <Badge title={row.snapshot?.imported ? "Imported from the Excel bill" : undefined} variant={row.payment?.status === "completed" ? "success" : row.payment?.status === "overdue" ? "destructive" : row.payment ? "warning" : "secondary"}>{paymentLabel(row)}</Badge>
        </span>
      ),
    columnFilter: true,
  },
  { sortable: true, id: "total", header: "This bill incl. GST", align: "center", width: 150, value: (row) => Number(row.totalInclGst ?? 0), cell: (row) => (row.totalInclGst ? rupees(Number(row.totalInclGst)) : "—") },
  { sortable: true, id: "net", header: "Net payable", align: "center", width: 130, value: (row) => Number(row.netPayable ?? 0), cell: (row) => (row.netPayable ? rupees(Number(row.netPayable)) : "—") },
  { sortable: true, id: "received", header: "Received", align: "center", width: 130, value: (row) => row.payment?.received ?? 0, cell: (row) => (row.payment ? rupees(row.payment.received) : "—") },
  {
    id: "pending",
    header: "Pending",
    align: "center",
    width: 130,
    value: (row) => row.payment?.pending ?? 0,
    cell: (row) => (row.payment ? <span className={cn(row.payment.pending > 5 && "font-semibold text-warning-foreground")}>{rupees(Math.max(0, row.payment.pending))}</span> : "—"),
  },
];

function RaBillsPanel({ projectId }: { projectId: string }) {
  const { data: bills = [], isLoading, isError, refetch } = useRaBills(projectId);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<RaBill | null>(null);
  // The latest bill (for the next one's no. and period), whatever order the list is shown in.
  const last = bills.reduce<RaBill | undefined>((latest, bill) => (!latest || bill.sequence > latest.sequence ? bill : latest), undefined);
  const all = useMemo<BillRow[]>(
    () =>
      // Oldest first: RA-10, RA-11, RA-12... as the bills were raised.
      [...bills].sort((a, b) => a.sequence - b.sequence).map((bill) => ({
        ...bill,
        period: `${longDate(bill.periodFrom)} to ${longDate(bill.periodTo)}`,
        invoice: [bill.invoiceNo, longDate(bill.invoiceDate)].filter(Boolean).join(" · "),
        statusLabel: bill.snapshot?.imported ? "Imported from Excel" : bill.status === "submitted" ? "Submitted" : "Draft",
      })),
    [bills],
  );
  const remove = useDeleteRaBill(projectId);
  const later = (row: RaBill) =>
    bills
      .filter((bill) => bill.sequence > row.sequence)
      .map((bill) => bill.raNo)
      .join(", ");
  const state = useListState({ pageSize: 50, storageKey: "client-billing-ra-bills" });
  const { pageRows, total } = useClientRows(all, state, { columns: BILL_COLUMNS });
  const withPayments = bills.filter((bill) => bill.payment);
  const sumOf = (pick: (bill: RaBill) => number) => withPayments.reduce((total, bill) => total + pick(bill), 0);
  return (
    <>
      {withPayments.length ? (
        <CompactStatGrid columns={4} className="mb-4">
          <DashboardStatCard label="Billed (incl. GST)" value={rupees(sumOf((bill) => Number(bill.totalInclGst ?? 0)))} icon={ReceiptIcon} tone="info" dense />
          <DashboardStatCard label="Net receivable" value={rupees(sumOf((bill) => bill.payment?.netReceivable ?? 0))} icon={ReceiptIcon} tone="primary" dense />
          <DashboardStatCard label="Received" value={rupees(sumOf((bill) => bill.payment?.received ?? 0))} icon={CoinsIcon} tone="success" dense />
          <DashboardStatCard label="Pending" value={rupees(Math.max(0, sumOf((bill) => bill.payment?.pending ?? 0)))} icon={HourglassIcon} tone="warning" dense />
        </CompactStatGrid>
      ) : null}
      <ListTable
        wrapHeaders
        renderRowActions={(row) => (
            <span className="inline-flex items-center gap-1">
              {row.payment?.locked ? null : (
                <ActionTooltip label="Edit">
                  <Button variant="ghost" size="icon-xs" aria-label="Edit RA bill" onClick={() => setEditing(row)}>
                    <PencilSimpleIcon size={15} />
                  </Button>
                </ActionTooltip>
              )}
              {row.payment?.locked || !row.ledgerBillId ? null : <PaymentDialog billId={row.ledgerBillId} iconOnly icon={<CoinsIcon size={15} />} />}
              {row.ledgerBillId ? <LockToggle type="bill" id={row.ledgerBillId} record={{ isLocked: Boolean(row.payment?.locked), lockedByName: row.payment?.lockedByName ?? "" }} /> : null}
              {row.payment?.locked ? null : (
                <DeleteConfirmDialog
                  itemName={row.raNo}
                  description={
                    later(row)
                      ? `${row.raNo} will be deleted with its Payments entry. ${later(row)} come after it: their "previous" figures stay as they were worked out.`
                      : `${row.raNo} will be deleted with its Payments entry. A bill with payments entered can't be deleted: delete the payments first.`
                  }
                  isConfirming={remove.isPending}
                  onConfirm={() => remove.mutate(row)}
                  trigger={
                    <Button variant="ghost" size="icon-xs" aria-label="Delete RA bill" className="text-destructive hover:text-destructive">
                      <TrashIcon size={15} />
                    </Button>
                  }
                />
              )}
              {row.ledgerBillId ? (
              <ActionTooltip label="Payments received">
                <Button variant="ghost" size="icon-xs" nativeButton={false} render={<Link href={`/billing/client/${row.ledgerBillId}`} />} aria-label="Payments received">
                  <ListBulletsIcon size={15} />
                </Button>
              </ActionTooltip>
              ) : null}
            </span>
        )}
        rowActionsWidth={176}
        itemLabel="RA bill"
        rows={pageRows}
        total={total}
        columns={BILL_COLUMNS}
        state={state}
        searchPlaceholder="Search RA bill no..."
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        empty={{ title: "No RA bills yet", description: "Import the last Excel bill (to carry its totals), then make the next one.", illustration: "records" }}
        maxHeightClassName="max-h-[calc(100vh-380px)]"
        actions={
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="compact" nativeButton={false} render={<Link href={`/billing/client/import?projectId=${projectId}`} />}>
              <FileArrowUpIcon size={14} /> Import last Excel bill
            </Button>
            <Button type="button" size="compact" onClick={() => setCreating(true)}>
              <PlusIcon size={14} /> New RA bill
            </Button>
          </div>
        }
      />
      {editing ? <EditRaBillDialog bill={editing} onClose={() => setEditing(null)} /> : null}
      {creating ? <NewBillDialog projectId={projectId} last={last} onClose={() => setCreating(false)} /> : null}
    </>
  );
}

function NewBillDialog({ projectId, last, onClose }: { projectId: string; last?: { raNo: string; sequence: number; periodTo: string; invoiceNo: string | null }; onClose: () => void }) {
  const router = useRouter();
  const create = useCreateRaBill(projectId);
  const sequence = (last?.sequence ?? 0) + 1;
  const [raNo, setRaNo] = useState(nextRaNo(last?.raNo ?? "", sequence));
  const [periodFrom, setFrom] = useState(last?.periodTo ? dayAfter(last.periodTo) : "");
  const [periodTo, setTo] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const ready = raNo.trim() && periodFrom && periodTo && periodTo >= periodFrom;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New RA bill</DialogTitle>
          <DialogDescription>The work done in the measurement period is filled in from the app; any quantity can be changed on the bill.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="RA bill no." required className="sm:col-span-2">
            <Input className="h-9" value={raNo} onChange={(event) => setRaNo(event.target.value)} />
          </FormField>
          <FormField label="Period from" required>
            <DatePicker value={periodFrom} onChange={setFrom} />
          </FormField>
          <FormField label="Period to" required>
            <DatePicker value={periodTo} onChange={setTo} />
          </FormField>
          <FormField label="Invoice no.">
            <Input className="h-9" value={invoiceNo} placeholder={last?.invoiceNo ?? ""} onChange={(event) => setInvoiceNo(event.target.value)} />
          </FormField>
          <FormField label="Invoice date">
            <DatePicker value={invoiceDate} onChange={setInvoiceDate} />
          </FormField>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!ready || create.isPending}
            onClick={() =>
              create.mutate(
                { sequence, raNo: raNo.trim(), periodFrom, periodTo, invoiceNo: invoiceNo.trim() || undefined, invoiceDate: invoiceDate || undefined },
                { onSuccess: (bill) => router.push(`/billing/client/ra/${bill.id}`) },
              )
            }
          >
            {create.isPending ? "Creating..." : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Reads the last Excel bill: its schedule of rates, and the bill as the opening one (its cumulative figures). */
// ---------------------------------------------------------------- Schedule of rates

const MANUAL = "manual";
const toNumberOrNull = (value: string | number | null | undefined) => (value === null || value === undefined || value === "" ? null : Number(value));

function SorPanel({ projectId }: { projectId: string }) {
  const { data: saved = [], isLoading } = useSor(projectId);
  const save = useSaveSor(projectId);
  const [items, setItems] = useState<SorItem[] | null>(null);
  const shown: SorItem[] = items ?? saved;
  const setBreakup = (itemIndex: number, breakupId: string, patch: Partial<SorItem["breakups"][number]>) =>
    setItems(shown.map((item, index) => (index === itemIndex ? { ...item, breakups: item.breakups.map((breakup) => (breakup.id === breakupId ? { ...breakup, ...patch } : breakup)) } : item)));
  const setRate = (itemIndex: number, rate: string) => setItems(shown.map((item, index) => (index === itemIndex ? { ...item, rate: rate === "" ? null : Number(rate) } : item)));
  const priced = shown.filter((item) => item.breakups.length);
  const submit = () =>
    save.mutate(
      shown.map((item) => ({
        code: item.code,
        title: item.title,
        description: item.description ?? undefined,
        unit: item.unit ?? undefined,
        sorQty: toNumberOrNull(item.sorQty),
        roQty: toNumberOrNull(item.roQty),
        rate: toNumberOrNull(item.rate),
        breakups: item.breakups,
      })),
      { onSuccess: () => setItems(null) },
    );
  return (
    <SectionCard
      title="Schedule of rates"
      action={
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" nativeButton={false} render={<Link href={`/billing/client/import?projectId=${projectId}`} />}>
            <FileArrowUpIcon /> Import from Excel bill
          </Button>
          {items ? (
            <>
              <Button type="button" variant="ghost" size="sm" onClick={() => setItems(null)}>
                Discard
              </Button>
              <Button type="button" size="sm" disabled={save.isPending} onClick={submit}>
                Save
              </Button>
            </>
          ) : null}
        </div>
      }
    >
      <p className="mb-3 text-xs text-muted-foreground">Each payment stage takes its quantity from the app&apos;s work in the bill&apos;s period (e.g. 32 mm laid), or is typed on the bill. {priced.length} priced items.</p>
      <SheetTable
        empty={isLoading ? "Loading..." : "No schedule of rates yet: import it from the last Excel bill."}
        columns={[
          { key: "code", label: "Item", width: "64px" },
          { key: "title", label: "Activity" },
          { key: "unit", label: "Unit", width: "64px" },
          { key: "rate", label: "Unit rate", align: "right", width: "130px" },
          { key: "stages", label: "Payment stages → quantity from" },
        ]}
        rows={shown.flatMap((item, index) =>
          item.breakups.length
            ? [
                {
                  code: item.code,
                  title: (
                    <span className="line-clamp-2" title={item.title}>
                      {item.title}
                    </span>
                  ),
                  unit: item.unit ?? "",
                  rate: <Input className="h-8 text-right" type="number" step="any" value={item.rate ?? ""} onChange={(event) => setRate(index, event.target.value)} />,
                  stages: (
                    <div className="space-y-1">
                      {item.breakups.map((breakup) => (
                        <div key={breakup.id} className="grid grid-cols-[44px_minmax(0,1fr)_230px] items-center gap-2">
                          <span className="text-right text-xs font-semibold tabular-nums">{Math.round(breakup.percent * 100)}%</span>
                          <span className="truncate text-xs text-muted-foreground" title={breakup.label}>
                            {breakup.label}
                          </span>
                          <Select value={breakup.measure || MANUAL} onValueChange={(value) => setBreakup(index, breakup.id, { measure: value === MANUAL ? undefined : String(value) })}>
                            <SelectTrigger className="h-8 w-full text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={MANUAL}>Typed on the bill</SelectItem>
                              {MEASURES.map((measure) => (
                                <SelectItem key={measure.key} value={measure.key}>
                                  {measure.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      ))}
                    </div>
                  ),
                },
              ]
            : [],
        )}
      />
    </SectionCard>
  );
}


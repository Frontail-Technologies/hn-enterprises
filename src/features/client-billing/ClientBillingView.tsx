"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CoinsIcon, FileArrowUpIcon, HourglassIcon, ListBulletsIcon, PackageIcon, PlusIcon, ReceiptIcon, TrashIcon } from "@phosphor-icons/react";
import { ActionTooltip } from "@/components/shared/ActionTooltip";
import { CompactStatGrid } from "@/components/shared/CompactStatGrid";
import { DashboardStatCard } from "@/components/shared/DashboardStatCard";
import { PaymentDialog } from "@/features/commercial/components/billing/PaymentDialog";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { DatePicker } from "@/components/shared/DatePicker";
import { DeleteConfirmDialog } from "@/components/shared/DeleteConfirmDialog";
import { FileDropzone } from "@/components/shared/FileDropzone";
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
import { FinalSummaryPanel } from "./FinalSummaryPanel";
import { GcLayingPanel } from "./GcLayingPanel";
import { GiLayingPanel } from "./GiLayingPanel";
import { MdpeLayingPanel } from "./MdpeLayingPanel";
import { MarkersPanel } from "./MarkersPanel";
import { importBillWorkbook, type ImportedWorkbook } from "./import-workbook";
import { MEASURES, longDate } from "./ra-bill";
import { SheetTable, qty, rupees } from "./sheet-ui";
import { SIV_MATERIALS, type ProjectSiv, type RaBill, type SorItem } from "./types";
import {
  useCreateRaBill,
  useDeleteSiv,
  useRaBills,
  useImportBill,
  useSaveSor,
  useSivs,
  useSor,
} from "./useClientBilling";

const LAST_PROJECT = "hn:client-billing:project";
const VIEWS = ["gi", "gc", "mdpe", "markers", "final", "bills", "siv", "sor"] as const;
/** Tabs not shown for now (RA bills, SIV, schedule of rates, contract, payments); their links still open them. */
const HIDDEN_VIEWS = new Set<string>([]);
type View = (typeof VIEWS)[number];
const VIEW_TABS: { id: View; label: string }[] = [
  { id: "gi", label: "GI & Laying" },
  { id: "gc", label: "GC" },
  { id: "mdpe", label: "MDPE Laying" },
  { id: "markers", label: "Markers" },
  { id: "final", label: "Final Summary" },
  { id: "bills", label: "RA Bills" },
  { id: "siv", label: "SIV" },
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
  const [view, setView] = useUrlTab<View>(VIEWS, "gi", "cb");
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
      ) : view === "gi" ? (
        <GiLayingPanel projectId={projectId} />
      ) : view === "gc" ? (
        <GcLayingPanel projectId={projectId} />
      ) : view === "mdpe" ? (
        <MdpeLayingPanel projectId={projectId} />
      ) : view === "final" ? (
        <FinalSummaryPanel projectId={projectId} />
      ) : view === "bills" ? (
        <RaBillsPanel projectId={projectId} />
      ) : view === "markers" ? (
        <MarkersPanel projectId={projectId} />
      ) : view === "siv" ? (
        <SivPanel projectId={projectId} />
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
    cell: (row) => (
      <Link href={`/billing/client/ra/${row.id}`} className="font-semibold text-primary hover:underline">
        {row.raNo}
      </Link>
    ),
  },
  { id: "period", header: "Measurement period", width: 190, value: (row) => row.period },
  { id: "invoice", header: "Invoice", width: 200, grow: true, value: (row) => row.invoice },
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
  { id: "total", header: "This bill incl. GST", align: "center", width: 150, value: (row) => Number(row.totalInclGst ?? 0), cell: (row) => (row.totalInclGst ? rupees(Number(row.totalInclGst)) : "—") },
  { id: "net", header: "Net payable", align: "center", width: 130, value: (row) => Number(row.netPayable ?? 0), cell: (row) => (row.netPayable ? rupees(Number(row.netPayable)) : "—") },
  { id: "received", header: "Received", align: "center", width: 130, value: (row) => row.payment?.received ?? 0, cell: (row) => (row.payment ? rupees(row.payment.received) : "—") },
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
  const [importing, setImporting] = useState(false);
  const last = bills[0];
  const all = useMemo<BillRow[]>(
    () =>
      bills.map((bill) => ({
        ...bill,
        period: `${longDate(bill.periodFrom)} to ${longDate(bill.periodTo)}`,
        invoice: [bill.invoiceNo, longDate(bill.invoiceDate)].filter(Boolean).join(" · "),
        statusLabel: bill.snapshot?.imported ? "Imported from Excel" : bill.status === "submitted" ? "Submitted" : "Draft",
      })),
    [bills],
  );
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
        renderRowActions={(row) =>
          row.ledgerBillId ? (
            <span className="inline-flex items-center gap-1">
              {row.payment?.locked ? null : <PaymentDialog billId={row.ledgerBillId} iconOnly icon={<CoinsIcon size={15} />} />}
              <ActionTooltip label="Payments received">
                <Button variant="ghost" size="icon-xs" nativeButton={false} render={<Link href={`/billing/client/${row.ledgerBillId}`} />} aria-label="Payments received">
                  <ListBulletsIcon size={15} />
                </Button>
              </ActionTooltip>
            </span>
          ) : null
        }
        rowActionsWidth={84}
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
            <Button type="button" variant="outline" size="compact" onClick={() => setImporting(true)}>
              <FileArrowUpIcon size={14} /> Import last Excel bill
            </Button>
            <Button type="button" size="compact" onClick={() => setCreating(true)}>
              <PlusIcon size={14} /> New RA bill
            </Button>
          </div>
        }
      />
      {creating ? <NewBillDialog projectId={projectId} last={last} onClose={() => setCreating(false)} /> : null}
      {importing ? <ImportDialog projectId={projectId} onClose={() => setImporting(false)} /> : null}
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
function ImportDialog({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const [parsed, setParsed] = useState<ImportedWorkbook | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const saveSor = useSaveSor(projectId);
  const importBill = useImportBill(projectId);
  const { data: bills = [] } = useRaBills(projectId);
  // The app's own bill with the same number can't be replaced; later app bills get a new "previous".
  const clash = parsed?.opening ? bills.find((bill) => bill.sequence === parsed.opening!.sequence && !bill.snapshot?.imported) : undefined;
  const later = parsed?.opening ? bills.filter((bill) => bill.sequence > parsed.opening!.sequence) : [];
  const read = async (file: File) => {
    setReading(true);
    setError("");
    try {
      setParsed(await importBillWorkbook(await file.arrayBuffer()));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn't read the workbook");
    } finally {
      setReading(false);
    }
  };
  const save = async () => {
    if (!parsed || clash) return;
    // The opening bill's quantities are keyed by the imported stages' ids, which the save keeps.
    // Both go in one request, so a refused bill leaves the schedule of rates as it was.
    try {
      if (parsed.opening) await importBill.mutateAsync({ items: parsed.items, sivs: parsed.sivs, opening: parsed.opening });
      else await saveSor.mutateAsync(parsed.items);
    } catch {
      return; // the hooks show the error
    }
    toast.success(parsed.opening ? `Imported the schedule of rates and opening bill ${parsed.opening.raNo}` : "Schedule of rates imported");
    onClose();
  };
  const stages = parsed?.items.reduce((count, item) => count + item.breakups.length, 0) ?? 0;
  const measured = parsed?.items.reduce((count, item) => count + item.breakups.filter((breakup) => breakup.measure).length, 0) ?? 0;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Import the last Excel bill</DialogTitle>
          <DialogDescription>The client&apos;s SAP BILL workbook: its AOP gives the schedule of rates, and the bill itself becomes the opening bill so the next bill&apos;s &quot;previous&quot; figures carry on from it.</DialogDescription>
        </DialogHeader>
        {!parsed ? (
          <FileDropzone accept=".xlsx" busy={reading} onFiles={(files) => files[0] && void read(files[0])} label="Choose the workbook" hint="SAP BILL .xlsx (AOP, MOP, FIM, GST INVOICE sheets)" />
        ) : (
          <div className="space-y-2 text-sm">
            <p>
              <b>{parsed.items.filter((item) => item.breakups.length).length}</b> priced items with <b>{stages}</b> payment stages ({measured}{" "}filled from the app&apos;s work, the rest typed on the bill).
            </p>
            {parsed.opening ? (
              <p>
                Opening bill <b>{parsed.opening.raNo}</b> ({longDate(parsed.opening.periodFrom)} to {longDate(parsed.opening.periodTo)}): this bill {rupees(parsed.opening.totals.totalInclGst)} incl. GST, cumulative work done {rupees(parsed.opening.snapshot.mop.workDone)}. The next bill will be no. {parsed.opening.sequence + 1}.
              </p>
            ) : (
              <p className="text-warning-foreground">No RA bill number found (GST INVOICE sheet): only the schedule of rates is imported.</p>
            )}
            {parsed.sivs.length ? (
              <p>
                <b>{parsed.sivs.length}</b>{" "}SIV rows (material issued) go to the project&apos;s SIVs; ones already there are left alone.
              </p>
            ) : null}
            {parsed.warnings.map((warning) => (
              <p key={warning} className="text-warning-foreground">
                {warning}
              </p>
            ))}
            {clash ? (
              <p className="text-destructive">
                {clash.raNo} already exists in the app ({clash.status}). Delete it first, or import a later bill: an Excel bill can only replace an earlier Excel import of the same number.
              </p>
            ) : null}
            {later.length ? <p className="text-warning-foreground">The app already has {later.map((bill) => bill.raNo).join(", ")} after this one: their &quot;previous&quot; figures will now come from this import.</p> : null}
            <p className="text-xs text-muted-foreground">This replaces the project&apos;s schedule of rates (and any &quot;quantity from&quot; choices made on it).</p>
          </div>
        )}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" disabled={!parsed || Boolean(clash) || saveSor.isPending || importBill.isPending} onClick={() => void save()}>
            {saveSor.isPending || importBill.isPending ? "Importing..." : "Import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Markers

// ---------------------------------------------------------------- SIV

type SivRow = ProjectSiv & { label: string };

/**
 * Material the client issued: Inventory's PBG receipts of this project (by themselves) and the SIV rows
 * imported from the last Excel bill. Nothing is typed here: a new SIV is a PBG receipt in Inventory.
 */
function SivPanel({ projectId }: { projectId: string }) {
  const { data: sivs = [], isLoading, isError, refetch } = useSivs(projectId);
  const remove = useDeleteSiv(projectId);
  const [deleting, setDeleting] = useState<ProjectSiv | null>(null);
  const used = SIV_MATERIALS.filter(({ key }) => sivs.some((siv) => siv.quantities?.[key]));
  const shown = used.length ? used : SIV_MATERIALS.slice(0, 5);
  const columns = useMemo<ListColumn<SivRow>[]>(
    () => [
      { id: "date", header: "Date", width: 110, value: (row) => row.date || null, cell: (row) => longDate(row.date) || "—", sortable: true },
      { id: "sivNo", header: "SIV no.", width: 220, isTitle: true, value: (row) => row.sivNo, sortable: true },
      {
        id: "source",
        header: "From",
        width: 120,
        value: (row) => row.label,
        cell: (row) => <Badge variant={row.source === "inventory" ? "secondary" : "outline"}>{row.label}</Badge>,
        columnFilter: true,
      },
      ...shown.map(({ key, label }) => ({ id: key, header: label.replace(/^MDPE pipe /i, "MDPE ").replace(/^GI pipe /i, "GI "), align: "center" as const, width: 120, value: (row: SivRow) => row.quantities?.[key] ?? 0, cell: (row: SivRow) => qty(row.quantities?.[key] ?? 0, true), sortable: true })),
    ],
    [shown],
  );
  const all = useMemo<SivRow[]>(() => sivs.map((siv) => ({ ...siv, label: siv.source === "inventory" ? "Inventory" : "Excel bill" })), [sivs]);
  const state = useListState({ pageSize: 100, storageKey: "client-billing-siv" });
  const { rows, pageRows, total } = useClientRows(all, state, { columns });
  const footer = useMemo(() => ({ __serial__: "TOTAL", ...Object.fromEntries(shown.map(({ key }) => [key, qty(rows.reduce((sum, row) => sum + (row.quantities?.[key] ?? 0), 0))])) }), [rows, shown]);
  const unmapped = sivs.flatMap((siv) => (siv.unmapped ?? []).map((item) => `${siv.sivNo}: ${item}`));
  return (
    <>
      <ListTable
        itemLabel="SIV"
        rows={pageRows}
        total={total}
        columns={columns}
        state={state}
        searchPlaceholder="Search SIV no..."
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        empty={{ title: "No SIVs yet", description: "Record material received from PBG in Inventory → PBG Receipt with this project picked; it shows here by itself.", illustration: "records" }}
        maxHeightClassName="max-h-[calc(100vh-380px)]"
        footer={footer}
        rowActions={(row) => [{ id: "delete", label: "Delete", icon: TrashIcon, danger: true, hidden: row.source === "inventory", onSelect: () => setDeleting(row) }]}
        actions={
          <Button variant="outline" size="compact" nativeButton={false} render={<Link href={`/inventory?tab=pbgissue&projectId=${projectId}`} />}>
            <PackageIcon size={14} /> PBG receipts in Inventory
          </Button>
        }
      />
      {unmapped.length ? <p className="mt-3 text-sm text-warning-foreground">Received in Inventory but not an SIV column (left out): {unmapped.join(", ")}</p> : null}
      <DeleteConfirmDialog
        isOpen={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        itemName={deleting ? `SIV ${deleting.sivNo}` : "SIV"}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </>
  );
}

// ---------------------------------------------------------------- Schedule of rates

const MANUAL = "manual";
const toNumberOrNull = (value: string | number | null | undefined) => (value === null || value === undefined || value === "" ? null : Number(value));

function SorPanel({ projectId }: { projectId: string }) {
  const { data: saved = [], isLoading } = useSor(projectId);
  const save = useSaveSor(projectId);
  const [items, setItems] = useState<SorItem[] | null>(null);
  const [importing, setImporting] = useState(false);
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
          <Button type="button" variant="outline" size="sm" onClick={() => setImporting(true)}>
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
      {importing ? <ImportDialog projectId={projectId} onClose={() => setImporting(false)} /> : null}
    </SectionCard>
  );
}


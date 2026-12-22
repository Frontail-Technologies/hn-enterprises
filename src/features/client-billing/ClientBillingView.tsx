"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BuildingsIcon, DownloadSimpleIcon, FileArrowUpIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { DatePicker } from "@/components/shared/DatePicker";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { FormField } from "@/components/shared/FormField";
import { PageShell } from "@/components/shared/PageShell";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { SectionCard } from "@/components/shared/SectionCard";
import { UnderlineTabs } from "@/components/shared/UnderlineTabs";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProjectQuery, useProjectsQuery } from "@/features/projects/hooks/useProjects";
import { ListTable, useClientRows, useListState, type ListColumn, type ListFilter } from "@/components/shared/list";
import { useUrlTab } from "@/hooks/useUrlTab";
import { apiRequest } from "@/lib/api-client";
import { GcLayingPanel } from "./GcLayingPanel";
import { GiLayingPanel } from "./GiLayingPanel";
import { MdpeLayingPanel } from "./MdpeLayingPanel";
import { downloadMarkerSheet } from "./markers-excel";
import { SheetExportDialog } from "./SheetExportDialog";
import { importBillWorkbook, type ImportedWorkbook } from "./import-workbook";
import { MEASURES, longDate } from "./ra-bill";
import { SheetTable, qty, rupees } from "./sheet-ui";
import { MARKER_KEYS, MARKER_LABELS, SIV_MATERIALS, type CompanyDetails, type MarkerKey, type ProjectContract, type ProjectMarker, type ProjectSiv, type SivMaterial, type SorItem } from "./types";
import {
  useCompany,
  useCreateRaBill,
  useDeleteMarker,
  useDeleteSiv,
  useMarkers,
  useRaBills,
  useSaveCompany,
  useSaveContract,
  useSaveMarker,
  useSaveOpening,
  useSaveSiv,
  useSaveSor,
  useSivs,
  useSor,
} from "./useClientBilling";

const LAST_PROJECT = "hn:client-billing:project";
const VIEWS = ["gi", "gc", "mdpe", "markers", "bills", "siv", "sor", "contract", "ledger"] as const;
type View = (typeof VIEWS)[number];
const VIEW_TABS: { id: View; label: string }[] = [
  { id: "gi", label: "GI & Laying" },
  { id: "gc", label: "GC" },
  { id: "mdpe", label: "MDPE Laying" },
  { id: "markers", label: "Markers" },
  { id: "bills", label: "RA Bills" },
  { id: "siv", label: "SIV" },
  { id: "sor", label: "Schedule of Rates" },
  { id: "contract", label: "Contract" },
  { id: "ledger", label: "Payments" },
];

const numberOrUndefined = (value: string) => (value.trim() === "" ? undefined : Number(value));

/**
 * Billing → Client Billing: per project (contract), the RA bills raised to the client in their SAP BILL
 * format, and what they are made from: markers, SIVs (material issued), the schedule of rates and the
 * contract details. "Payments" is the ledger of submitted bills (amount received, TDS) as before.
 */
export function ClientBillingView({ topTabs, renderLedger }: { topTabs: ReactNode; renderLedger: (tabs: ReactNode) => ReactNode }) {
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
      <UnderlineTabs items={VIEW_TABS} active={view} onChange={(id) => setView(id as View)} />
    </div>
  );
  if (view === "ledger") return renderLedger(tabs);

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
      ) : view === "bills" ? (
        <RaBillsPanel projectId={projectId} />
      ) : view === "markers" ? (
        <MarkersPanel projectId={projectId} />
      ) : view === "siv" ? (
        <SivPanel projectId={projectId} />
      ) : view === "sor" ? (
        <SorPanel projectId={projectId} />
      ) : (
        <ContractPanel projectId={projectId} />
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

function RaBillsPanel({ projectId }: { projectId: string }) {
  const { data: bills = [], isLoading } = useRaBills(projectId);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const last = bills[0];
  return (
    <SectionCard
      title="RA bills"
      action={
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setImporting(true)}>
            <FileArrowUpIcon /> Import last Excel bill
          </Button>
          <Button type="button" size="sm" onClick={() => setCreating(true)}>
            <PlusIcon /> New RA bill
          </Button>
        </div>
      }
    >
      <SheetTable
        empty={isLoading ? "Loading..." : "No RA bills yet. Import the last Excel bill (to carry its totals), then make the next one."}
        columns={[
          { key: "raNo", label: "RA bill no." },
          { key: "period", label: "Measurement period" },
          { key: "invoice", label: "Invoice" },
          { key: "status", label: "Status" },
          { key: "total", label: "This bill incl. GST", align: "right" },
          { key: "net", label: "Net payable", align: "right" },
        ]}
        rows={bills.map((bill) => ({
          raNo: (
            <Link href={`/billing/client/ra/${bill.id}`} className="font-semibold text-primary hover:underline">
              {bill.raNo}
            </Link>
          ),
          period: `${longDate(bill.periodFrom)} to ${longDate(bill.periodTo)}`,
          invoice: [bill.invoiceNo, longDate(bill.invoiceDate)].filter(Boolean).join(" · "),
          status: bill.snapshot?.imported ? (
            <span className="text-xs text-muted-foreground">Imported from Excel</span>
          ) : (
            <span className={bill.status === "submitted" ? "text-xs font-semibold text-success" : "text-xs font-semibold text-warning-foreground"}>{bill.status === "submitted" ? "Submitted" : "Draft"}</span>
          ),
          total: bill.totalInclGst ? rupees(Number(bill.totalInclGst)) : "",
          net: bill.netPayable ? rupees(Number(bill.netPayable)) : "",
        }))}
      />
      {creating ? <NewBillDialog projectId={projectId} last={last} onClose={() => setCreating(false)} /> : null}
      {importing ? <ImportDialog projectId={projectId} onClose={() => setImporting(false)} /> : null}
    </SectionCard>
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
  const saveOpening = useSaveOpening(projectId);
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
    if (!parsed) return;
    // The opening bill's quantities are keyed by the imported stages' ids, which the save keeps.
    try {
      await saveSor.mutateAsync(parsed.items);
      if (parsed.opening) await saveOpening.mutateAsync(parsed.opening);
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
              <b>{parsed.items.filter((item) => item.breakups.length).length}</b> priced items with <b>{stages}</b> payment stages ({measured} filled from the app&apos;s work, the rest typed on the bill).
            </p>
            {parsed.opening ? (
              <p>
                Opening bill <b>{parsed.opening.raNo}</b> ({longDate(parsed.opening.periodFrom)} to {longDate(parsed.opening.periodTo)}): this bill {rupees(parsed.opening.totals.totalInclGst)} incl. GST, cumulative work done {rupees(parsed.opening.snapshot.mop.workDone)}. The next bill will be no. {parsed.opening.sequence + 1}.
              </p>
            ) : (
              <p className="text-warning-foreground">No RA bill number found (GST INVOICE sheet): only the schedule of rates is imported.</p>
            )}
            {parsed.warnings.map((warning) => (
              <p key={warning} className="text-warning-foreground">
                {warning}
              </p>
            ))}
            <p className="text-xs text-muted-foreground">This replaces the project&apos;s schedule of rates.</p>
          </div>
        )}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" disabled={!parsed || saveSor.isPending || saveOpening.isPending} onClick={() => void save()}>
            {saveSor.isPending || saveOpening.isPending ? "Importing..." : "Import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- Markers

function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <span className="inline-flex gap-1">
      <Button type="button" size="icon-xs" variant="ghost" aria-label="Edit" onClick={onEdit}>
        <PencilSimpleIcon />
      </Button>
      <Button type="button" size="icon-xs" variant="ghost" aria-label="Delete" onClick={onDelete}>
        <TrashIcon className="text-destructive" />
      </Button>
    </span>
  );
}

const MARKER_COLUMNS: ListColumn<ProjectMarker>[] = [
  { id: "date", header: "Date", width: 110, value: (row) => row.date, cell: (row) => longDate(row.date) || "—", sortable: true },
  { id: "location", header: "Location", width: 260, grow: true, isTitle: true, value: (row) => row.location, sortable: true },
  ...MARKER_KEYS.filter((key) => key.startsWith("chamber") || key.startsWith("valve")).map((key) => ({
    id: key,
    // The client's headings: 1000X1000, 600X600, 32VALVE...
    header: key.startsWith("chamber") ? `${key.slice(7)}×${key.slice(7)}` : `${key.slice(5)} valve`,
    align: "end" as const,
    width: 120,
    value: (row: ProjectMarker) => row.counts?.[key] ?? 0,
    cell: (row: ProjectMarker) => two.format(row.counts?.[key] ?? 0),
    sortable: true,
  })),
  { id: "latLng", header: "Latitude & longitude", width: 190, value: (row) => (row.latitude && row.longitude ? `${row.latitude}, ${row.longitude}` : null) },
  { id: "poleMarker", header: "Pole marker", align: "end", width: 110, value: (row) => row.counts?.poleMarker ?? 0, cell: (row) => two.format(row.counts?.poleMarker ?? 0), sortable: true },
  { id: "routeMarker", header: "Route marker", align: "end", width: 120, value: (row) => row.counts?.routeMarker ?? 0, cell: (row) => two.format(row.counts?.routeMarker ?? 0), sortable: true },
  { id: "pcc", header: "PCC", align: "end", width: 100, value: (row) => Number(row.pcc ?? 0), cell: (row) => two.format(Number(row.pcc ?? 0)), sortable: true },
];
const MARKER_FILTERS: ListFilter[] = [{ type: "dateRange", id: "date", toId: "dateTo", label: "Date" }];
const two = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Client Billing → Markers: the client's POLE & ROUTE MARKER / VALVE CHAMBER summary, entered here. */
function MarkersPanel({ projectId }: { projectId: string }) {
  const { data: markers = [], isLoading, isError, refetch } = useMarkers(projectId);
  const remove = useDeleteMarker(projectId);
  const [editing, setEditing] = useState<ProjectMarker | "new" | null>(null);
  const [exporting, setExporting] = useState(false);
  const { data: project } = useProjectQuery(projectId);
  const state = useListState({ pageSize: 100, storageKey: "client-billing-markers" });
  const sorted = useMemo(() => [...markers].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "")), [markers]);
  const { rows, pageRows, total } = useClientRows(sorted, state, { columns: MARKER_COLUMNS, filters: MARKER_FILTERS });
  const footer = useMemo(
    () => ({
      __serial__: "TOTAL",
      ...Object.fromEntries(
        MARKER_COLUMNS.filter((column) => column.align === "end").map((column) => [column.id, two.format(rows.reduce((sum, row) => sum + Number(column.value?.(row) ?? 0), 0))]),
      ),
    }),
    [rows],
  );
  return (
    <>
      <ListTable
        itemLabel="entry"
        rows={pageRows}
        total={total}
        columns={MARKER_COLUMNS}
        state={state}
        filters={MARKER_FILTERS}
        searchPlaceholder="Search location..."
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        empty={{ title: "No markers, chambers or valves entered yet", illustration: "records" }}
        maxHeightClassName="max-h-[calc(100vh-380px)]"
        footer={footer}
        onRowClick={(row) => setEditing(row)}
        rowActions={(row) => [
          { id: "edit", label: "Edit", icon: PencilSimpleIcon, onSelect: () => setEditing(row) },
          { id: "delete", label: "Delete", icon: TrashIcon, danger: true, onSelect: () => remove.mutate(row.id) },
        ]}
        actions={
          <>
            <Button variant="outline" size="compact" disabled={!rows.length} onClick={() => setExporting(true)}>
              <DownloadSimpleIcon size={14} /> Export
            </Button>
            <Button size="compact" onClick={() => setEditing("new")}>
              <PlusIcon size={14} /> Add
            </Button>
          </>
        }
      />
      {editing ? <MarkerDialog projectId={projectId} marker={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
      {exporting ? (
        <SheetExportDialog
          projectId={projectId}
          title="Export marker summary"
          description="SUMMARY OF POLE MARKER & ROUTE MARKER VALVE CHAMBER"
          onClose={() => setExporting(false)}
          onExport={(raNo, sheetNo) => downloadMarkerSheet({ markers: rows, project, raNo, sheetNo, fileName: `${(project?.name ?? "project").replace(/[^\w.-]+/g, "_")}-MARKER-SUMMARY.xlsx` })}
        />
      ) : null}
    </>
  );
}

function MarkerDialog({ projectId, marker, onClose }: { projectId: string; marker: ProjectMarker | null; onClose: () => void }) {
  const save = useSaveMarker(projectId);
  const [date, setDate] = useState(marker?.date ?? "");
  const [location, setLocation] = useState(marker?.location ?? "");
  const [lat, setLat] = useState(marker?.latitude ?? "");
  const [lng, setLng] = useState(marker?.longitude ?? "");
  const [pcc, setPcc] = useState(marker?.pcc ?? "");
  const [remarks, setRemarks] = useState(marker?.remarks ?? "");
  const [counts, setCounts] = useState<Partial<Record<MarkerKey, string>>>(Object.fromEntries(MARKER_KEYS.map((key) => [key, marker?.counts?.[key] ? String(marker.counts[key]) : ""])));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{marker ? "Edit marker entry" : "Add marker entry"}</DialogTitle>
          <DialogDescription>What was put in at one location on one day (a row of the MARKER SUMMARY sheet).</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-4">
          <FormField label="Date" required>
            <DatePicker value={date} onChange={setDate} />
          </FormField>
          <FormField label="Location" required className="sm:col-span-3">
            <Input className="h-9" value={location} placeholder="e.g. ANANDNAGAR PATH, DOWNTOWN" onChange={(event) => setLocation(event.target.value)} />
          </FormField>
          {MARKER_KEYS.map((key) => (
            <FormField key={key} label={MARKER_LABELS[key]}>
              <Input className="h-9" type="number" min={0} inputMode="numeric" value={counts[key] ?? ""} onChange={(event) => setCounts((current) => ({ ...current, [key]: event.target.value }))} />
            </FormField>
          ))}
          <FormField label="PCC restoration (m)">
            <Input className="h-9" type="number" min={0} step="any" value={pcc} onChange={(event) => setPcc(event.target.value)} />
          </FormField>
          <FormField label="Latitude">
            <Input className="h-9" type="number" step="any" value={lat} onChange={(event) => setLat(event.target.value)} />
          </FormField>
          <FormField label="Longitude">
            <Input className="h-9" type="number" step="any" value={lng} onChange={(event) => setLng(event.target.value)} />
          </FormField>
          <FormField label="Remarks">
            <Input className="h-9" value={remarks} onChange={(event) => setRemarks(event.target.value)} />
          </FormField>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!date || !location.trim() || save.isPending}
            onClick={() =>
              save.mutate(
                {
                  id: marker?.id,
                  date,
                  location: location.trim(),
                  latitude: numberOrUndefined(String(lat)) ?? null,
                  longitude: numberOrUndefined(String(lng)) ?? null,
                  pcc: numberOrUndefined(String(pcc)) ?? null,
                  remarks,
                  counts: Object.fromEntries(MARKER_KEYS.map((key) => [key, Number(counts[key]) || 0])),
                },
                { onSuccess: onClose },
              )
            }
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- SIV

function SivPanel({ projectId }: { projectId: string }) {
  const { data: sivs = [], isLoading } = useSivs(projectId);
  const remove = useDeleteSiv(projectId);
  const [editing, setEditing] = useState<ProjectSiv | "new" | null>(null);
  const used = SIV_MATERIALS.filter(({ key }) => sivs.some((siv) => siv.quantities?.[key]));
  const shown = used.length ? used : SIV_MATERIALS.slice(0, 5);
  return (
    <SectionCard
      title="Material issued by the client (SIV)"
      action={
        <Button type="button" size="sm" onClick={() => setEditing("new")}>
          <PlusIcon /> Add SIV
        </Button>
      }
    >
      <SheetTable
        empty={isLoading ? "Loading..." : "No SIVs yet."}
        columns={[
          { key: "date", label: "Date" },
          { key: "sivNo", label: "SIV no." },
          ...shown.map(({ key, label }) => ({ key, label, align: "right" as const })),
          { key: "actions", label: "", align: "right" },
        ]}
        rows={sivs.map((siv) => ({
          date: longDate(siv.date),
          sivNo: siv.sivNo,
          ...Object.fromEntries(shown.map(({ key }) => [key, qty(siv.quantities?.[key] ?? 0, true)])),
          actions: <RowActions onEdit={() => setEditing(siv)} onDelete={() => remove.mutate(siv.id)} />,
        }))}
        total={sivs.length ? { date: "TOTAL", ...Object.fromEntries(shown.map(({ key }) => [key, qty(sivs.reduce((sum, siv) => sum + (siv.quantities?.[key] ?? 0), 0))])) } : undefined}
      />
      {editing ? <SivDialog projectId={projectId} siv={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
    </SectionCard>
  );
}

function SivDialog({ projectId, siv, onClose }: { projectId: string; siv: ProjectSiv | null; onClose: () => void }) {
  const save = useSaveSiv(projectId);
  const [date, setDate] = useState(siv?.date ?? "");
  const [sivNo, setSivNo] = useState(siv?.sivNo ?? "");
  const [remarks, setRemarks] = useState(siv?.remarks ?? "");
  const [quantities, setQuantities] = useState<Partial<Record<SivMaterial, string>>>(Object.fromEntries(SIV_MATERIALS.map(({ key }) => [key, siv?.quantities?.[key] ? String(siv.quantities[key]) : ""])));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{siv ? "Edit SIV" : "Add SIV"}</DialogTitle>
          <DialogDescription>Material the client issued (free issue material, reconciled on the FIM sheet).</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-4">
          <FormField label="Date" required>
            <DatePicker value={date} onChange={setDate} />
          </FormField>
          <FormField label="SIV no." required className="sm:col-span-2">
            <Input className="h-9" value={sivNo} placeholder="e.g. PBGPL/PKG/2025/303" onChange={(event) => setSivNo(event.target.value)} />
          </FormField>
          <FormField label="Remarks">
            <Input className="h-9" value={remarks} onChange={(event) => setRemarks(event.target.value)} />
          </FormField>
          {SIV_MATERIALS.map(({ key, label, unit }) => (
            <FormField key={key} label={`${label} (${unit})`}>
              <Input className="h-9" type="number" min={0} step="any" value={quantities[key] ?? ""} onChange={(event) => setQuantities((current) => ({ ...current, [key]: event.target.value }))} />
            </FormField>
          ))}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!sivNo.trim() || save.isPending}
            onClick={() =>
              save.mutate({ id: siv?.id, date, sivNo: sivNo.trim(), remarks, quantities: Object.fromEntries(SIV_MATERIALS.map(({ key }) => [key, Number(quantities[key]) || 0])) }, { onSuccess: onClose })
            }
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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

// ---------------------------------------------------------------- Contract + company

const CONTRACT_FIELDS: { key: keyof ProjectContract; label: string; type?: "date" | "number"; wide?: boolean }[] = [
  { key: "natureOfWork", label: "Nature of work", wide: true },
  { key: "workLocation", label: "Work location (covering letter)" },
  { key: "contractValueInclGst", label: "Total contract value incl. GST (MOP)", type: "number" },
  { key: "clientAddress", label: "Client address (invoice to)", wide: true },
  { key: "clientPan", label: "Client PAN" },
  { key: "clientGstin", label: "Client GSTIN" },
  { key: "invoicePrefix", label: "Invoice no. prefix" },
  { key: "gstPercent", label: "CGST / SGST % (each)", type: "number" },
  { key: "incomeTaxTdsPercent", label: "Income tax TDS %", type: "number" },
  { key: "gstTdsPercent", label: "GST TDS %", type: "number" },
  { key: "retentionPercent", label: "Retention (BOCW) %", type: "number" },
];

const COMPANY_FIELDS: [keyof CompanyDetails, string][] = [
  ["name", "Contractor name"],
  ["pan", "PAN"],
  ["gstin", "GSTIN"],
  ["signatory", "Signatory (FOR ...)"],
  ["address", "Address"],
];

function ContractPanel({ projectId }: { projectId: string }) {
  const [draft, setDraft] = useState<ProjectContract | null>(null);
  const [loaded, setLoaded] = useState<ProjectContract>({});
  const saveContract = useSaveContract(projectId);
  const { data: company } = useCompany();
  const saveCompany = useSaveCompany();
  const [companyDraft, setCompanyDraft] = useState<CompanyDetails | null>(null);
  useEffect(() => {
    let live = true;
    void apiRequest<{ contract?: ProjectContract | null }>(`/projects/${projectId}`).then((project) => {
      if (live) {
        setLoaded(project.contract ?? {});
        setDraft(null);
      }
    });
    return () => {
      live = false;
    };
  }, [projectId, saveContract.isSuccess]);
  const shown = draft ?? loaded;
  const companyShown = companyDraft ?? company ?? {};
  const set = (key: keyof ProjectContract, value: string, type?: string) => setDraft({ ...shown, [key]: type === "number" ? (value === "" ? undefined : Number(value)) : value });
  return (
    <div className="space-y-4">
      <SectionCard
        title="Contract (on every bill of this project)"
        action={
          <Button type="button" size="sm" disabled={!draft || saveContract.isPending} onClick={() => draft && saveContract.mutate(draft)}>
            Save
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {CONTRACT_FIELDS.map((field) => (
            <FormField key={field.key} label={field.label} className={field.wide ? "sm:col-span-2" : undefined}>
              {field.type === "date" ? (
                <DatePicker value={String(shown[field.key] ?? "")} onChange={(value) => set(field.key, value)} />
              ) : (
                <Input className="h-9" type={field.type === "number" ? "number" : "text"} step="any" value={String(shown[field.key] ?? "")} onChange={(event) => set(field.key, event.target.value, field.type)} />
              )}
            </FormField>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Client, consultant, contractor, LOA and RO come from the project (Project → edit / Reports). CGST / SGST default 9 % each, TDS 1 % and 2 %.</p>
      </SectionCard>
      <SectionCard
        title="Our company (contractor) — same on every project's bills"
        action={
          <Button type="button" size="sm" disabled={!companyDraft || saveCompany.isPending} onClick={() => companyDraft && saveCompany.mutate(companyDraft, { onSuccess: () => setCompanyDraft(null) })}>
            <BuildingsIcon /> Save
          </Button>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {COMPANY_FIELDS.map(([key, label]) => (
            <FormField key={key} label={label} className={key === "address" ? "sm:col-span-2" : undefined}>
              <Input className="h-9" value={companyShown[key] ?? ""} onChange={(event) => setCompanyDraft({ ...companyShown, [key]: event.target.value })} />
            </FormField>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { FormField } from "@/components/shared/FormField";
import { ListTable, useClientRows, useListState, type ListColumn, type ListFilter } from "@/components/shared/list";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { HddRod, HddShotParams, MdpePipeSize } from "@/features/mdpe/types";
import { useProjectQuery } from "@/features/projects/hooks/useProjects";
import { apiRequest } from "@/lib/api-client";
import { downloadLayingSheets, type LayingSheet } from "./mdpe-laying-excel";
import { longDate, shotHddMetres } from "./ra-bill";
import type { HddShotLaying } from "./types";
import { useRaBills } from "./useClientBilling";

type ApiShot = {
  id: string;
  lineId: string;
  lineName: string;
  linePipeSize: MdpePipeSize | null;
  shotNo: string;
  date: string | null;
  pipeSize: MdpePipeSize | null;
  rodLengthMetres: string;
  rods: HddRod[];
  params: HddShotParams;
  laying: HddShotLaying;
  fittingMarks: string[];
};

type Stage = "laying" | "commissioning";

/** One HDD shot on one sheet: its laying row, or its commissioning row (a shot can be on both). */
type LayingRow = {
  id: string;
  shotId: string;
  lineId: string;
  stage: Stage;
  size: string;
  date: string;
  location: string;
  reportNo: string;
  shotNo: string;
  openCut: number;
  hdd: number;
  coupler: number;
  tee: number;
  saddle: number;
  endcap: number;
  pcc: number;
};

type NumberKey = "openCut" | "hdd" | "coupler" | "tee" | "saddle" | "endcap" | "pcc";
const QUANTITIES: { key: NumberKey; label: string }[] = [
  { key: "openCut", label: "Open cut" },
  { key: "hdd", label: "HDD" },
  { key: "coupler", label: "Coupler" },
  { key: "tee", label: "Tee" },
  { key: "saddle", label: "Saddle" },
  { key: "endcap", label: "Endcap" },
  { key: "pcc", label: "PCC" },
];
const SIZES = ["20", "32", "63", "90", "125"];
const STAGE_LABEL: Record<Stage, string> = { laying: "Laying", commissioning: "Commissioning" };

const two = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const round = (value: number) => Math.round(value * 100) / 100;

/** The shot's rows: a typed fitting count wins, else the fittings marked along the shot are counted. */
function rowsOf(shot: ApiShot): LayingRow[] {
  const laying = shot.laying ?? {};
  const marks = (kind: string) => shot.fittingMarks.filter((mark) => mark === kind).length;
  const pick = (typed: number | undefined, kind: string) => (typed != null && Number.isFinite(Number(typed)) ? Number(typed) : marks(kind));
  const base = {
    shotId: shot.id,
    lineId: shot.lineId,
    size: shot.pipeSize || shot.linePipeSize || "",
    location: shot.lineName.toUpperCase(),
    reportNo: laying.reportNo?.trim() ?? "",
    shotNo: shot.shotNo,
    openCut: round(Number(laying.openCutMetres) || 0),
    hdd: round(shotHddMetres(shot)),
    coupler: pick(laying.coupler, "coupler"),
    tee: pick(laying.tee, "tee"),
    saddle: pick(laying.saddle, "saddle"),
    endcap: pick(laying.endcap, "endcap"),
    pcc: round(Number(laying.pcc) || 0),
  };
  const rows: LayingRow[] = [];
  if (shot.date) rows.push({ ...base, id: `${shot.id}:laying`, stage: "laying", date: shot.date.slice(0, 10) });
  if (laying.commissioningDate) rows.push({ ...base, id: `${shot.id}:commissioning`, stage: "commissioning", date: laying.commissioningDate.slice(0, 10) });
  return rows;
}

const COLUMNS: ListColumn<LayingRow>[] = [
  { id: "stage", header: "Sheet", width: 130, value: (row) => STAGE_LABEL[row.stage], sortable: true },
  { id: "size", header: "Size", width: 80, value: (row) => (row.size ? `${row.size} mm` : null), sortable: true },
  { id: "date", header: "Date", width: 110, value: (row) => row.date, cell: (row) => longDate(row.date), sortable: true },
  { id: "location", header: "Location", width: 260, grow: true, isTitle: true, value: (row) => row.location, sortable: true },
  { id: "reportNo", header: "Report no", width: 150, value: (row) => row.reportNo || null, sortable: true },
  { id: "shotNo", header: "Shot", width: 80, value: (row) => row.shotNo, defaultHidden: true },
  ...QUANTITIES.map(({ key, label }) => ({
    id: key,
    header: label,
    align: "end" as const,
    width: 110,
    value: (row: LayingRow) => row[key],
    cell: (row: LayingRow) => two.format(row[key]),
    sortable: true,
  })),
];

const FILTERS: ListFilter[] = [
  { id: "size", label: "Size", quick: true, options: SIZES.map((size) => ({ value: `${size} mm`, label: `${size} mm` })) },
  { id: "stage", label: "Sheet", quick: true, options: [{ value: "Laying", label: "Laying" }, { value: "Commissioning", label: "Commissioning" }] },
  { type: "dateRange", id: "date", toId: "dateTo", label: "Date" },
];

/**
 * Client Billing → MDPE Laying: the client's 32 / 63 / 90 / 125 MM LAYING and COMMISNING sheets, one row
 * per HDD shot (by its laying date, and again by its testing / commissioning date). Size and sheet
 * filters; all sizes mixed show per-size totals. Export gives one sheet per size and stage shown.
 */
export function MdpeLayingPanel({ projectId }: { projectId: string }) {
  const { data: shots, isLoading, isError, refetch } = useQuery({
    queryKey: ["client-billing", "mdpe-laying", projectId],
    queryFn: () => apiRequest<ApiShot[]>(`/client-billing/projects/${projectId}/mdpe-laying`),
    enabled: Boolean(projectId),
  });
  const all = useMemo(
    () =>
      (shots ?? [])
        .flatMap(rowsOf)
        .sort((a, b) => a.stage.localeCompare(b.stage) * -1 || Number(a.size) - Number(b.size) || a.date.localeCompare(b.date) || a.reportNo.localeCompare(b.reportNo, undefined, { numeric: true })),
    [shots],
  );
  const state = useListState({ pageSize: 100, storageKey: "client-billing-mdpe-laying" });
  const { rows, pageRows, total } = useClientRows(all, state, { columns: COLUMNS, filters: FILTERS });
  const { data: project } = useProjectQuery(projectId);
  const [exporting, setExporting] = useState(false);

  const footer = useMemo(
    () => ({ __serial__: "TOTAL", ...Object.fromEntries(QUANTITIES.map(({ key }) => [key, two.format(rows.reduce((sum, row) => sum + row[key], 0))])) }),
    [rows],
  );
  /** The rows shown, as the client's sheets: one per size and stage, in size order. */
  const sheets = useMemo<LayingSheet[]>(() => {
    const groups = new Map<string, LayingSheet>();
    for (const row of rows) {
      if (!row.size) continue;
      const key = `${row.size}:${row.stage}`;
      if (!groups.has(key)) groups.set(key, { size: row.size, stage: row.stage, rows: [] });
      groups.get(key)!.rows.push(row);
    }
    return [...groups.values()]
      .sort((a, b) => Number(a.size) - Number(b.size) || (a.stage === "laying" ? -1 : 1))
      .map((sheet) => ({ ...sheet, rows: [...sheet.rows].sort((a, b) => a.date.localeCompare(b.date) || a.reportNo.localeCompare(b.reportNo, undefined, { numeric: true })) }));
  }, [rows]);
  const mixed = sheets.length > 1;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {mixed ? (
        <div className="flex flex-wrap gap-2 text-[12.5px]">
          {sheets.map((sheet) => (
            <span key={`${sheet.size}:${sheet.stage}`} className="rounded-md border border-border bg-card px-2.5 py-1 shadow-card">
              <b>
                {sheet.size} mm {STAGE_LABEL[sheet.stage].toLowerCase()}
              </b>{" "}
              · {sheet.rows.length} shots · {two.format(sheet.rows.reduce((sum, row) => sum + row.openCut + row.hdd, 0))} m
            </span>
          ))}
        </div>
      ) : null}
      <ListTable
        itemLabel="row"
        rows={pageRows}
        total={total}
        columns={COLUMNS}
        state={state}
        filters={FILTERS}
        searchPlaceholder="Search location, report no..."
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        empty={{ title: "No HDD shots in this project yet", illustration: "records" }}
        maxHeightClassName="max-h-[calc(100vh-420px)]"
        footer={footer}
        actions={
          <Button variant="outline" size="compact" disabled={!sheets.length} onClick={() => setExporting(true)}>
            <DownloadSimpleIcon size={14} /> Export
          </Button>
        }
      />
      {exporting ? (
        <ExportDialog
          projectId={projectId}
          sheets={sheets}
          onClose={() => setExporting(false)}
          onExport={(raNo, sheetNo) =>
            downloadLayingSheets({ sheets, project, raNo, sheetNo, fileName: `${(project?.name ?? "project").replace(/[^\w.-]+/g, "_")}-MDPE-LAYING.xlsx` })
          }
        />
      ) : null}
    </div>
  );
}

/** Asks for the RA bill no. and measurement sheet no. printed above the columns. */
function ExportDialog({ projectId, sheets, onClose, onExport }: { projectId: string; sheets: LayingSheet[]; onClose: () => void; onExport: (raNo: string, sheetNo: string) => Promise<void> }) {
  const { data: bills = [] } = useRaBills(projectId);
  const [raNo, setRaNo] = useState<string | null>(null);
  const [sheetNo, setSheetNo] = useState("01");
  const [busy, setBusy] = useState(false);
  const shown = raNo ?? bills[0]?.raNo ?? "";
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Export laying sheets</DialogTitle>
          <DialogDescription>{sheets.map((sheet) => `${sheet.size}MM ${sheet.stage === "laying" ? "LAYING" : "COMMISNING"}`).join(", ")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
          <FormField label="RA bill no.">
            <Input className="h-9" value={shown} placeholder="RO-01 OF RA-10" onChange={(event) => setRaNo(event.target.value)} />
          </FormField>
          <FormField label="Measurement sheet">
            <Input className="h-9" value={sheetNo} onChange={(event) => setSheetNo(event.target.value)} />
          </FormField>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              onExport(shown.trim(), sheetNo.trim() || "01")
                .then(onClose)
                .catch((error: Error) => toast.error(error.message || "Couldn't make the Excel file"))
                .finally(() => setBusy(false));
            }}
          >
            {busy ? "Exporting..." : "Export"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

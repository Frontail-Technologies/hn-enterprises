"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { ListTable, useClientRows, useListState, type ListColumn, type ListFilter } from "@/components/shared/list";
import { Button } from "@/components/ui/button";
import { useProjectQuery } from "@/features/projects/hooks/useProjects";
import { downloadMarkerSheet, type MarkerSheetRow } from "./markers-excel";
import { longDate } from "./ra-bill";
import { SheetExportDialog } from "./SheetExportDialog";
import { hasMarkers, markerCounts } from "./shot-markers";
import { MARKER_KEYS, type MarkerKey } from "./types";
import { useMarkers } from "./useClientBilling";
import { markCounts, markLabel } from "@/features/mdpe/map/marks";

type Row = MarkerSheetRow & { id: string; shotNo: string; href: string };

const two = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** The client's headings: 1000X1000, 600X600, 32VALVE... */
const heading = (key: MarkerKey) =>
  key === "routeMarker" ? "Route marker" : key === "poleMarker" ? "Pole marker" : key.startsWith("chamber") ? `${key.slice(7)}×${key.slice(7)}` : `${key.slice(5)} valve`;
const ORDER: MarkerKey[] = ["chamber1000", "chamber600", "valve32", "valve63", "valve90", "valve125", "poleMarker", "routeMarker"];

const COLUMNS: ListColumn<Row>[] = [
  { id: "date", header: "Date", width: 110, value: (row) => row.date || null, cell: (row) => longDate(row.date) || "—", sortable: true },
  { id: "location", header: "Location", width: 260, grow: true, isTitle: true, value: (row) => row.location, sortable: true },
  { id: "shotNo", header: "Mark", width: 150, value: (row) => row.shotNo, cell: (row) => (
      <Link href={row.href} className="text-primary hover:underline">
        {row.shotNo}
      </Link>
    ) },
  ...ORDER.slice(0, 6).map((key) => ({ id: key, header: heading(key), align: "center" as const, width: 110, value: (row: Row) => row.counts[key], cell: (row: Row) => two.format(row.counts[key]), sortable: true })),
  { id: "latLng", header: "Latitude & longitude", width: 200, value: (row) => row.latLng || null },
  ...ORDER.slice(6).map((key) => ({ id: key, header: heading(key), align: "center" as const, width: 120, value: (row: Row) => row.counts[key], cell: (row: Row) => two.format(row.counts[key]), sortable: true })),
];
const FILTERS: ListFilter[] = [{ type: "dateRange", id: "date", toId: "dateTo", label: "Date" }];

/**
 * Client Billing → Markers: the client's POLE & ROUTE MARKER / VALVE CHAMBER summary, from the marks
 * placed on the Network Map (route / pole markers, valve chambers, ball valves by size): one row per
 * mark with its date, area and GPS. Marks are placed and edited on MDPE → Network Map.
 */
export function MarkersPanel({ projectId }: { projectId: string }) {
  const { data: mapMarks = [], isLoading, isError, refetch } = useMarkers(projectId);
  const all = useMemo<Row[]>(
    () =>
      // One row per mark placed on the Network Map (ball valves, chambers, route / pole markers; notes aren't counted).
      mapMarks
        .map((mark) => ({ mark, counts: { ...markerCounts([], ""), ...(mark.kind === "marker" ? mark.counts : markCounts(mark.kind, mark.size)) } as Record<MarkerKey, number> }))
        .filter(({ counts }) => hasMarkers(counts))
        .map(({ mark, counts }) => ({
          id: mark.id,
          shotNo: markLabel(mark.kind === "marker" ? "note" : mark.kind, mark.size),
          href: `/mdpe/map?project=${projectId}`,
          date: (mark.date ?? "").slice(0, 10),
          location: mark.location || "—",
          latLng: mark.latitude && mark.longitude ? `${Number(mark.latitude).toFixed(6)}, ${Number(mark.longitude).toFixed(6)}` : "",
          counts,
          pcc: Number(mark.pcc ?? 0),
        }))
        .sort((a, b) => a.date.localeCompare(b.date) || a.location.localeCompare(b.location)),
    [projectId, mapMarks],
  );
  const state = useListState({ pageSize: 100, storageKey: "client-billing-markers-shots" });
  const { rows, pageRows, total } = useClientRows(all, state, { columns: COLUMNS, filters: FILTERS });
  const { data: project } = useProjectQuery(projectId);
  const [exporting, setExporting] = useState(false);
  const footer = useMemo(() => ({ __serial__: "TOTAL", ...Object.fromEntries(MARKER_KEYS.map((key) => [key, two.format(rows.reduce((sum, row) => sum + row.counts[key], 0))])) }), [rows]);

  return (
    <>
      <ListTable
        wrapHeaders
        itemLabel="mark"
        rows={pageRows}
        total={total}
        columns={COLUMNS}
        state={state}
        filters={FILTERS}
        searchPlaceholder="Search location..."
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        empty={{ title: "No marks on the Network Map yet", description: "Place ball valves, valve chambers and route / pole markers on MDPE → Network Map.", illustration: "records" }}
        maxHeightClassName="max-h-[calc(100vh-380px)]"
        footer={footer}
        actions={
          <Button variant="outline" size="compact" disabled={!rows.length} onClick={() => setExporting(true)}>
            <DownloadSimpleIcon size={14} /> Export
          </Button>
        }
      />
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

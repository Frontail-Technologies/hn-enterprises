"use client";

import { lineLocation } from "./line-location";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { ListTable, useClientRows, useListState, type ListColumn, type ListFilter } from "@/components/shared/list";
import { Button } from "@/components/ui/button";
import type { MdpePipeSize } from "@/features/mdpe/types";
import { useProjectQuery } from "@/features/projects/hooks/useProjects";
import { apiRequest } from "@/lib/api-client";
import { downloadMarkerSheet, type MarkerSheetRow } from "./markers-excel";
import { longDate } from "./ra-bill";
import { SheetExportDialog } from "./SheetExportDialog";
import { hasMarkers, markerCounts, type ShotMark } from "./shot-markers";
import { MARKER_KEYS, type MarkerKey } from "./types";
import { useMarkers } from "./useClientBilling";
import { markCounts } from "@/features/mdpe/map/marks";

type ApiShot = {
  id: string;
  lineId: string;
  lineName: string;
  lineArea?: string | null;
  linePipeSize: MdpePipeSize | null;
  shotNo: string;
  date: string | null;
  pipeSize: MdpePipeSize | null;
  entryLat: string | null;
  entryLng: string | null;
  marks: ShotMark[];
};

type Row = MarkerSheetRow & { id: string; shotNo: string; href: string };

const two = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** The client's headings: 1000X1000, 600X600, 32VALVE... */
const heading = (key: MarkerKey) =>
  key === "routeMarker" ? "Route marker" : key === "poleMarker" ? "Pole marker" : key.startsWith("chamber") ? `${key.slice(7)}×${key.slice(7)}` : `${key.slice(5)} valve`;
const ORDER: MarkerKey[] = ["chamber1000", "chamber600", "valve32", "valve63", "valve90", "valve125", "poleMarker", "routeMarker"];

const COLUMNS: ListColumn<Row>[] = [
  { id: "date", header: "Date", width: 110, value: (row) => row.date || null, cell: (row) => longDate(row.date) || "—", sortable: true },
  { id: "location", header: "Location", width: 260, grow: true, isTitle: true, value: (row) => row.location, sortable: true },
  { id: "shotNo", header: "Shot", width: 80, value: (row) => row.shotNo, cell: (row) => (
      <Link href={row.href} className="text-primary hover:underline">
        {row.shotNo}
      </Link>
    ) },
  ...ORDER.slice(0, 6).map((key) => ({ id: key, header: heading(key), align: "end" as const, width: 110, value: (row: Row) => row.counts[key], cell: (row: Row) => two.format(row.counts[key]), sortable: true })),
  { id: "latLng", header: "Latitude & longitude", width: 200, value: (row) => row.latLng || null },
  ...ORDER.slice(6).map((key) => ({ id: key, header: heading(key), align: "end" as const, width: 120, value: (row: Row) => row.counts[key], cell: (row: Row) => two.format(row.counts[key]), sortable: true })),
];
const FILTERS: ListFilter[] = [{ type: "dateRange", id: "date", toId: "dateTo", label: "Date" }];

/**
 * Client Billing → Markers: the client's POLE & ROUTE MARKER / VALVE CHAMBER summary, worked out from the
 * marks on the Network Map and on the HDD shots' AS GRAPH (stone marker = route marker, pole marker, valve chambers, valves):
 * one row per shot with any, its date, line and entry GPS. View and export only; marks are entered on
 * the shot (MDPE → line → shot → AS GRAPH).
 */
export function MarkersPanel({ projectId }: { projectId: string }) {
  const { data: shots, isLoading, isError, refetch } = useQuery({
    queryKey: ["client-billing", "mdpe-laying", projectId],
    queryFn: () => apiRequest<ApiShot[]>(`/client-billing/projects/${projectId}/mdpe-laying`),
    enabled: Boolean(projectId),
  });
  const { data: mapMarks = [] } = useMarkers(projectId);
  const all = useMemo<Row[]>(() => {
    // Marks placed on the Network Map (ball valves, chambers, markers; notes aren't counted).
    const fromMap: Row[] = mapMarks
      .map((mark) => ({ mark, counts: { ...markerCounts([], ""), ...(mark.kind === "marker" ? mark.counts : markCounts(mark.kind, mark.size)) } as Record<MarkerKey, number> }))
      .filter(({ counts }) => hasMarkers(counts))
      .map(({ mark, counts }) => ({
        id: `map:${mark.id}`,
        shotNo: "Map",
        href: `/mdpe/map?project=${projectId}`,
        date: (mark.date ?? "").slice(0, 10),
        location: mark.location || "—",
        latLng: mark.latitude && mark.longitude ? `${Number(mark.latitude).toFixed(6)}, ${Number(mark.longitude).toFixed(6)}` : "",
        counts,
        pcc: Number(mark.pcc ?? 0),
      }));
    // A valve both on the map and marked on a shot of the same line counts once: the shot's valves of a
    // size are reduced by the map's valves of that size on that line.
    const mapValves = new Map<string, number>();
    for (const mark of mapMarks) if (mark.kind === "valve" && mark.lineId) mapValves.set(`${mark.lineId}:${mark.size}`, (mapValves.get(`${mark.lineId}:${mark.size}`) ?? 0) + 1);
    const fromShots = (shots ?? [])
        .map((shot) => {
          const counts = markerCounts(shot.marks ?? [], shot.pipeSize || shot.linePipeSize || "");
          for (const size of ["32", "63", "90", "125"]) {
            const key = `valve${size}` as MarkerKey;
            const taken = Math.min(counts[key], mapValves.get(`${shot.lineId}:${size}`) ?? 0);
            if (taken) {
              counts[key] -= taken;
              mapValves.set(`${shot.lineId}:${size}`, (mapValves.get(`${shot.lineId}:${size}`) ?? 0) - taken);
            }
          }
          return { shot, counts };
        })
        .filter(({ counts }) => hasMarkers(counts))
        .map(({ shot, counts }) => ({
          id: shot.id,
          shotNo: shot.shotNo,
          href: `/projects/${projectId}/mdpe/${shot.lineId}/${shot.id}`,
          date: (shot.date ?? "").slice(0, 10),
          location: lineLocation(shot.lineName, shot.lineArea),
          latLng: shot.entryLat && shot.entryLng ? `${Number(shot.entryLat).toFixed(6)}, ${Number(shot.entryLng).toFixed(6)}` : "",
          counts,
          pcc: 0,
        }));
    return [...fromShots, ...fromMap].sort((a, b) => a.date.localeCompare(b.date));
  }, [shots, projectId, mapMarks]);
  const state = useListState({ pageSize: 100, storageKey: "client-billing-markers-shots" });
  const { rows, pageRows, total } = useClientRows(all, state, { columns: COLUMNS, filters: FILTERS });
  const { data: project } = useProjectQuery(projectId);
  const [exporting, setExporting] = useState(false);
  const footer = useMemo(() => ({ __serial__: "TOTAL", ...Object.fromEntries(MARKER_KEYS.map((key) => [key, two.format(rows.reduce((sum, row) => sum + row.counts[key], 0))])) }), [rows]);

  return (
    <>
      <ListTable
        itemLabel="shot"
        rows={pageRows}
        total={total}
        columns={COLUMNS}
        state={state}
        filters={FILTERS}
        searchPlaceholder="Search location..."
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        empty={{ title: "No markers on the shots yet", description: "Mark stone / pole markers, valve chambers and valves on the shot's AS GRAPH stations (MDPE → line → shot).", illustration: "records" }}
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

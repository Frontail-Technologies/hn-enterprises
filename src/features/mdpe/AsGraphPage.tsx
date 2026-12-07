"use client";

import { useRef, useState } from "react";
import { DownloadSimpleIcon, FilePdfIcon, PrinterIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { useBreadcrumbLabel } from "@/components/layout/BreadcrumbLabelContext";
import { FormField } from "@/components/shared/FormField";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageLoading } from "@/components/shared/PageLoading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SheetZoom } from "@/features/drawing/SheetZoom";
import { A1_LANDSCAPE, downloadSheetPng, printSheet } from "@/features/drawing/sheet-export";
import { downloadSheetPdf } from "@/features/drawing/sheet-pdf";
import { useProjectQuery } from "@/features/projects/hooks/useProjects";
import { GRAPH_SHEET, orderShots, shotLength } from "./as-graph";
import { AsGraphSheet } from "./AsGraphSheet";
import { metres } from "./hdd";
import { useMdpeLine, useSaveMdpeLine } from "./useMdpe";
import type { MdpeLineGraph, MdpeLineWithShots } from "./types";

/** `/projects/[id]/mdpe/[lineId]/as-graph`: the line's AS GRAPH, with what it prints besides the shots. */
export function AsGraphPage({ projectId, lineId }: { projectId: string; lineId: string }) {
  const { data: line, isLoading, isError } = useMdpeLine(lineId);
  const { data: project } = useProjectQuery(projectId);
  useBreadcrumbLabel(projectId, project?.name);
  useBreadcrumbLabel(lineId, line?.name);

  if (isLoading) return <PageLoading />;
  if (isError || !line) return <p className="p-4 text-sm text-destructive">Unable to load this MDPE line.</p>;
  return <Workspace key={line.updatedAt} line={line} project={project} />;
}

const FIELDS: { key: keyof Omit<MdpeLineGraph, "notes">; label: string; placeholder?: string }[] = [
  { key: "drawingNo", label: "Drawing no." },
  { key: "rev", label: "Rev", placeholder: "00" },
  { key: "sheetNo", label: "Sheet", placeholder: "01 OF 01" },
  { key: "scale", label: "Scale", placeholder: "NTS" },
  { key: "linePressure", label: "Line pressure", placeholder: "e.g. 100 M BAR" },
  { key: "warningMat250", label: "Warning mat 300x0.25 (m)" },
  { key: "warningMat1000", label: "Warning mat 300x1.00 (m)" },
  { key: "hdpe125", label: "HDPE pipe Ø125 (m)" },
  { key: "hdpe50", label: "HDPE pipe Ø50 (m)" },
];

function Workspace({ line, project }: { line: MdpeLineWithShots; project?: ReturnType<typeof useProjectQuery>["data"] }) {
  const [graph, setGraph] = useState<MdpeLineGraph>(line.graph ?? {});
  const [busy, setBusy] = useState(false);
  const save = useSaveMdpeLine(line.projectId);
  const sheetRef = useRef<SVGSVGElement>(null);
  const draftLine = { ...line, graph };
  const dirty = JSON.stringify(graph) !== JSON.stringify(line.graph ?? {});
  const shots = orderShots(line.shots);
  const total = shots.reduce((acc, shot) => acc + shotLength(shot), 0);
  const stationCount = shots.reduce((acc, shot) => acc + (shot.plan?.stations?.length ?? 0), 0);
  const fileName = `AS-GRAPH-${line.name}`.replace(/[^\w.-]+/g, "_");

  const withSheet = async (work: (svg: SVGSVGElement) => Promise<void> | void) => {
    if (!sheetRef.current) return;
    setBusy(true);
    try {
      await work(sheetRef.current);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make the file");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="AS GRAPH"
        eyebrow={[project?.name, line.name].filter(Boolean).join(" · ")}
        backHref={`/projects/${line.projectId}/mdpe/${line.id}`}
        actions={
          <>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void withSheet((svg) => downloadSheetPng(svg, `${fileName}.png`, A1_LANDSCAPE))}>
              <DownloadSimpleIcon /> PNG
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void withSheet((svg) => downloadSheetPdf(svg, fileName, A1_LANDSCAPE))}>
              <FilePdfIcon /> PDF
            </Button>
            <Button type="button" variant="outline" onClick={() => sheetRef.current && printSheet(sheetRef.current, fileName, A1_LANDSCAPE)}>
              <PrinterIcon /> Print
            </Button>
            <Button type="button" disabled={!dirty || save.isPending} onClick={() => save.mutate({ id: line.id, name: line.name, graph })}>
              {save.isPending ? "Saving..." : "Save"}
            </Button>
          </>
        }
      />
      <div className="grid h-[calc(100vh-190px)] min-h-[560px] grid-cols-[360px_minmax(0,1fr)] overflow-hidden rounded-card border border-border bg-card shadow-card">
        <div className="min-h-0 space-y-4 overflow-y-auto border-r border-border p-4">
          <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/40 p-3 text-center">
            <Figure label="Jobs" value={String(shots.length)} />
            <Figure label="Pipe" value={`${metres(total)} m`} />
            <Figure label="Stations" value={String(stationCount)} />
          </div>
          <p className="text-xs text-muted-foreground">
            Each HDD shot of this line is a job on the sheet, in chainage order. Its offsets, depths and names come from the shot&apos;s Stations tab; the elevation from its rods.
          </p>
          <FormField label="Title" helper="Blank: made from the line's size and location.">
            <Input value={graph.title ?? ""} onChange={(event) => setGraph({ ...graph, title: event.target.value })} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            {FIELDS.map((field) => (
              <FormField key={field.key} label={field.label}>
                <Input value={graph[field.key] ?? ""} placeholder={field.placeholder} onChange={(event) => setGraph({ ...graph, [field.key]: event.target.value })} />
              </FormField>
            ))}
          </div>
          <FormField label="General notes" helper="One per line. Blank: the usual two notes.">
            <Textarea rows={4} value={(graph.notes ?? []).join("\n")} onChange={(event) => setGraph({ ...graph, notes: event.target.value.split("\n") })} />
          </FormField>
        </div>
        <SheetZoom sheetWidth={GRAPH_SHEET.width} sheetHeight={GRAPH_SHEET.height} className="h-full bg-muted/40">
          <AsGraphSheet line={draftLine} shots={line.shots} project={project} svgRef={sheetRef} className="block h-auto w-full rounded-md bg-white shadow-card" />
        </SheetZoom>
      </div>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
}

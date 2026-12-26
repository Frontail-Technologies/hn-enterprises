"use client";

import { offsetsAlmostEqual, usesShorterRule } from "./pipe-side";
import { GpsFields } from "./GpsFields";
import { gpsText, pointOf } from "./gps";
import { lineRoadOf, nextShotsUpdates, placeOnRoad, pointAtChainage, shotRoadFromLine, ON_ROAD_METRES, type ChainUpdate } from "./line-road";
import { useQueryClient } from "@tanstack/react-query";
import { useFoldedSidebar } from "@/components/layout/useFoldedSidebar";
import { Fragment, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ClipboardTextIcon,
  DownloadSimpleIcon,
  FileArrowUpIcon,
  FilePdfIcon,
  PlusIcon,
  PrinterIcon,
  TrashIcon,
  VectorTwoIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { toast } from "sonner";
import { useBreadcrumbLabel } from "@/components/layout/BreadcrumbLabelContext";
import { DatePicker } from "@/components/shared/DatePicker";
import { FloatingLabels, FormField } from "@/components/shared/FormField";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageLoading } from "@/components/shared/PageLoading";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { SheetZoom } from "@/features/drawing/SheetZoom";
import { A0_LANDSCAPE, A1_LANDSCAPE, A3_LANDSCAPE, A4_LANDSCAPE, downloadSheetDxf, downloadSheetPng, printSheet } from "@/features/drawing/sheet-export";
import { downloadSheetPdf } from "@/features/drawing/sheet-pdf";
import { useDraftHistory } from "@/features/drawing/useDraftHistory";
import { useProjectQuery } from "@/features/projects/hooks/useProjects";
import { mdpeSignature } from "@/features/customers/fittings/fittings";
import { useMdpeMaterials } from "@/features/customers/fittings/useFittingMaterials";
import { cn } from "@/lib/utils";
import { SHEET, guessLandmarkKind, landmarkAtRod, metres, missingDepths, newLandmarkId, parseRodTable, profileRows, shotFigures } from "./hdd";
import { HddSheet, type HddSheetShot } from "./HddSheet";
import { HddPbgSheet, PBG_WORK_VIEW, RoadMapPreview, pbgSheetPages } from "./HddPbgSheet";
import { GRAPH_SHEET } from "./as-graph";
import { AsGraphSheet } from "./AsGraphSheet";
import { mdpeApi } from "./mdpe.api";
import { useHddShot, useMdpeLine, useSaveHddShot } from "./useMdpe";
import { fetchRoadRoute, pitsOf, planOfRoute, samePits } from "./road/road-engine";
import type { HddRoadRoute } from "./types";
import { Checkbox } from "@/components/ui/checkbox";
import {
  MDPE_PIPE_SIZES,
  STATION_MARKS,
  type HddLandmark,
  type HddRod,
  type HddShot,
  type HddStation,
  type HddStationMark,
  type HddShotInput,
  type HddShotParams,
  type HddShotLaying,
  type HddShotWithLine,
  type MdpePipeSize,
  type ParsedHddShot,
} from "./types";

/** `/projects/[id]/mdpe/[lineId]/[shotId]`: an HDD shot's data on the left, its bore plan sheet on the right. */
export function HddShotEditor({ projectId, shotId }: { projectId: string; shotId: string }) {
  const { data: shot, isLoading, isError } = useHddShot(shotId);
  const { data: project } = useProjectQuery(projectId);
  useBreadcrumbLabel(projectId, project?.name);
  useBreadcrumbLabel(shot?.lineId, shot?.line?.name);
  useBreadcrumbLabel(shotId, shot ? `Shot ${shot.shotNo}` : null);

  if (isLoading) return <PageLoading />;
  if (isError || !shot) return <p className="p-4 text-sm text-destructive">Unable to load this HDD shot.</p>;
  // Keyed by the saved shot, so a save starts the editor afresh.
  return (
    <FloatingLabels>
      <ShotWorkspace key={shot.updatedAt} shot={shot} project={project} />
    </FloatingLabels>
  );
}

const SECTIONS = [
  { id: "shot", label: "Shot & rods" },
  { id: "asgraph", label: "AS GRAPH" },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

const toDraft = (shot: HddShotWithLine): HddSheetShot => ({
  shotNo: shot.shotNo,
  date: shot.date,
  pipeSize: shot.pipeSize,
  chainageFrom: shot.chainageFrom,
  chainageTo: shot.chainageTo,
  entryLat: shot.entryLat,
  entryLng: shot.entryLng,
  exitLat: shot.exitLat,
  exitLng: shot.exitLng,
  rodLengthMetres: shot.rodLengthMetres,
  rods: shot.rods,
  params: shot.params ?? {},
  plan: { ...shot.plan, landmarks: shot.plan?.landmarks ?? [] },
  sheet: shot.sheet ?? {},
  laying: shot.laying ?? {},
});

const numberOrNull = (value: string | null) => {
  const parsed = Number(String(value ?? "").trim());
  return String(value ?? "").trim() && Number.isFinite(parsed) ? parsed : null;
};

function toInput(draft: HddSheetShot): HddShotInput {
  return {
    shotNo: draft.shotNo.trim() || "1",
    date: draft.date ?? "",
    pipeSize: draft.pipeSize ?? "",
    chainageFrom: draft.chainageFrom ?? "",
    chainageTo: draft.chainageTo ?? "",
    entryLat: numberOrNull(draft.entryLat),
    entryLng: numberOrNull(draft.entryLng),
    exitLat: numberOrNull(draft.exitLat),
    exitLng: numberOrNull(draft.exitLng),
    rodLengthMetres: Number(draft.rodLengthMetres) || 3,
    rods: draft.rods,
    params: Object.fromEntries(Object.entries(draft.params).filter(([, value]) => String(value ?? "").trim())) as HddShotParams,
    plan: draft.plan,
    sheet: { ...draft.sheet, notes: draft.sheet.notes?.map((note) => note.trim()).filter(Boolean) },
    laying: Object.fromEntries(Object.entries(draft.laying ?? {}).filter(([, value]) => value !== undefined && value !== "")) as HddShotLaying,
  };
}

function ShotWorkspace({ shot, project }: { shot: HddShotWithLine; project?: ReturnType<typeof useProjectQuery>["data"] }) {
  const { draft, setDraft, undo, redo, reset, canUndo, canRedo } = useDraftHistory<HddSheetShot>(() => toDraft(shot));
  const [section, setSection] = useState<SectionId>("shot");
  const [busy, setBusy] = useState(false);
  const save = useSaveHddShot(shot.id);
  const sheetRef = useRef<SVGSVGElement>(null);
  // The sheet needs the width: the sidebar folds while the editor is open and comes back after.
  useFoldedSidebar();
  /** The PBG sheet's pages (one SVG each). */
  const pageRefs = useRef<(SVGSVGElement | null)[]>([]);
  // The PBG depth graph sheet (the A3 bore plan is no longer offered).
  const pbg = true;
  const pageCount = pbg ? pbgSheetPages(draft).length : 1;
  // The road from the map: in the preview only (under the sheet's pages), never in PNG / PDF / Print or the page count.
  // The road fetched for these pits (kept out of the draft, so opening a shot doesn't make it "changed").
  // It goes into the shot only when the user saves other changes.
  const [mapRoute, setMapRoute] = useState<HddRoadRoute | null>(null);
  const pits = pitsOf(draft);
  const road = samePits(mapRoute ?? undefined, pits) ? mapRoute! : samePits(draft.plan.route, pits) ? draft.plan.route! : undefined;
  const withRoad = (shotDraft: HddSheetShot): HddSheetShot => (road && road !== shotDraft.plan.route ? { ...shotDraft, plan: { ...shotDraft.plan, route: road } } : shotDraft);
  const roadPreview = pbg && draft.plan.showRoadPage !== false && Boolean(road);
  const paper = pbg ? A4_LANDSCAPE : A3_LANDSCAPE;
  /** The sheet's SVGs: the PBG pages, or the one A3 sheet. */
  const sheets = () => (pbg ? pageRefs.current.slice(0, pageCount).filter((svg): svg is SVGSVGElement => Boolean(svg)) : sheetRef.current ? [sheetRef.current] : []);
  const dirty = JSON.stringify(toInput(draft)) !== JSON.stringify(toInput(toDraft(shot)));
  const fileName = `HDD-${shot.line?.name ?? "line"}-shot-${draft.shotNo || shot.shotNo}`.replace(/[^\w.-]+/g, "_");
  const set = (patch: Partial<HddSheetShot>) => setDraft((current) => ({ ...current, ...patch }));
  // The line's road (its start / end GPS): the shot's exit pit from the line, while it is blank or still the
  // line's own guess. Only after the user changes something, so opening a shot never changes it.
  const lineRoad = lineRoadOf(shot.line);
  const autoExit = exitFromLine(lineRoad, draft);
  const autoExitKey = autoExit ? `${autoExit.lat},${autoExit.lng}` : "";
  useEffect(() => {
    if (!dirty || !autoExit) return;
    if (draft.exitLat === gpsText(autoExit.lat) && draft.exitLng === gpsText(autoExit.lng)) return;
    setDraft((current) => ({ ...current, exitLat: gpsText(autoExit.lat), exitLng: gpsText(autoExit.lng), plan: { ...current.plan, gpsFromLine: { ...current.plan.gpsFromLine, exit: true } } }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the point (as a key) and the first change start it
  }, [dirty, autoExitKey]);
  // Save: when this shot's exit moved and later shots have pits filled in from the line, ask first
  // whether they move along too (pits someone typed never move).
  const queryClient = useQueryClient();
  const [chain, setChain] = useState<ChainUpdate[] | null>(null);
  const chainFor = () =>
    lineRoad && lineQuery.data
      ? nextShotsUpdates(lineRoad, lineQuery.data.shots.filter((other) => other.id !== shot.id), { shotNo: draft.shotNo || shot.shotNo, exit: pointOf(draft.exitLat, draft.exitLng) }, drilledLength)
      : [];
  const saveShot = () => {
    const updates = chainFor();
    if (updates.length) setChain(updates);
    else save.mutate(toInput(withRoad(draft)));
  };
  const finishSave = async (alsoNext: boolean) => {
    const updates = chain ?? [];
    setChain(null);
    try {
      await save.mutateAsync(toInput(withRoad(draft)));
    } catch {
      return;
    }
    if (!alsoNext) return;
    try {
      for (const update of updates) {
        await mdpeApi.updateShot(update.id, {
          ...(update.entryMoved ? { entryLat: update.entry?.lat ?? null, entryLng: update.entry?.lng ?? null } : {}),
          ...(update.exitMoved ? { exitLat: update.exit?.lat ?? null, exitLng: update.exit?.lng ?? null } : {}),
        });
      }
      toast.success(`Shot${updates.length === 1 ? "" : "s"} ${updates.map((update) => update.shotNo).join(", ")} moved along the line too`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't move the next shots");
    } finally {
      void queryClient.invalidateQueries();
    }
  };
  // The AS GRAPH tab shows the line's AS GRAPH (all its shots, this one as being edited).
  const lineQuery = useMdpeLine(shot.lineId);
  const asGraph = section === "asgraph";
  const graphRef = useRef<SVGSVGElement>(null);
  const graphLine = lineQuery.data;
  const graphShots = (graphLine?.shots ?? [shot]).map((item) => (item.id === shot.id ? ({ ...item, ...draft } as HddShot) : item));
  const graphPaper = graphLine?.graph?.paperSize === "A0" ? A0_LANDSCAPE : A1_LANDSCAPE;
  const graphFile = `AS-GRAPH-${shot.line?.name ?? "line"}`.replace(/[^\w.-]+/g, "_");
  const withGraph = async (work: (svg: SVGSVGElement) => Promise<void> | void) => {
    if (!graphRef.current) return;
    setBusy(true);
    try {
      await work(graphRef.current);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make the file");
    } finally {
      setBusy(false);
    }
  };

  // Ctrl+Z / Ctrl+Y outside the text boxes (inside them the browser undoes the typing).
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName)) return;
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === "z") {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    } else if (key === "y") {
      event.preventDefault();
      redo();
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  /** Blank depths are left out of the sheet (no point, blank cell): say so whenever it is made. */
  const warnMissingDepths = () => {
    const missing = missingDepths(draft.rods);
    if (missing) toast.warning(missingDepthText(missing));
  };

  const withSheet = async (work: (svgs: SVGSVGElement[]) => Promise<void> | void) => {
    const svgs = sheets();
    if (!svgs.length) return;
    warnMissingDepths();
    setBusy(true);
    try {
      await work(svgs);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make the file");
    } finally {
      setBusy(false);
    }
  };

  const actions = asGraph ? (
    <>
      <Button type="button" variant="outline" disabled={busy || !graphLine} onClick={() => void withGraph((svg) => downloadSheetPng(svg, `${graphFile}.png`, graphPaper))}>
        <DownloadSimpleIcon /> PNG
      </Button>
      <Button type="button" variant="outline" disabled={busy || !graphLine} onClick={() => void withGraph((svg) => downloadSheetPdf(svg, graphFile, graphPaper))}>
        <FilePdfIcon /> PDF
      </Button>
      <Button type="button" variant="outline" disabled={busy || !graphLine} onClick={() => void withGraph((svg) => downloadSheetDxf(svg, `${graphFile}.dxf`, graphPaper))}>
        <VectorTwoIcon /> DXF (AutoCAD)
      </Button>
      <Button type="button" variant="outline" disabled={!graphLine} onClick={() => graphRef.current && printSheet(graphRef.current, graphFile, graphPaper)}>
        <PrinterIcon /> Print
      </Button>
      {dirty ? (
        <Button type="button" variant="outline" disabled={save.isPending} onClick={() => reset(toDraft(shot))}>
          Discard
        </Button>
      ) : null}
      <Button type="button" disabled={!dirty || save.isPending} onClick={saveShot}>
        {save.isPending ? "Saving..." : "Save"}
      </Button>
    </>
  ) : (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={() =>
          void withSheet(async (svgs) => {
            for (const [index, svg] of svgs.entries()) await downloadSheetPng(svg, `${fileName}${svgs.length > 1 ? `-page${index + 1}` : ""}.png`, paper);
          })
        }
      >
        <DownloadSimpleIcon /> PNG
      </Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => void withSheet((svgs) => downloadSheetPdf(svgs, fileName, paper))}>
        <FilePdfIcon /> PDF
      </Button>
      <Button type="button" variant="outline" onClick={() => {
          if (!sheets().length) return;
          warnMissingDepths();
          printSheet(sheets(), fileName, paper);
        }}>
        <PrinterIcon /> Print
      </Button>
      {dirty ? (
        <Button type="button" variant="outline" disabled={save.isPending} onClick={() => reset(toDraft(shot))}>
          Discard
        </Button>
      ) : null}
      <Button type="button" disabled={!dirty || save.isPending} onClick={saveShot}>
        {save.isPending ? "Saving..." : "Save"}
      </Button>
    </>
  );

  return (
    <div className="space-y-4">
      <ChainDialog updates={chain} onAnswer={(alsoNext) => void finishSave(alsoNext)} />
      <PageHeader title={`HDD Shot ${draft.shotNo || shot.shotNo}`} eyebrow={[project?.name, shot.line?.name].filter(Boolean).join(" · ")} backHref={`/projects/${shot.projectId}/mdpe/${shot.lineId}`} actions={actions} />
      <div className={cn("grid h-[calc(100vh-190px)] min-h-[560px] overflow-hidden rounded-card border border-border bg-card shadow-card", section === "shot" ? "grid-cols-[640px_minmax(0,1fr)]" : "grid-cols-[460px_minmax(0,1fr)]")}>
        <div className="flex min-h-0 flex-col border-r border-border">
          <div className="flex shrink-0 items-center gap-1 border-b border-border px-3 py-2">
            {SECTIONS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setSection(entry.id)}
                className={cn("rounded-md px-3 py-1 text-xs font-semibold", section === entry.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {entry.label}
              </button>
            ))}
            <div className="ml-auto flex items-center gap-0.5">
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
                <ArrowCounterClockwiseIcon />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo}>
                <ArrowClockwiseIcon />
              </Button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {section === "shot" ? (
              <div className="space-y-4">
                <ShotSection draft={draft} set={set} setDraft={setDraft} road={road} onRoad={setMapRoute} lineRoad={lineRoad} />
                <div className="border-t border-border pt-3">
                  <p className="mb-2 text-xs font-semibold text-muted-foreground">Rods, offsets and landmarks</p>
                  <RodsSection draft={draft} set={set} setDraft={setDraft} />
                </div>
              </div>
            ) : null}
            {section === "asgraph" ? <AsGraphSection draft={draft} set={set} setDraft={setDraft} asGraphHref={`/projects/${shot.projectId}/mdpe/${shot.lineId}/as-graph`} /> : null}
          </div>
        </div>
        {asGraph ? (
          // The line's AS GRAPH, with this shot as it is being edited.
          graphLine ? (
            <SheetZoom sheetWidth={GRAPH_SHEET.width} sheetHeight={GRAPH_SHEET.height} className="h-full bg-muted/40">
              <AsGraphSheet line={graphLine} shots={graphShots} project={project} svgRef={graphRef} className="block h-auto w-full rounded-md bg-white shadow-card" />
            </SheetZoom>
          ) : (
            <div className="grid h-full place-items-center text-sm text-muted-foreground">Loading the AS GRAPH...</div>
          )
        ) : pbg ? (
          <>
            {/* The working view: the graph and the plan, big. The full pages are drawn out of sight for PNG / PDF / print. */}
            <SheetZoom
              fit="width"
              sheetWidth={PBG_WORK_VIEW.width}
              sheetHeight={PBG_WORK_VIEW.height * (pageCount + (roadPreview ? 1 : 0)) + 24 * (pageCount - (roadPreview ? 0 : 1)) + 80}
              maxWidth={2000}
              className="h-full bg-muted/40"
            >
              <div className="flex flex-col gap-6">
                {Array.from({ length: pageCount }, (_, index) => (
                  <HddPbgSheet key={index} shot={draft} line={shot.line} project={project} page={index} workOnly className="block h-auto w-full rounded-md bg-white shadow-card" />
                ))}
                {roadPreview ? <RoadMapPreview shot={withRoad(draft)} size={draft.pipeSize || shot.line?.pipeSize} roadName={(draft.plan.roadName?.trim() || shot.line?.name || "").toUpperCase()} className="block h-auto w-full rounded-md bg-white shadow-card" /> : null}
                {/* Room under the last page, so the zoom buttons never sit over it. */}
                <div className="h-14 shrink-0" aria-hidden />
              </div>
            </SheetZoom>
            <div className="pointer-events-none fixed -left-[20000px] top-0 w-[1123px]" aria-hidden>
              {Array.from({ length: pageCount }, (_, index) => (
                <HddPbgSheet
                  key={index}
                  shot={draft}
                  line={shot.line}
                  project={project}
                  page={index}
                  svgRef={(svg) => {
                    pageRefs.current[index] = svg;
                  }}
                  className="block h-auto w-full"
                />
              ))}
            </div>
          </>
        ) : (
          <SheetZoom sheetWidth={SHEET.width} sheetHeight={SHEET.height} className="h-full bg-muted/40">
            <HddSheet shot={draft} line={shot.line} project={project} svgRef={sheetRef} className="block h-auto w-full rounded-md bg-white shadow-card" />
          </SheetZoom>
        )}
      </div>
    </div>
  );
}


/** A small labelled field for the shot's details (the compact form above the rods). */
function Field({ label, title, span, required, children }: { label: string; title?: string; span?: 2; required?: boolean; children: ReactNode }) {
  return (
    <div title={title} className={span === 2 ? "col-span-2" : undefined}>
      <FormField label={label} required={required} className="space-y-0.5">
        {children}
      </FormField>
    </div>
  );
}

const small = "h-8 px-2 text-xs md:text-xs";

function ShotSection({
  draft,
  set,
  setDraft,
  road,
  onRoad,
  lineRoad,
}: {
  draft: HddSheetShot;
  set: (patch: Partial<HddSheetShot>) => void;
  setDraft: (update: (current: HddSheetShot) => HddSheetShot) => void;
  road?: HddRoadRoute;
  onRoad: (route: HddRoadRoute) => void;
  lineRoad?: HddRoadRoute;
}) {
  // Typing a pit's GPS makes it the user's own: never filled in from the line again.
  const setPit = (end: "entry" | "exit", lat: string, lng: string) =>
    setDraft((current) => ({
      ...current,
      ...(end === "entry" ? { entryLat: lat, entryLng: lng } : { exitLat: lat, exitLng: lng }),
      plan: { ...current.plan, gpsFromLine: { ...current.plan.gpsFromLine, [end]: undefined } },
    }));
  const fromLine = "From line, check on site";
  const setPlan = (patch: Partial<HddSheetShot["plan"]>) => setDraft((current) => ({ ...current, plan: { ...current.plan, ...patch } }));
  const setSheet = (patch: Partial<HddSheetShot["sheet"]>) => set({ sheet: { ...draft.sheet, ...patch } });
  const heading = (text: string) => <p className="col-span-4 pt-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{text}</p>;
  return (
    <div className="grid grid-cols-4 gap-x-2 gap-y-2">
      <Field label="Shot no." required>
        <Input className={small} value={draft.shotNo} onChange={(event) => set({ shotNo: event.target.value })} />
      </Field>
      <Field label="Date">
        <DatePicker className={small} value={draft.date ?? ""} onChange={(date) => set({ date })} />
      </Field>
      <Field label="Pipe size">
        <Select value={draft.pipeSize ?? ""} onValueChange={(value) => set({ pipeSize: (value as MdpePipeSize) || null })}>
          <SelectTrigger size="sm" className="w-full text-xs">
            <SelectValue placeholder="Line's size" />
          </SelectTrigger>
          <SelectContent>
            {MDPE_PIPE_SIZES.map((size) => (
              <SelectItem key={size} value={size}>
                {size} mm
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label="Laying method" title="Open cut: no bore on the depth graph; billed as open cut">
        <Select value={draft.params.method ?? "hdd"} onValueChange={(value) => set({ params: { ...draft.params, method: value === "open_cut" ? "open_cut" : undefined } })}>
          <SelectTrigger size="sm" className="w-full text-xs">
            <SelectValue>{draft.params.method === "open_cut" ? "Open cut" : "HDD (drilled)"}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="hdd">HDD (drilled)</SelectItem>
            <SelectItem value="open_cut">Open cut</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <Field label="Rod length (m)">
        <Input className={small} type="number" inputMode="decimal" step="0.1" min="0.1" value={draft.rodLengthMetres} onChange={(event) => set({ rodLengthMetres: event.target.value })} />
      </Field>
      <Field label="Shot length (m)" title="MDPE shot length. Blank: where the last rod ends">
        <Input className={small} inputMode="decimal" placeholder="Last rod" value={draft.params.drillingLength ?? ""} onChange={(event) => set({ params: { ...draft.params, drillingLength: event.target.value } })} />
      </Field>
      <Field label="Chainage from">
        <Input className={small} placeholder="12+671" value={draft.chainageFrom ?? ""} onChange={(event) => set({ chainageFrom: event.target.value })} />
      </Field>
      <Field label="Chainage to">
        <Input className={small} value={draft.chainageTo ?? ""} onChange={(event) => set({ chainageTo: event.target.value })} />
      </Field>

      {heading("PBG sheet")}
      <Field label="Report no.">
        <Input className={small} placeholder="HDD/PKG/HN/09" value={draft.sheet.reportNo ?? ""} onChange={(event) => setSheet({ reportNo: event.target.value })} />
      </Field>
      <Field label="Machine name">
        <Input className={small} placeholder="DRILLTO" value={draft.params.machineName ?? ""} onChange={(event) => set({ params: { ...draft.params, machineName: event.target.value } })} />
      </Field>
      <Field label="Road name" title="Blank: the line's name">
        <Input className={small} placeholder="Line's name" value={draft.plan.roadName ?? ""} onChange={(event) => setPlan({ roadName: event.target.value })} />
      </Field>
      <Field label="Edge change at (m)" span={2} title="The pipe moves to the other edge of the road at this distance. Blank: one edge from entry to exit">
        <OptionalNumberInput value={draft.plan.crossAtMetres} className={small} placeholder="None" onChange={(value) => setPlan({ crossAtMetres: value })} />
      </Field>

      {heading("Laying report (client billing)")}
      <Field label="Laying no." title="Laying report no.">
        <Input className={small} placeholder="PKG/LAY/32/57" value={draft.laying?.reportNo ?? ""} onChange={(event) => set({ laying: { ...draft.laying, reportNo: event.target.value } })} />
      </Field>
      <Field label="Comm. date" title="Commissioning date">
        <DatePicker className={small} value={draft.laying?.commissioningDate ?? ""} onChange={(date) => set({ laying: { ...draft.laying, commissioningDate: date || undefined } })} />
      </Field>
      {(
        [
          ["openCutMetres", "Open cut (m)"],
          ["pcc", "PCC (m)"],
          ["coupler", "Coupler"],
          ["tee", "Tee"],
          ["saddle", "Saddle"],
          ["endcap", "Endcap"],
        ] as const
      ).map(([key, label]) => (
        <Field key={key} label={label}>
          <OptionalNumberInput value={draft.laying?.[key]} className={small} onChange={(value) => set({ laying: { ...draft.laying, [key]: value } })} />
        </Field>
      ))}

      {heading("Entry / exit GPS")}
      <GpsFields label="Entry" lat={draft.entryLat ?? ""} lng={draft.entryLng ?? ""} inputClassName={small} onChange={(lat, lng) => setPit("entry", lat, lng)} />
      <GpsFields label="Exit" lat={draft.exitLat ?? ""} lng={draft.exitLng ?? ""} inputClassName={small} onChange={(lat, lng) => setPit("exit", lat, lng)} />
      {draft.plan.gpsFromLine?.entry || draft.plan.gpsFromLine?.exit ? (
        <p className="col-span-4 -mt-1 text-xs font-medium text-warning-foreground">
          {[draft.plan.gpsFromLine.entry ? "Entry" : "", draft.plan.gpsFromLine.exit ? "Exit" : ""].filter(Boolean).join(" and ")} GPS: {fromLine}.
        </p>
      ) : null}
      <div className="col-span-4">
        <RoadFromGps draft={draft} setDraft={setDraft} route={road} onRoute={onRoad} lineRoad={lineRoad} />
      </div>
    </div>
  );
}

function RodsSection({ draft, set, setDraft }: { draft: HddSheetShot; set: (patch: Partial<HddSheetShot>) => void; setDraft: (update: (current: HddSheetShot) => HddSheetShot) => void }) {
  const [pasting, setPasting] = useState(false);
  const [importing, setImporting] = useState<ParsedHddShot[] | null>(null);
  const [reading, setReading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const rodLength = Number(draft.rodLengthMetres) || 3;
  const figures = shotFigures(profileRows(draft.rods, rodLength));
  const setRods = (rods: HddRod[]) => set({ rods });
  const update = (index: number, patch: Partial<HddRod>) => setRods(draft.rods.map((rod, at) => (at === index ? { ...rod, ...patch } : rod)));
  /** What is beside the pipe at a rod, as the sheet's plan: typed here, it is a landmark at the rod's distance. */
  const beside = (rod: HddRod, side: HddLandmark["side"]) => landmarkAtRod(draft.plan.landmarks, side, rod.distance, rodLength);
  /** More than one thing on a side at a rod: the rest are edited in the Plan tab. */
  const besideCount = (rod: HddRod, side: HddLandmark["side"]) =>
    draft.plan.landmarks.filter((item) => item.side === side && Math.abs(item.atMetres - rod.distance) <= rodLength / 2 + 1e-6).length;
  const setBeside = (rod: HddRod, side: HddLandmark["side"], patch: { label?: string; offsetMetres?: number | undefined }) =>
    setDraft((current) => {
      const landmarks = [...current.plan.landmarks];
      const existing = landmarkAtRod(landmarks, side, rod.distance, rodLength);
      if (existing) {
        const label = patch.label ?? existing.label;
        if (!label.trim() && patch.label !== undefined) return { ...current, plan: { ...current.plan, landmarks: landmarks.filter((item) => item !== existing) } };
        const next: HddLandmark = { ...existing, ...patch, label, kind: patch.label !== undefined ? guessLandmarkKind(label) : existing.kind };
        return { ...current, plan: { ...current.plan, landmarks: landmarks.map((item) => (item === existing ? next : item)) } };
      }
      const label = patch.label ?? "";
      if (!label.trim() && patch.offsetMetres == null) return current;
      landmarks.push({ id: newLandmarkId(), label, kind: guessLandmarkKind(label), side, atMetres: rod.distance, ...(patch.offsetMetres != null ? { offsetMetres: patch.offsetMetres } : {}) });
      return { ...current, plan: { ...current.plan, landmarks } };
    });
  const addRod = () => {
    const last = draft.rods.at(-1);
    const no = (last?.no ?? 0) + 1;
    setRods([...draft.rods, { no, distance: Math.round(((last?.distance ?? 0) + rodLength) * 100) / 100, angle: "", depth: last ? last.depth : 1 }]);
  };
  // Many rods at once: "3-150" (every 3 m up to 150 m), "50x3" (50 rods of 3 m), "+10" (10 more rods).
  const [many, setMany] = useState("");
  const [manyDepth, setManyDepth] = useState("");
  const planned = planRods(many, manyDepth, draft.rods, rodLength);
  const addMany = () => {
    if (!planned.rods.length) return;
    setRods([...draft.rods, ...planned.rods]);
    setMany("");
  };

  const readWorkbook = async (file: File) => {
    setReading(true);
    try {
      const shots = await mdpeApi.importWorkbook(file);
      if (shots.length === 1) {
        applyImport(shots[0]);
      } else {
        setImporting(shots);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't read the workbook");
    } finally {
      setReading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const applyImport = (parsed: ParsedHddShot) => {
    set({
      rods: parsed.rods,
      ...(parsed.date && !draft.date ? { date: parsed.date } : {}),
      ...(parsed.hddLengthMetres ? { params: { ...draft.params, drillingLength: parsed.hddLengthMetres } } : {}),
      ...(parsed.pipeSize && !draft.pipeSize ? { pipeSize: parsed.pipeSize } : {}),
    });
    setImporting(null);
    toast.success(`${parsed.rods.length} rods taken from ${parsed.sheetNames.join(" + ")}`);
    // Rows the sheet had without a depth: said, never dropped quietly.
    for (const message of [...(parsed.warnings ?? []), ...(parsed.notes ?? [])].filter((text) => /depth/i.test(text))) toast.warning(message);
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/40 p-3 text-center">
        <Figure label="Rods" value={String(draft.rods.length)} />
        <Figure label="Drilling length" value={`${metres(figures.drillingLength)} m`} />
        <Figure label="Max depth" value={figures.maxDepth == null ? "—" : `${metres(figures.maxDepth)} m`} />
      </div>
      {missingDepths(draft.rods) ? <p className="text-xs font-medium text-warning-foreground">{missingDepthText(missingDepths(draft.rods))}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setPasting(true)}>
          <ClipboardTextIcon /> Paste from Excel
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={reading} onClick={() => fileInput.current?.click()}>
          <FileArrowUpIcon /> {reading ? "Reading..." : "Import HDD workbook"}
        </Button>
        <input ref={fileInput} type="file" accept=".xlsx" className="hidden" onChange={(event) => event.target.files?.[0] && void readWorkbook(event.target.files[0])} />
      </div>

      <FormField label="Pipe along" helper="The edge of the road the pipe is laid along (Left: above the road on the PBG sheet, Right: below).">
        <Select value={draft.plan.pipeSide ?? "auto"} onValueChange={(value) => setDraft((current) => ({ ...current, plan: { ...current.plan, pipeSide: value === "left" || value === "right" ? value : undefined } }))}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">{usesShorterRule(draft.plan) ? "By the offsets (side with the shorter offsets)" : "By the offsets (side with the longer offsets)"}</SelectItem>
            <SelectItem value="left">Left side of the road</SelectItem>
            <SelectItem value="right">Right side of the road</SelectItem>
          </SelectContent>
        </Select>
        {usesShorterRule(draft.plan) && !draft.plan.pipeSide && offsetsAlmostEqual(draft.plan) ? (
          <p className="text-xs font-medium text-warning-foreground">Offsets are almost equal. Choose the pipe side.</p>
        ) : null}
      </FormField>

      <div className="overflow-hidden rounded-lg border border-border">
        <table className="w-full table-fixed text-sm">
          <colgroup>
            <col className="w-8" />
            <col className="w-16" />
            <col className="w-14" />
            <col className="w-16" />
            <col />
            <col className="w-14" />
            <col />
            <col className="w-14" />
            <col className="w-8" />
          </colgroup>
          <thead className="bg-muted/60 text-xs text-muted-foreground">
            <tr>
              <th className="px-2 py-1.5 text-left font-medium">No</th>
              <th className="px-1 py-1.5 text-left font-medium">Dist. (m)</th>
              <th className="px-1 py-1.5 text-left font-medium">Angle</th>
              <th className="px-1 py-1.5 text-left font-medium">Depth (m)</th>
              <th className="px-2 py-1.5 text-left font-medium" title="Beside the pipe on the left: printed above the pipe on the sheet">
                Left
              </th>
              <th className="px-2 py-1.5 text-left font-medium" title="Its distance from the pipe (m)">
                Offset
              </th>
              <th className="px-2 py-1.5 text-left font-medium" title="Beside the pipe on the right: printed below the pipe on the sheet">
                Right
              </th>
              <th className="px-2 py-1.5 text-left font-medium" title="Its distance from the pipe (m)">
                Offset
              </th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {draft.rods.map((rod, index) => (
              <tr key={index} className="border-t border-border">
                <td className="px-2 py-1 tabular-nums text-muted-foreground">{rod.no}</td>
                <td className="px-1 py-1">
                  <CellInput value={rod.distance} onChange={(value) => update(index, { distance: value })} />
                </td>
                <td className="px-1 py-1">
                  <Input className="h-7 px-2 tabular-nums" value={rod.angle} onChange={(event) => update(index, { angle: event.target.value })} />
                </td>
                <td className="px-1 py-1">
                  <DepthCellInput value={rod.depth} onChange={(value) => update(index, { depth: value })} />
                </td>
                {(["above", "below"] as const).map((side) => {
                  const landmark = beside(rod, side);
                  return (
                    <Fragment key={side}>
                      <td className="px-1 py-1">
                        <div className="relative">
                          <Input className="h-7 px-2" title={landmark?.label} value={landmark?.label ?? ""} placeholder="-" onChange={(event) => setBeside(rod, side, { label: event.target.value })} />
                          {besideCount(rod, side) > 1 ? (
                            <span className="absolute -top-1.5 right-1 rounded bg-primary px-1 text-[9px] font-semibold leading-3 text-primary-foreground" title="More at this rod on this side: see the Plan tab">
                              +{besideCount(rod, side) - 1}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-1 py-1">
                        {landmark?.kind === "road" ? null : <OptionalNumberInput className="h-7" value={landmark?.offsetMetres} onChange={(value) => setBeside(rod, side, { offsetMetres: value })} />}
                      </td>
                    </Fragment>
                  );
                })}
                <td className="px-1 py-1">
                  <Button type="button" size="icon-xs" variant="ghost" aria-label={`Remove rod ${rod.no}`} onClick={() => setRods(draft.rods.filter((_, at) => at !== index))}>
                    <TrashIcon />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!draft.rods.length ? <p className="p-4 text-center text-sm text-muted-foreground">No rods yet. Paste them from the drill sheet, or import the workbook.</p> : null}
      </div>
      <div className="flex flex-wrap items-start gap-2">
        <Button type="button" size="sm" variant="outline" onClick={addRod}>
          <PlusIcon /> Add rod
        </Button>
        <div className="flex min-w-0 flex-1 flex-wrap items-start gap-2 rounded-lg border border-dashed border-border p-2">
          <FormField label="Add rods" className="w-40">
            <Input className="px-2" value={many} placeholder="3-150 · 50x3 · +10" title='"3-150": a rod every 3 m up to 150 m · "50x3": 50 rods of 3 m · "+10": 10 more rods of the rod length' onChange={(event) => setMany(event.target.value)} onKeyDown={(event) => event.key === "Enter" && addMany()} />
          </FormField>
          <FormField label="Depth" className="w-36">
            <Input className="px-2" value={manyDepth} placeholder="1.2 or 1.2-1.5" title='Depth of the new rods: one value ("1.2"), or from - to ("1.2-1.5", spread evenly). Blank: the last rod&apos;s depth' onChange={(event) => setManyDepth(event.target.value)} onKeyDown={(event) => event.key === "Enter" && addMany()} />
          </FormField>
          <Button type="button" size="sm" disabled={!planned.rods.length} onClick={addMany}>
            <PlusIcon /> {planned.rods.length ? `Add ${planned.rods.length} rods` : "Add rods"}
          </Button>
          {many.trim() ? <span className={cn("basis-full text-xs", planned.error ? "text-destructive" : "text-muted-foreground")}>{planned.error ?? planned.summary}</span> : null}
        </div>
      </div>

      <PasteRodsDialog open={pasting} onOpenChange={setPasting} rodLength={rodLength} onApply={(rods) => setRods(rods)} />
      <Dialog open={Boolean(importing)} onOpenChange={(open) => !open && setImporting(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Which shot?</DialogTitle>
            <DialogDescription>The workbook has {importing?.length} shots. Pick the one for this shot; its rods replace the ones here.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[50vh] divide-y divide-border overflow-y-auto rounded-lg border border-border">
            {importing?.map((parsed, index) => (
              <button key={index} type="button" className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => applyImport(parsed)}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{parsed.sheetNames.join(" + ")}</span>
                  <span className="block truncate text-xs text-muted-foreground">{[parsed.date, parsed.pipeSize && `${parsed.pipeSize} mm`, parsed.location].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">{parsed.rods.length} rods</span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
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

/** A number cell that lets the user type freely ("1." on the way to "1.5") and keeps the last good number. */
/** A metres box that may be blank (blank = not set). */
function OptionalNumberInput({ value, placeholder, className, onChange }: { value: number | undefined; placeholder?: string; className?: string; onChange: (value: number | undefined) => void }) {
  const [text, setText] = useState(value == null ? "" : String(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(value == null ? "" : String(value));
  }
  return (
    <Input
      className={cn("h-8 px-2 tabular-nums", className)}
      inputMode="decimal"
      placeholder={placeholder}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        const parsed = Number(event.target.value);
        const next = event.target.value.trim() && Number.isFinite(parsed) ? Math.max(0, parsed) : undefined;
        setSeen(next);
        onChange(next);
      }}
    />
  );
}

function CellInput({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const [text, setText] = useState(String(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(String(value));
  }
  return (
    <Input
      className="h-7 px-2 tabular-nums"
      inputMode="decimal"
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        const parsed = Number(event.target.value);
        if (event.target.value.trim() && Number.isFinite(parsed)) {
          setSeen(parsed);
          onChange(parsed);
        }
      }}
    />
  );
}

/** A rod's depth: blank is allowed (no reading yet) and stays blank, never 0. */
function DepthCellInput({ value, onChange }: { value: number | null; onChange: (value: number | null) => void }) {
  const [text, setText] = useState(value == null ? "" : String(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setText(value == null ? "" : String(value));
  }
  return (
    <Input
      className="h-7 px-2 tabular-nums"
      inputMode="decimal"
      placeholder="—"
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        const parsed = Number(event.target.value);
        const next = !event.target.value.trim() ? null : Number.isFinite(parsed) ? parsed : seen;
        if (next !== seen) {
          setSeen(next);
          onChange(next);
        }
      }}
    />
  );
}

export const missingDepthText = (count: number) => `Depth is missing on ${count} rod${count === 1 ? "" : "s"}.`;

function PasteRodsDialog({ open, onOpenChange, rodLength, onApply }: { open: boolean; onOpenChange: (open: boolean) => void; rodLength: number; onApply: (rods: HddRod[]) => void }) {
  const [text, setText] = useState("");
  const rods = parseRodTable(text, rodLength);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Paste rods</DialogTitle>
          <DialogDescription>
            Copy the rod rows from Excel (Sl.No, Distance, Angle, Depth) and paste them here. Three columns (Distance, Angle, Depth), two (Distance, Depth) or only the depths work too.
          </DialogDescription>
        </DialogHeader>
        <FormField label="Rows from Excel">
          <Textarea rows={10} className="font-mono text-xs" placeholder={"1\t3\t-26\t1.00\n2\t6\t-14\t1.60\n..."} value={text} onChange={(event) => setText(event.target.value)} />
        </FormField>
        <p className="text-xs text-muted-foreground">{rods.length ? `${rods.length} rods read · last at ${rods.at(-1)?.distance} m, depth ${rods.at(-1)?.depth} m` : "Nothing read yet."}</p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!rods.length}
            onClick={() => {
              onApply(rods);
              setText("");
              onOpenChange(false);
            }}
          >
            Use these {rods.length || ""} rods
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The shot's part of the line's AS GRAPH: the length line printed over the job, the fittings on
 * this shot (for the bill of materials), and the line's AS GRAPH settings. Distances and names
 * come from the Shot & rods tab.
 */
function AsGraphSection({ draft, set, setDraft, asGraphHref }: { draft: HddSheetShot; set: (patch: Partial<HddSheetShot>) => void; setDraft: (update: (current: HddSheetShot) => HddSheetShot) => void; asGraphHref: string }) {
  return (
    <div className="space-y-5">
      <FormField label="Length line over the job">
        <Select value={draft.sheet.graphLabel ?? "ot"} onValueChange={(value) => value && set({ sheet: { ...draft.sheet, graphLabel: value as "ot" | "job" } })}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ot">O/T- 99.0M</SelectItem>
            <SelectItem value="job">JOB LENGTH-96.0</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
      <FittingsSection draft={draft} setDraft={setDraft} />
      <div className="space-y-1.5 rounded-lg border border-border bg-muted/40 p-3">
        <p className="text-xs text-muted-foreground">
          Offsets and names on the AS GRAPH come from the Shot & rods tab (Left: road centre to pipe, Right: pipe to property and what is there). The title block, warning mat, HDPE pipe and line pressure are set for the whole line.
        </p>
        <Link href={asGraphHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
          AS GRAPH settings
        </Link>
      </div>
    </div>
  );
}

/**
 * Fittings and marks along this shot (coupler, tee, saddle, valve, markers...) at their distance,
 * with the stock material they are: drawn on the AS GRAPH's pipe and counted in its bill of
 * materials. Kept as stations with a mark (older stations with readings stay as they are).
 */
function FittingsSection({ draft, setDraft }: { draft: HddSheetShot; setDraft: (update: (current: HddSheetShot) => HddSheetShot) => void }) {
  const stations = draft.plan.stations ?? [];
  const marked = stations.filter((station) => station.mark);
  const length = shotFigures(profileRows(draft.rods, Number(draft.rodLengthMetres) || 3)).drillingLength;
  const setStations = (next: HddStation[]) => setDraft((current) => ({ ...current, plan: { ...current.plan, stations: next } }));
  const update = (id: string, patch: Partial<HddStation>) => setStations(stations.map((station) => (station.id === id ? { ...station, ...patch } : station)));
  // MDPE stock materials a fitting can be: same kind ("coupler" -> couplers in stock).
  const mdpeStock = useMdpeMaterials().data ?? [];
  const stockFittings = (mark: HddStationMark | undefined) =>
    mdpeStock
      .filter((item) => (mark === "transition" ? /TRANSITION|\bTF\b/i.test(item.name) : mdpeSignature(item.name)?.split(":")[0] === mark))
      .map((item) => ({ value: item.id, label: item.name }));
  const add = () => {
    const last = marked.at(-1);
    setStations([...stations, { id: newLandmarkId(), atMetres: Math.min(length || 1000, Math.round((last?.atMetres ?? 0) * 10) / 10), mark: "coupler" }]);
  };
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-muted-foreground">Fittings on this shot</p>
      {marked.length ? (
        marked.map((station) => {
          const fitting = STATION_MARKS.find((mark) => mark.value === station.mark)?.fitting;
          return (
            <div key={station.id} className="space-y-1.5 rounded-lg border border-border p-2">
              <div className="flex items-end gap-1.5">
                <MiniField label="At (m)">
                  <CellInput value={station.atMetres} onChange={(value) => update(station.id, { atMetres: Math.max(0, value) })} />
                </MiniField>
                <MiniField label="Fitting / mark">
                  <Select value={station.mark ?? "coupler"} onValueChange={(value) => value && update(station.id, { mark: value as HddStationMark, materialId: undefined })}>
                    <SelectTrigger size="sm" className="w-[150px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATION_MARKS.map((mark) => (
                        <SelectItem key={mark.value} value={mark.value}>
                          {mark.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </MiniField>
                {fitting ? (
                  <MiniField label="Size">
                    <Input className="h-8 w-20 px-2" placeholder="63x32" value={station.markSize ?? ""} onChange={(event) => update(station.id, { markSize: event.target.value, materialId: undefined })} />
                  </MiniField>
                ) : null}
                <Button type="button" size="icon-xs" variant="ghost" className="mb-1 ml-auto" aria-label="Remove" onClick={() => setStations(stations.filter((item) => item.id !== station.id))}>
                  <TrashIcon />
                </Button>
              </div>
              {fitting ? (
                <SearchableSelect
                  className="h-8"
                  options={stockFittings(station.mark)}
                  value={station.materialId ?? ""}
                  placeholder="Stock material (sets the size)"
                  searchPlaceholder="Search MDPE stock..."
                  emptyMessage="No MDPE stock material of this kind. Add it in Inventory, or type the size."
                  onValueChange={(materialId) => {
                    const material = mdpeStock.find((item) => item.id === materialId);
                    const sizes = material ? (mdpeSignature(material.name) ?? "").split(":")[1] : undefined;
                    update(station.id, { materialId: materialId || undefined, ...(sizes ? { markSize: sizes } : {}) });
                  }}
                />
              ) : null}
            </div>
          );
        })
      ) : (
        <p className="text-xs text-muted-foreground">No fittings marked on this shot yet.</p>
      )}
      <Button type="button" size="sm" variant="outline" onClick={add}>
        <PlusIcon /> Add fitting
      </Button>
    </div>
  );
}

function MiniField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-0.5">
      <span className="block text-[10px] text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}


/**
 * The rods asked for in one go, after the last one: "3-150" (a rod every 3 m up to 150 m), "50x3" /
 * "50*3" (50 rods of 3 m), "+10" (10 more rods of the shot's rod length). Depth: one value, or
 * "from-to" spread evenly over them; blank = the last rod's depth.
 */
function planRods(text: string, depthText: string, rods: HddRod[], rodLength: number): { rods: HddRod[]; summary?: string; error?: string } {
  const value = text.replace(/\s+/g, "").toLowerCase();
  if (!value) return { rods: [] };
  const last = rods.at(-1);
  const start = last?.distance ?? 0;
  let step = rodLength;
  let count = 0;
  const upTo = value.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/);
  const times = value.match(/^(\d+)[x*](\d+(?:\.\d+)?)$/);
  const more = value.match(/^\+?(\d+)$/);
  if (upTo) {
    step = Number(upTo[1]);
    const end = Number(upTo[2]);
    if (!(step > 0) || end <= start) return { rods: [], error: `Up to ${end} m: the rods already reach ${start} m` };
    count = Math.ceil((end - start) / step - 1e-9);
  } else if (times) {
    count = Number(times[1]);
    step = Number(times[2]);
  } else if (more) count = Number(more[1]);
  else return { rods: [], error: 'Write it as "3-150", "50x3" or "+10"' };
  if (!(step > 0) || !(count > 0)) return { rods: [], error: "Nothing to add" };
  if (count > 500) return { rods: [], error: `${count} rods is too many at once (500 at most)` };
  const depthRange = depthText.replace(/\s+/g, "").match(/^(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))?$/);
  if (depthText.trim() && !depthRange) return { rods: [], error: 'Depth: one value ("1.2") or from - to ("1.2-1.5")' };
  // No depth typed: the last rod's (blank stays blank); no rods yet: 1.
  const from = depthRange ? Number(depthRange[1]) : last ? last.depth : 1;
  const to = depthRange?.[2] ? Number(depthRange[2]) : from;
  const end = upTo ? Number(upTo[2]) : Infinity;
  const round = (n: number) => Math.round(n * 100) / 100;
  const added: HddRod[] = Array.from({ length: count }, (_, index) => ({
    no: (last?.no ?? 0) + index + 1,
    distance: round(Math.min(start + step * (index + 1), end)),
    angle: "",
    depth: from == null || to == null ? null : round(count > 1 ? from + ((to - from) * index) / (count - 1) : from),
  }));
  const depth = from == null ? "blank" : `${from === to ? from : `${from} to ${to}`} m`;
  return { rods: added, summary: `${count} rods: ${added[0].distance} m to ${added.at(-1)!.distance} m, depth ${depth}` };
}

/**
 * The road between the pits from the map, for the sheet's "Road Layout (Map)" page: worked out by
 * itself 0.8 s after all four GPS values are right (not again while they stay the same), with a
 * "Redo" button and a switch for the page. Rods are made from it only when the rod table is empty
 * (depths left blank). The road's length is shown and checked against the drilled length, never used.
 */
function RoadFromGps({
  draft,
  setDraft,
  route,
  onRoute,
  lineRoad,
}: {
  draft: HddSheetShot;
  setDraft: (update: (current: HddSheetShot) => HddSheetShot) => void;
  route?: HddRoadRoute;
  onRoute: (route: HddRoadRoute) => void;
  lineRoad?: HddRoadRoute;
}) {
  const pits = pitsOf(draft);
  const on = draft.plan.showRoadPage !== false;
  const current = Boolean(route);
  const [state, setState] = useState<{ loading?: boolean; error?: string }>({});
  const [again, setAgain] = useState(0);
  const key = pits ? `${pits.entry.lat},${pits.entry.lng},${pits.exit.lat},${pits.exit.lng}` : "";
  const rodLength = Number(draft.rodLengthMetres) || 3;

  useEffect(() => {
    if (!pits || !on || (current && !again)) return;
    let live = true;
    const timer = setTimeout(() => {
      // Both pits on the line's road (within 20 m): the shot's road is that piece of it, no fetch.
      const piece = lineRoad ? shotRoadFromLine(lineRoad, pits, rodLength) : null;
      if (piece) {
        setState({});
        setAgain(0);
        onRoute(piece);
        return;
      }
      setState({ loading: true });
      fetchRoadRoute(pits.entry, pits.exit, rodLength)
        .then((next) => {
          if (!live) return;
          setState({});
          onRoute(next);
        })
        .catch((error: unknown) => live && setState({ error: error instanceof Error ? error.message : "Couldn't get the road" }))
        .finally(() => live && setAgain(0));
    }, 800);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the pits (as a key), the switch and Redo start it
  }, [key, on, again]);

  // The drilled length as the line's shot list shows it: where the last rod ends (not the typed shot length).
  const drilled = shotFigures(profileRows(draft.rods, rodLength)).drillingLength;
  // Side lanes on the road itself (as the page draws them): not the junctions at the pits.
  const lanes = route && current ? lanesOn(route, rodLength) : 0;
  const off = route && current && drilled > 0 ? Math.abs(route.length - drilled) > Math.max(drilled * 0.15, 10) : false;
  // Landmarks further along than the map's road ends: not drawn on it.
  const beyond = route ? draft.plan.landmarks.filter((landmark) => landmark.kind !== "road" && landmark.atMetres > route.length + 1e-6).length : 0;
  return (
    <div className="space-y-1.5 rounded-lg border border-dashed border-border p-2 text-xs">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 font-medium">
          <Checkbox checked={on} onCheckedChange={(checked) => setDraft((shot) => ({ ...shot, plan: { ...shot.plan, showRoadPage: checked === true ? undefined : false } }))} />
          Show map road <span className="font-normal text-muted-foreground">(preview only)</span>
        </label>
        {pits && on ? (
          <Button type="button" size="xs" variant="outline" disabled={state.loading} onClick={() => setAgain((n) => n + 1)}>
            Redo road
          </Button>
        ) : null}
        {route && current ? (
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={draft.rods.length > 0}
            title={draft.rods.length ? "Only into an empty rod table" : `A rod every ${rodLength} m to the road's end, depth blank`}
            onClick={() =>
              setDraft((shot) =>
                shot.rods.length
                  ? shot
                  : {
                      ...shot,
                      rods: Array.from({ length: Math.max(1, Math.ceil(route.length / rodLength - 1e-9)) }, (_, index) => ({
                        no: index + 1,
                        distance: Math.round(Math.min((index + 1) * rodLength, route.length) * 100) / 100,
                        angle: "",
                        depth: null,
                      })),
                    },
              )
            }
          >
            Make rods from road
          </Button>
        ) : null}
        <span className="text-muted-foreground">
          {!pits
            ? "Fill all four GPS values to draw the road from the map."
            : !on
              ? "Map road off."
              : state.loading
                ? "Getting the road..."
                : route && current
                  ? `Road ${metres(route.length)} m along the map · ${route.bends.length} bend${route.bends.length === 1 ? "" : "s"}${lanes ? ` · ${lanes} side lane${lanes === 1 ? "" : "s"}` : ""}`
                  : ""}
        </span>
      </div>
      {state.error ? <p className="text-destructive">{state.error}</p> : null}
      {beyond ? (
        <p className="font-medium text-warning-foreground">
          {beyond} landmark{beyond === 1 ? " is" : "s are"} beyond the exit pit on the map, so {beyond === 1 ? "it is" : "they are"} not drawn. Check GPS.
        </p>
      ) : null}
      {off ? (
        <p className="font-medium text-warning-foreground">
          Check GPS: the road on the map is {metres(route!.length)} m but the drilled length is {metres(drilled)} m.
        </p>
      ) : null}
    </div>
  );
}

const lanesOn = (route: NonNullable<HddSheetShot["plan"]["route"]>, rodLength: number) => {
  try {
    return planOfRoute(route, rodLength).junctions.length;
  } catch {
    return 0;
  }
};

/**
 * The exit pit from the line's road: the entry pit carried along the road by the shot's drilled
 * length (where its last rod ends; no rods yet: the typed shot length). Only while the exit is blank
 * or still the line's own guess, and the entry is on the line's road; otherwise null.
 */
function exitFromLine(lineRoad: HddRoadRoute | undefined, draft: HddSheetShot) {
  if (!lineRoad) return null;
  const exitBlank = !String(draft.exitLat ?? "").trim() && !String(draft.exitLng ?? "").trim();
  if (!exitBlank && !draft.plan.gpsFromLine?.exit) return null;
  const entry = pointOf(draft.entryLat, draft.entryLng);
  if (!entry) return null;
  const drilled = drilledLength(draft);
  if (!(drilled > 0)) return null;
  const at = placeOnRoad(lineRoad.points, entry);
  if (at.offRoad > ON_ROAD_METRES) return null;
  return pointAtChainage(lineRoad.points, at.chainage + drilled);
}

/** The length a shot drills along the line: where its last rod ends; no rods yet: the typed shot length. */
function drilledLength(shot: Pick<HddSheetShot, "rods" | "rodLengthMetres" | "params">) {
  return shotFigures(profileRows(shot.rods, Number(shot.rodLengthMetres) || 3)).drillingLength || Number(shot.params?.drillingLength) || 0;
}

/** "Update the next shots too?": the later shots whose "From line" pits would move with this one. */
function ChainDialog({ updates, onAnswer }: { updates: ChainUpdate[] | null; onAnswer: (alsoNext: boolean) => void }) {
  return (
    <Dialog open={Boolean(updates)} onOpenChange={(open) => !open && onAnswer(false)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Update the next shots too?</DialogTitle>
          <DialogDescription>This shot&apos;s exit pit moved. The GPS filled in from the line on these shots can move with it, so there is no gap or overlap. GPS someone typed is not changed.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-1 text-sm">
          {(updates ?? []).map((update) => (
            <li key={update.id}>
              Shot {update.shotNo}: {[update.entryMoved ? "entry" : "", update.exitMoved ? "exit" : ""].filter(Boolean).join(" and ")} move{update.entryMoved && update.exitMoved ? "" : "s"} {metres(update.metres, 0)} m along the road
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onAnswer(false)}>
            No, only this shot
          </Button>
          <Button type="button" onClick={() => onAnswer(true)}>
            Yes, update them
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

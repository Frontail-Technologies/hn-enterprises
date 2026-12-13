"use client";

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
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { useBreadcrumbLabel } from "@/components/layout/BreadcrumbLabelContext";
import { DatePicker } from "@/components/shared/DatePicker";
import { FormField } from "@/components/shared/FormField";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageLoading } from "@/components/shared/PageLoading";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useSidebar } from "@/components/ui/sidebar";
import { SheetZoom } from "@/features/drawing/SheetZoom";
import { A3_LANDSCAPE, A4_LANDSCAPE, downloadSheetPng, printSheet } from "@/features/drawing/sheet-export";
import { downloadSheetPdf } from "@/features/drawing/sheet-pdf";
import { useDraftHistory } from "@/features/drawing/useDraftHistory";
import { useProjectQuery } from "@/features/projects/hooks/useProjects";
import { mdpeSignature } from "@/features/customers/fittings/fittings";
import { useMdpeMaterials } from "@/features/customers/fittings/useFittingMaterials";
import { cn } from "@/lib/utils";
import { SHEET, defaultNotes, guessLandmarkKind, landmarkAtRod, metres, newLandmarkId, parseRodTable, profileRows, sheetTitle, shotFigures } from "./hdd";
import { HddSheet, type HddSheetShot } from "./HddSheet";
import { HddPbgSheet, PBG_WORK_VIEW, pbgSheetPages } from "./HddPbgSheet";
import { parseStations } from "./as-graph";
import { mdpeApi } from "./mdpe.api";
import { useHddShot, useSaveHddShot } from "./useMdpe";
import {
  LANDMARK_KINDS,
  MDPE_PIPE_SIZES,
  ROAD_KINDS,
  STATION_MARKS,
  type HddLandmark,
  type HddRod,
  type HddSheetFormat,
  type HddStation,
  type HddStationMark,
  type HddShotInput,
  type HddShotParams,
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
  return <ShotWorkspace key={shot.updatedAt} shot={shot} project={project} />;
}

const SECTIONS = [
  { id: "shot", label: "Shot" },
  { id: "rods", label: "Rods" },
  { id: "bore", label: "Bore" },
  { id: "plan", label: "Plan" },
  { id: "stations", label: "Stations" },
  { id: "sheet", label: "Sheet" },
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
  };
}

function ShotWorkspace({ shot, project }: { shot: HddShotWithLine; project?: ReturnType<typeof useProjectQuery>["data"] }) {
  const { draft, setDraft, undo, redo, reset, canUndo, canRedo } = useDraftHistory<HddSheetShot>(() => toDraft(shot));
  const [section, setSection] = useState<SectionId>("rods");
  const [busy, setBusy] = useState(false);
  const save = useSaveHddShot(shot.id);
  const sheetRef = useRef<SVGSVGElement>(null);
  // The sheet needs the width: the sidebar folds while the editor is open and comes back after.
  const sidebar = useSidebar();
  const sidebarWasOpen = useRef(sidebar.open);
  const setSidebarOpen = useEffectEvent((open: boolean) => sidebar.setOpen(open));
  useEffect(() => {
    const wasOpen = sidebarWasOpen.current;
    setSidebarOpen(false);
    return () => setSidebarOpen(wasOpen);
  }, []);
  /** The PBG sheet's pages (one SVG each). */
  const pageRefs = useRef<(SVGSVGElement | null)[]>([]);
  const pbg = draft.sheet.format !== "bore_plan";
  const pageCount = pbg ? pbgSheetPages(draft).length : 1;
  const paper = pbg ? A4_LANDSCAPE : A3_LANDSCAPE;
  /** The sheet's SVGs: the PBG pages, or the one A3 sheet. */
  const sheets = () => (pbg ? pageRefs.current.slice(0, pageCount).filter((svg): svg is SVGSVGElement => Boolean(svg)) : sheetRef.current ? [sheetRef.current] : []);
  const dirty = JSON.stringify(toInput(draft)) !== JSON.stringify(toInput(toDraft(shot)));
  const fileName = `HDD-${shot.line?.name ?? "line"}-shot-${draft.shotNo || shot.shotNo}`.replace(/[^\w.-]+/g, "_");
  const set = (patch: Partial<HddSheetShot>) => setDraft((current) => ({ ...current, ...patch }));
  const setParam = (key: keyof HddShotParams, value: string) => setDraft((current) => ({ ...current, params: { ...current.params, [key]: value } }));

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

  const withSheet = async (work: (svgs: SVGSVGElement[]) => Promise<void> | void) => {
    const svgs = sheets();
    if (!svgs.length) return;
    setBusy(true);
    try {
      await work(svgs);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make the file");
    } finally {
      setBusy(false);
    }
  };

  const actions = (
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
      <Button type="button" variant="outline" onClick={() => sheets().length && printSheet(sheets(), fileName, paper)}>
        <PrinterIcon /> Print
      </Button>
      {dirty ? (
        <Button type="button" variant="outline" disabled={save.isPending} onClick={() => reset(toDraft(shot))}>
          Discard
        </Button>
      ) : null}
      <Button type="button" disabled={!dirty || save.isPending} onClick={() => save.mutate(toInput(draft))}>
        {save.isPending ? "Saving..." : "Save"}
      </Button>
    </>
  );

  return (
    <div className="space-y-4">
      <PageHeader title={`HDD Shot ${draft.shotNo || shot.shotNo}`} eyebrow={[project?.name, shot.line?.name].filter(Boolean).join(" · ")} backHref={`/projects/${shot.projectId}/mdpe/${shot.lineId}`} actions={actions} />
      <div className={cn("grid h-[calc(100vh-190px)] min-h-[560px] overflow-hidden rounded-card border border-border bg-card shadow-card", section === "rods" ? "grid-cols-[640px_minmax(0,1fr)]" : "grid-cols-[460px_minmax(0,1fr)]")}>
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
            {section === "shot" ? <ShotSection draft={draft} set={set} /> : null}
            {section === "rods" ? <RodsSection draft={draft} set={set} setDraft={setDraft} /> : null}
            {section === "bore" ? <BoreSection draft={draft} setParam={setParam} /> : null}
            {section === "plan" ? <PlanSection draft={draft} setDraft={setDraft} /> : null}
            {section === "stations" ? <StationsSection draft={draft} setDraft={setDraft} /> : null}
            {section === "sheet" ? <SheetSection draft={draft} line={shot.line} set={set} /> : null}
          </div>
        </div>
        {pbg ? (
          <>
            {/* The working view: the graph and the plan, big. The full pages are drawn out of sight for PNG / PDF / print. */}
            <SheetZoom fit="width" sheetWidth={PBG_WORK_VIEW.width} sheetHeight={PBG_WORK_VIEW.height * pageCount + 24 * (pageCount - 1)} maxWidth={2000} className="h-full bg-muted/40">
              <div className="flex flex-col gap-6">
                {Array.from({ length: pageCount }, (_, index) => (
                  <HddPbgSheet key={index} shot={draft} line={shot.line} project={project} page={index} workOnly className="block h-auto w-full rounded-md bg-white shadow-card" />
                ))}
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

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3">{children}</div>;
}

function ShotSection({ draft, set }: { draft: HddSheetShot; set: (patch: Partial<HddSheetShot>) => void }) {
  return (
    <div className="space-y-4">
      <Grid>
        <FormField label="Shot no." required>
          <Input value={draft.shotNo} onChange={(event) => set({ shotNo: event.target.value })} />
        </FormField>
        <FormField label="Date">
          <DatePicker value={draft.date ?? ""} onChange={(date) => set({ date })} />
        </FormField>
        <FormField label="Pipe size">
          <Select value={draft.pipeSize ?? ""} onValueChange={(value) => set({ pipeSize: (value as MdpePipeSize) || null })}>
            <SelectTrigger className="w-full">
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
        </FormField>
        <FormField label="Rod length (m)">
          <Input type="number" inputMode="decimal" step="0.1" min="0.1" value={draft.rodLengthMetres} onChange={(event) => set({ rodLengthMetres: event.target.value })} />
        </FormField>
        <FormField label="Chainage from" helper='e.g. "12+671"'>
          <Input value={draft.chainageFrom ?? ""} onChange={(event) => set({ chainageFrom: event.target.value })} />
        </FormField>
        <FormField label="Chainage to">
          <Input value={draft.chainageTo ?? ""} onChange={(event) => set({ chainageTo: event.target.value })} />
        </FormField>
      </Grid>
      <p className="text-xs font-semibold text-muted-foreground">Entry / exit GPS (printed under the title)</p>
      <Grid>
        <FormField label="Entry latitude">
          <Input inputMode="decimal" value={draft.entryLat ?? ""} onChange={(event) => set({ entryLat: event.target.value })} />
        </FormField>
        <FormField label="Entry longitude">
          <Input inputMode="decimal" value={draft.entryLng ?? ""} onChange={(event) => set({ entryLng: event.target.value })} />
        </FormField>
        <FormField label="Exit latitude">
          <Input inputMode="decimal" value={draft.exitLat ?? ""} onChange={(event) => set({ exitLat: event.target.value })} />
        </FormField>
        <FormField label="Exit longitude">
          <Input inputMode="decimal" value={draft.exitLng ?? ""} onChange={(event) => set({ exitLng: event.target.value })} />
        </FormField>
      </Grid>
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
    setRods([...draft.rods, { no, distance: Math.round(((last?.distance ?? 0) + rodLength) * 100) / 100, angle: "", depth: last?.depth ?? 1 }]);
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
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/40 p-3 text-center">
        <Figure label="Rods" value={String(draft.rods.length)} />
        <Figure label="Drilling length" value={`${metres(figures.drillingLength)} m`} />
        <Figure label="Max depth" value={`${metres(figures.maxDepth)} m`} />
      </div>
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
            <SelectItem value="auto">By the offsets (side with the longer offsets)</SelectItem>
            <SelectItem value="left">Left side of the road</SelectItem>
            <SelectItem value="right">Right side of the road</SelectItem>
          </SelectContent>
        </Select>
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
                  <CellInput value={rod.depth} onChange={(value) => update(index, { depth: value })} />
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
      <Button type="button" size="sm" variant="outline" onClick={addRod}>
        <PlusIcon /> Add rod
      </Button>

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
        <Textarea rows={10} className="font-mono text-xs" placeholder={"1\t3\t-26\t1.00\n2\t6\t-14\t1.60\n..."} value={text} onChange={(event) => setText(event.target.value)} />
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

const BORE_FIELDS: { key: keyof HddShotParams; label: string; placeholder?: string }[] = [
  { key: "drillingLength", label: "HDD / drilling length (m)", placeholder: "where the last rod ends" },
  { key: "entryAngle", label: "Entry angle", placeholder: "e.g. 10°" },
  { key: "exitAngle", label: "Exit angle", placeholder: "e.g. 10°" },
  { key: "entryPitDepth", label: "Entry pit depth (m)" },
  { key: "exitPitDepth", label: "Exit pit depth (m)" },
  { key: "radiusOfCurvature", label: "Radius of curvature (m)" },
  { key: "horizontalLength", label: "Horizontal length (m)" },
  { key: "entryLeg", label: "Entry side length (m)", placeholder: "e.g. 10.80" },
  { key: "exitLeg", label: "Exit side length (m)", placeholder: "e.g. 10.89" },
  { key: "maxDepth", label: "Maximum depth / cover (m)", placeholder: "deepest reading" },
  { key: "entryCurveLength", label: "Entry bend length (m)", placeholder: "e.g. 31.26" },
  { key: "middleLength", label: "Straight length (m)", placeholder: "e.g. 148.80" },
  { key: "exitCurveLength", label: "Exit bend length (m)", placeholder: "e.g. 30.57" },
  { key: "curvedLength", label: "Curved length (m)" },
  { key: "rigCapacity", label: "HDD rig capacity", placeholder: "e.g. 32 Ton" },
  { key: "testPressure", label: "Pre & post test pressure", placeholder: "e.g. 6 kg/cm²" },
  { key: "reamingHole", label: "Reaming hole", placeholder: 'e.g. 6"' },
  { key: "carrierPipe", label: "Carrier pipe", placeholder: "Ø..MM MDPE PIPE" },
];

function BoreSection({ draft, setParam }: { draft: HddSheetShot; setParam: (key: keyof HddShotParams, value: string) => void }) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Printed in the sheet&apos;s DESCRIPTION table. As on the drill sheet: what is typed here is printed; a blank box prints &quot;-&quot; (drilling length: where the last rod ends).</p>
      <Grid>
        {BORE_FIELDS.map((field) => (
          <FormField key={field.key} label={field.label}>
            <Input value={draft.params[field.key] ?? ""} placeholder={field.placeholder} onChange={(event) => setParam(field.key, event.target.value)} />
          </FormField>
        ))}
      </Grid>
    </div>
  );
}

function PlanSection({ draft, setDraft }: { draft: HddSheetShot; setDraft: (update: (current: HddSheetShot) => HddSheetShot) => void }) {
  const plan = draft.plan;
  const length = shotFigures(profileRows(draft.rods, Number(draft.rodLengthMetres) || 3)).drillingLength;
  const setPlan = (patch: Partial<typeof plan>) => setDraft((current) => ({ ...current, plan: { ...current.plan, ...patch } }));
  const setLandmark = (id: string, patch: Partial<HddLandmark>) => setPlan({ landmarks: plan.landmarks.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  const addLandmark = () => {
    const last = plan.landmarks.at(-1);
    const at = Math.min(length || 0, Math.round(((last?.atMetres ?? -10) + 10) * 10) / 10);
    setPlan({ landmarks: [...plan.landmarks, { id: newLandmarkId(), label: "", kind: last?.kind ?? "house", side: last?.side ?? "above", atMetres: Math.max(0, at) }] });
  };

  return (
    <div className="space-y-4">
      <Grid>
        <FormField label="Road name">
          <Input value={plan.roadName ?? ""} placeholder="e.g. VIP Road" onChange={(event) => setPlan({ roadName: event.target.value })} />
        </FormField>
        <FormField label="Road type">
          <Select value={plan.roadKind ?? ""} onValueChange={(value) => setPlan({ roadKind: (value || undefined) as typeof plan.roadKind })}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Pick" />
            </SelectTrigger>
            <SelectContent>
              {ROAD_KINDS.map((kind) => (
                <SelectItem key={kind.value} value={kind.value}>
                  {kind.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </Grid>
      <div>
        <p className="mb-1 text-xs font-semibold text-muted-foreground">Beside the road (by distance from the entry pit{length ? `, 0 – ${metres(length)} m` : ""})</p>
        <div className="space-y-2">
          {plan.landmarks.map((landmark) => (
            <div key={landmark.id} className="space-y-1.5 rounded-lg border border-border p-2">
              <div className="grid grid-cols-[minmax(0,1fr)_150px] gap-1.5">
                <Input className="h-8" placeholder="Name (e.g. Mahaveer Medical)" value={landmark.label} onChange={(event) => setLandmark(landmark.id, { label: event.target.value })} />
                <Select value={landmark.kind} onValueChange={(value) => value && setLandmark(landmark.id, { kind: value as HddLandmark["kind"] })}>
                  <SelectTrigger size="sm" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LANDMARK_KINDS.map((kind) => (
                      <SelectItem key={kind.value} value={kind.value}>
                        {kind.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-[1fr_1fr_1fr] gap-1.5">
                <label className="flex items-center gap-1 text-xs text-muted-foreground">
                  at
                  <CellInput value={landmark.atMetres} onChange={(value) => setLandmark(landmark.id, { atMetres: Math.max(0, value) })} />m
                </label>
                {landmark.kind === "road" ? (
                  <span className="col-span-2 self-center text-[11px] text-muted-foreground">Crosses the pipe (a side road has no offset or depth)</span>
                ) : (
                  <>
                    <label className="flex items-center gap-1 text-xs text-muted-foreground" title="How far it is from the pipe; printed with the name, e.g. WALL 1.1">
                      offset
                      <OptionalNumberInput value={landmark.offsetMetres} onChange={(value) => setLandmark(landmark.id, { offsetMetres: value })} />m
                    </label>
                    <label className="flex items-center gap-1 text-xs text-muted-foreground" title="The pipe's depth noted here; printed on the pipe line">
                      depth
                      <Input className="h-8 px-2 tabular-nums" inputMode="decimal" value={landmark.depth ?? ""} onChange={(event) => setLandmark(landmark.id, { depth: event.target.value })} />m
                    </label>
                  </>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <Select value={landmark.side} onValueChange={(value) => value && setLandmark(landmark.id, { side: value as HddLandmark["side"] })}>
                  <SelectTrigger size="sm" className="w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="above">Above the pipe (sheet top)</SelectItem>
                    <SelectItem value="below">Below the pipe (sheet bottom)</SelectItem>
                  </SelectContent>
                </Select>
                <Button type="button" size="icon-xs" variant="ghost" className="ml-auto" aria-label="Remove" onClick={() => setPlan({ landmarks: plan.landmarks.filter((item) => item.id !== landmark.id) })}>
                  <TrashIcon />
                </Button>
              </div>
            </div>
          ))}
        </div>
        <Button type="button" size="sm" variant="outline" className="mt-2" onClick={addLandmark}>
          <PlusIcon /> Add house / wall / pole...
        </Button>
      </div>
      <FormField label="Pipe moves to the other edge of the road at (m)" helper="PBG sheet: blank when the pipe stays along one edge from entry to exit.">
        <OptionalNumberInput value={plan.crossAtMetres} className="h-9" onChange={(value) => setPlan({ crossAtMetres: value })} />
      </FormField>
      <div>
        <p className="mb-1 text-xs font-semibold text-muted-foreground">Road bends (blank: a straight road)</p>
        <p className="mb-2 text-[11px] text-muted-foreground">At a distance from the entry pit, how far the road is to the side (+ up on the sheet, - down), in metres.</p>
        <div className="space-y-1.5">
          {(plan.bends ?? []).map((bend) => (
            <div key={bend.id} className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground">at</span>
              <CellInput value={bend.atMetres} onChange={(value) => setPlan({ bends: (plan.bends ?? []).map((item) => (item.id === bend.id ? { ...item, atMetres: Math.max(0, value) } : item)) })} />
              <span className="text-xs text-muted-foreground">m, side</span>
              <CellInput value={bend.offsetMetres} onChange={(value) => setPlan({ bends: (plan.bends ?? []).map((item) => (item.id === bend.id ? { ...item, offsetMetres: value } : item)) })} />
              <span className="text-xs text-muted-foreground">m</span>
              <Button type="button" size="icon-xs" variant="ghost" aria-label="Remove bend" onClick={() => setPlan({ bends: (plan.bends ?? []).filter((item) => item.id !== bend.id) })}>
                <TrashIcon />
              </Button>
            </div>
          ))}
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-2"
          onClick={() => {
            const last = plan.bends?.at(-1);
            const at = Math.min(length || 0, Math.round(((last?.atMetres ?? -length / 4) + length / 4) * 10) / 10);
            setPlan({ bends: [...(plan.bends ?? []), { id: newLandmarkId(), atMetres: Math.max(0, at), offsetMetres: last ? 0 : 5 }] });
          }}
        >
          <PlusIcon /> Add bend
        </Button>
      </div>
    </div>
  );
}

/** As-built stations (about every 10 m) for the line's AS GRAPH. */
function StationsSection({ draft, setDraft }: { draft: HddSheetShot; setDraft: (update: (current: HddSheetShot) => HddSheetShot) => void }) {
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");
  const stations = draft.plan.stations ?? [];
  const length = shotFigures(profileRows(draft.rods, Number(draft.rodLengthMetres) || 3)).drillingLength;
  const setStations = (next: HddStation[]) => setDraft((current) => ({ ...current, plan: { ...current.plan, stations: next } }));
  const update = (id: string, patch: Partial<HddStation>) => setStations(stations.map((station) => (station.id === id ? { ...station, ...patch } : station)));
  const parsed = parseStations(text, newLandmarkId);
  // MDPE stock materials a fitting mark can be: same kind ("coupler" mark -> couplers in stock).
  const mdpeStock = useMdpeMaterials().data ?? [];
  const stockFittings = (mark: HddStationMark | undefined) =>
    mdpeStock
      .filter((item) => (mark === "transition" ? /TRANSITION|\bTF\b/i.test(item.name) : mdpeSignature(item.name)?.split(":")[0] === mark))
      .map((item) => ({ value: item.id, label: item.name }));
  const add = () => {
    const last = stations.at(-1);
    setStations([...stations, { id: newLandmarkId(), atMetres: Math.min(length || 1000, Math.round(((last?.atMetres ?? -10) + 10) * 10) / 10) }]);
  };
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        The site&apos;s as-built readings along this shot (about every 10 m) for the line&apos;s AS GRAPH: pipe from the road centre, depth, pipe to the property line, what is there, and any fitting or mark. Printed as written.
      </p>
      <Button type="button" size="sm" variant="outline" onClick={() => setPasting(true)}>
        <ClipboardTextIcon /> Paste from Excel
      </Button>
      <div className="space-y-2">
        {stations.map((station) => (
          <div key={station.id} className="space-y-1.5 rounded-lg border border-border p-2">
            <div className="grid grid-cols-4 gap-1.5">
              <MiniField label="At (m)">
                <CellInput value={station.atMetres} onChange={(value) => update(station.id, { atMetres: Math.max(0, value) })} />
              </MiniField>
              <MiniField label="From centre">
                <Input className="h-7 px-2" value={station.centreOffset ?? ""} onChange={(event) => update(station.id, { centreOffset: event.target.value })} />
              </MiniField>
              <MiniField label="Depth">
                <Input className="h-7 px-2" value={station.depth ?? ""} onChange={(event) => update(station.id, { depth: event.target.value })} />
              </MiniField>
              <MiniField label="To property">
                <Input className="h-7 px-2" value={station.propertyOffset ?? ""} onChange={(event) => update(station.id, { propertyOffset: event.target.value })} />
              </MiniField>
            </div>
            <div className="flex items-center gap-1.5">
              <Input className="h-8 min-w-0 flex-1" placeholder="What is there (shop, H.No...)" value={station.label ?? ""} onChange={(event) => update(station.id, { label: event.target.value })} />
              <Select value={station.mark ?? "none"} onValueChange={(value) => update(station.id, { mark: !value || value === "none" ? undefined : (value as HddStationMark), materialId: undefined })}>
                <SelectTrigger size="sm" className="w-[132px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No mark</SelectItem>
                  {STATION_MARKS.map((mark) => (
                    <SelectItem key={mark.value} value={mark.value}>
                      {mark.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {STATION_MARKS.find((mark) => mark.value === station.mark)?.fitting ? (
                <Input className="h-8 w-20 px-2" placeholder="Size" value={station.markSize ?? ""} onChange={(event) => update(station.id, { markSize: event.target.value, materialId: undefined })} />
              ) : null}
              <Button type="button" size="icon-xs" variant="ghost" aria-label="Remove station" onClick={() => setStations(stations.filter((item) => item.id !== station.id))}>
                <TrashIcon />
              </Button>
            </div>
            {STATION_MARKS.find((mark) => mark.value === station.mark)?.fitting ? (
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
        ))}
      </div>
      <Button type="button" size="sm" variant="outline" onClick={add}>
        <PlusIcon /> Add station
      </Button>

      <Dialog open={pasting} onOpenChange={setPasting}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Paste stations</DialogTitle>
            <DialogDescription>One station per row: At (m), From centre, Depth, To property, Name. They replace the stations here.</DialogDescription>
          </DialogHeader>
          <Textarea rows={10} className="font-mono text-xs" placeholder={"0\t3.5\t1.2\t7.9\tH.NO-52\n10\t3.6\t1.2\t7.9\tParamount Green"} value={text} onChange={(event) => setText(event.target.value)} />
          <p className="text-xs text-muted-foreground">{parsed.length ? `${parsed.length} stations read` : "Nothing read yet."}</p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPasting(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!parsed.length}
              onClick={() => {
                setStations(parsed);
                setText("");
                setPasting(false);
              }}
            >
              Use these {parsed.length || ""} stations
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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

function SheetSection({ draft, line, set }: { draft: HddSheetShot; line: HddShotWithLine["line"]; set: (patch: Partial<HddSheetShot>) => void }) {
  const sheet = draft.sheet;
  const setSheet = (patch: Partial<typeof sheet>) => set({ sheet: { ...sheet, ...patch } });
  const autoTitle = sheetTitle({ ...draft, sheet: {} }, line).join("\n");
  const size = draft.pipeSize || line?.pipeSize;
  return (
    <div className="space-y-4">
      <Grid>
        <FormField label="Sheet format">
          <Select value={sheet.format ?? "pbg"} onValueChange={(value) => value && setSheet({ format: value as HddSheetFormat })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pbg">PBG depth graph (A4, as the Excel sheet)</SelectItem>
              <SelectItem value="bore_plan">A3 bore plan drawing</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Report no." helper="e.g. HDD/PKG/HN/09">
          <Input value={sheet.reportNo ?? ""} onChange={(event) => setSheet({ reportNo: event.target.value })} />
        </FormField>
        <FormField label="AS GRAPH length line">
          <Select value={sheet.graphLabel ?? "ot"} onValueChange={(value) => value && setSheet({ graphLabel: value as "ot" | "job" })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ot">O/T- 99.0M</SelectItem>
              <SelectItem value="job">JOB LENGTH-96.0</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Machine name">
          <Input value={draft.params.machineName ?? ""} placeholder="DRILLTO" onChange={(event) => set({ params: { ...draft.params, machineName: event.target.value } })} />
        </FormField>
      </Grid>
      {(sheet.format ?? "pbg") === "pbg" ? <p className="text-xs text-muted-foreground">The PBG sheet prints the client, consultant, contractor and logos from the project, the LOA no. and site from the line, and 50 rods per page.</p> : null}
      <Grid>
        <FormField label="Drawing">
          <Select value={sheet.stage ?? "proposed"} onValueChange={(value) => value && setSheet({ stage: value as "proposed" | "as_built" })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="proposed">Proposed drawing</SelectItem>
              <SelectItem value="as_built">As-built drawing</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Profile scale">
          <Select value={sheet.profileScale ?? "2"} onValueChange={(value) => value && setSheet({ profileScale: value as NonNullable<typeof sheet.profileScale> })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Vertical 1 : 1 (true)</SelectItem>
              <SelectItem value="2">Vertical 2 : 1 (as the drawing)</SelectItem>
              <SelectItem value="5">Vertical 5 : 1</SelectItem>
              <SelectItem value="10">Vertical 10 : 1</SelectItem>
              <SelectItem value="fit">Fill the space (not to scale)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Crossing">
          <Select value={sheet.crossing ?? "parallel"} onValueChange={(value) => value && setSheet({ crossing: value as "parallel" | "across" })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="parallel">Along the road (parallel)</SelectItem>
              <SelectItem value="across">Across the road</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </Grid>
      <FormField label="Title" helper="One line per row. Leave blank for the title made from the line and shot.">
        <Textarea rows={4} value={sheet.title ?? ""} placeholder={autoTitle} onChange={(event) => setSheet({ title: event.target.value })} />
      </FormField>
      <Grid>
        <FormField label="Drawing no.">
          <Input value={sheet.drawingNo ?? ""} onChange={(event) => setSheet({ drawingNo: event.target.value })} />
        </FormField>
        <FormField label="Rev">
          <Input value={sheet.rev ?? ""} placeholder="00" onChange={(event) => setSheet({ rev: event.target.value })} />
        </FormField>
        <FormField label="Sheet">
          <Input value={sheet.sheetNo ?? ""} placeholder="1 OF 1" onChange={(event) => setSheet({ sheetNo: event.target.value })} />
        </FormField>
        <FormField label="Scale">
          <Input value={sheet.scale ?? ""} placeholder="NTS" onChange={(event) => setSheet({ scale: event.target.value })} />
        </FormField>
      </Grid>
      <FormField label="Notes" helper="One note per line. Leave blank for the usual notes.">
        <Textarea rows={6} value={(sheet.notes ?? []).join("\n")} placeholder={defaultNotes(size).join("\n")} onChange={(event) => setSheet({ notes: event.target.value.split("\n") })} />
      </FormField>
    </div>
  );
}

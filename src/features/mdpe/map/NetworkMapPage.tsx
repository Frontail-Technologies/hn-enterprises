"use client";

import { useFoldedSidebar } from "@/components/layout/useFoldedSidebar";
import { lineRoute, routeFromPits } from "./line-route";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowCounterClockwiseIcon, ArrowSquareOutIcon, DownloadSimpleIcon, FilePdfIcon, MapTrifoldIcon, PathIcon, PencilSimpleLineIcon, TrashIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FormField } from "@/components/shared/FormField";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { A3_LANDSCAPE } from "@/features/drawing/sheet-export";
import { downloadSheetPdf } from "@/features/drawing/sheet-pdf";
import { BASE_LAYERS, type BaseLayer } from "@/features/map/components/BaseMap";
import { useProjectsQuery } from "@/features/projects/hooks/useProjects";
import { cn } from "@/lib/utils";
import { orderShots } from "../as-graph";
import { NETWORK_COLOURS, networkColour } from "../colours";
import { distanceToPath, pathMetres, type LatLng } from "../geo";
import { mdpeApi } from "../mdpe.api";
import { MDPE_PIPE_SIZES, type MdpeLine, type MdpePipeSize } from "../types";
import { useMdpeLines } from "../useMdpe";
import { ImportKmlDialog } from "./ImportKmlDialog";
import { linesToKml } from "./kml";
import { MarkDialog, MarkRow, MarkToolbar, useMapMarks } from "./MapMarks";
import { MARK_TOOLS } from "./marks";
import type { ProjectMarker } from "@/features/client-billing/types";
import { NetworkMapSheet, SHEET_CREDIT, loadSheetTiles, type SheetBackground, type SheetTile } from "./NetworkMapSheet";

const NetworkMapCanvas = dynamic(() => import("./NetworkMapCanvas").then((module) => module.NetworkMapCanvas), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center">
      <LoadingSpinner />
    </div>
  ),
});

const LAST_PROJECT = "hn:mdpe:project";
const routeOf = (line: MdpeLine) => line.graph?.route?.points ?? [];
const layerOf = (line: MdpeLine) => line.area?.trim() || line.graph?.route?.layer || "Other lines";

type Mode = { kind: "new" } | { kind: "edit"; lineId: string } | null;

/**
 * MDPE → Network Map: the project's lines on the map in their size colours (as the client's Google
 * My Maps), grouped in layers with a list to show / hide them; import from My Maps (KML / KMZ),
 * draw or edit a line's route, route from the HDD shots' GPS, download as PDF or KML.
 */
export function NetworkMapPage() {
  // The map needs the width: the sidebar folds here and comes back on leaving.
  useFoldedSidebar();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { data: projects = [], isLoading: projectsLoading } = useProjectsQuery();
  const fromUrl = searchParams.get("project");
  useEffect(() => {
    if (fromUrl || !projects.length) return;
    const last = window.localStorage.getItem(LAST_PROJECT);
    router.replace(`/mdpe/map?project=${(projects.find((project) => project.id === last) ?? projects[0]).id}`);
  }, [fromUrl, projects, router]);
  const project = projects.find((item) => item.id === fromUrl);
  const projectId = project?.id ?? "";
  const { data: lines = [], isLoading } = useMdpeLines(projectId);

  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focus, setFocus] = useState<LatLng[] | null>(null);
  /** Marks hidden by their own tick in the left panel. */
  const [hiddenMarks, setHiddenMarks] = useState<Set<string>>(new Set());
  const [baseLayer, setBaseLayer] = useState<BaseLayer>("names");
  const [importing, setImporting] = useState(false);
  const [mode, setMode] = useState<Mode>(null);
  const [draft, setDraft] = useState<LatLng[] | null>(null);
  /** The route's earlier versions while drawing / editing it (Undo goes back one). */
  const [draftHistory, setDraftHistory] = useState<LatLng[][]>([]);
  const changeDraft = (next: LatLng[]) => {
    setDraftHistory((history) => [...history.slice(-99), draft ?? []]);
    setDraft(next);
  };
  const undoDraft = () => {
    const previous = draftHistory.at(-1);
    if (!previous) return;
    setDraftHistory((history) => history.slice(0, -1));
    setDraft(previous);
  };
  const [finishing, setFinishing] = useState(false);
  const [busy, setBusy] = useState(false);
  const sheetRef = useRef<SVGSVGElement>(null);
  const [sheetTiles, setSheetTiles] = useState<{ tiles: SheetTile[]; credit?: string }>({ tiles: [] });
  const marks = useMapMarks(projectId, lines);
  const editingMark = marks.marks.find((mark) => mark.id === marks.editingId) ?? null;
  // Ctrl+Z: while drawing a route, undo its last change; else undo the last mark placed / moved.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z" || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      event.preventDefault();
      if (mode) undoDraft();
      else if (marks.canUndo) void marks.undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  // Esc stops placing a mark.
  useEffect(() => {
    if (!marks.placing) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && marks.setPlacing(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [marks]);

  const layers = useMemo(() => {
    const groups = new Map<string, MdpeLine[]>();
    for (const line of lines) groups.set(layerOf(line), [...(groups.get(layerOf(line)) ?? []), line]);
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [lines]);
  const visible = lines.filter((line) => !hidden.has(line.id));
  // Marks go with their line (hidden with it); marks off the lines are listed on their own.
  const shownMarks = marks.marks.filter((mark) => !hiddenMarks.has(mark.id) && (!mark.lineId || !hidden.has(mark.lineId)));
  const showMark = (id: string, shown: boolean) =>
    setHiddenMarks((current) => {
      const next = new Set(current);
      if (shown) next.delete(id);
      else next.add(id);
      return next;
    });
  const marksByLine = new Map<string, ProjectMarker[]>();
  for (const mark of marks.marks) if (mark.lineId && lines.some((line) => line.id === mark.lineId)) marksByLine.set(mark.lineId, [...(marksByLine.get(mark.lineId) ?? []), mark]);
  // A mark off the lines goes in the layer (area) of the nearest line.
  const looseByLayer = new Map<string, ProjectMarker[]>();
  for (const mark of marks.marks) {
    if (mark.lineId && lines.some((line) => line.id === mark.lineId)) continue;
    const point: LatLng | null = mark.latitude && mark.longitude ? [Number(mark.latitude), Number(mark.longitude)] : null;
    const nearest = point
      ? lines
          .map((line) => ({ line, metres: lineRoute(line).length > 1 ? distanceToPath(point, lineRoute(line)) : Infinity }))
          .sort((a, b) => a.metres - b.metres)[0]?.line
      : undefined;
    const layer = nearest ? layerOf(nearest) : (layers[0]?.[0] ?? "");
    looseByLayer.set(layer, [...(looseByLayer.get(layer) ?? []), mark]);
  }
  const openMark = (mark: ProjectMarker) => {
    if (mark.latitude && mark.longitude) setFocus([[Number(mark.latitude), Number(mark.longitude)]]);
    marks.setEditingId(mark.id);
  };
  const selected = lines.find((line) => line.id === selectedId) ?? null;
  const routed = lines.filter((line) => lineRoute(line).length > 1).length;

  const choose = (id: string) => {
    window.localStorage.setItem(LAST_PROJECT, id);
    setSelectedId(null);
    router.replace(`/mdpe/map?project=${id}`);
  };
  const toggle = (ids: string[], show: boolean) =>
    setHidden((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (show) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  const select = (line: MdpeLine) => {
    setSelectedId(line.id);
    const points = routeOf(line).length > 1 ? routeOf(line) : (line.pits ?? []).flatMap((pit) => [pit.entry, pit.exit].filter((point): point is LatLng => Boolean(point)));
    if (points.length) setFocus([...points]);
  };
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["mdpe-lines", projectId] });

  const saveRoute = async (lineId: string, points: LatLng[], source: "drawn" | "shots") => {
    await mdpeApi.updateLine(lineId, { graph: { route: { points, source } } } as never);
    await refresh();
  };
  const finish = () => {
    if (!draft || draft.length < 2) {
      toast.error("Click at least two points on the map");
      return;
    }
    if (mode?.kind === "edit") {
      void saveRoute(mode.lineId, draft, "drawn")
        .then(() => toast.success("Route saved"))
        .catch((error: Error) => toast.error(error.message));
      setMode(null);
      setDraft(null);
    } else setFinishing(true);
  };
  const routeFromShots = async (line: MdpeLine) => {
    setBusy(true);
    try {
      const full = await mdpeApi.line(line.id);
      const points: LatLng[] = [];
      for (const shot of orderShots(full.shots)) {
        for (const [lat, lng] of [
          [shot.entryLat, shot.entryLng],
          [shot.exitLat, shot.exitLng],
        ]) {
          const point: LatLng = [Number(lat), Number(lng)];
          if (lat == null || lng == null || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) continue;
          // A pit shared by two shots (exit of one = entry of the next) goes in once.
          if (!points.some((seen) => seen[0] === point[0] && seen[1] === point[1])) points.push(point);
        }
      }
      if (points.length < 2) throw new Error("The shots need entry / exit GPS (Shot tab) for a route");
      await saveRoute(line.id, points, "shots");
      toast.success("Route set to the HDD shots' path");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make the route");
    } finally {
      setBusy(false);
    }
  };
  const downloadKml = () => {
    const blob = new Blob([linesToKml(`${project?.name ?? "MDPE"} network`, lines)], { type: "application/vnd.google-earth.kml+xml" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(project?.name ?? "mdpe").replace(/[^\w.-]+/g, "_")}-network.kml`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const downloadPdf = async () => {
    if (!sheetRef.current) return;
    setBusy(true);
    try {
      // The map behind the network: satellite when the map shows satellite, else streets.
      const background: SheetBackground = baseLayer === "satellite" ? "satellite" : "streets";
      const tiles = await loadSheetTiles(visible, shownMarks, background);
      flushSync(() => setSheetTiles({ tiles, credit: SHEET_CREDIT[background] }));
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (!sheetRef.current) return;
      await downloadSheetPdf(sheetRef.current, `${(project?.name ?? "mdpe").replace(/[^\w.-]+/g, "_")}-network-map.pdf`, A3_LANDSCAPE);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Network Map"
        eyebrow="MDPE"
        iconName="projects"
        backHref={projectId ? `/mdpe?project=${projectId}` : "/mdpe"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-64">
              <SearchableSelect
                options={projects.map((item) => ({ value: item.id, label: item.name }))}
                value={projectId}
                onValueChange={(id) => id && choose(id)}
                placeholder={projectsLoading ? "Loading projects..." : "Select project"}
                searchPlaceholder="Search project..."
              />
            </div>
            <Button type="button" variant="outline" disabled={!projectId} onClick={() => setImporting(true)}>
              <UploadSimpleIcon /> Import from My Maps
            </Button>
            <Button type="button" variant="outline" disabled={!routed} onClick={downloadKml}>
              <DownloadSimpleIcon /> KML
            </Button>
            <Button type="button" variant="outline" disabled={!routed || busy} onClick={() => void downloadPdf()}>
              <FilePdfIcon /> PDF
            </Button>
            <Button
              type="button"
              disabled={!projectId || Boolean(mode)}
              onClick={() => {
                setMode({ kind: "new" });
                setDraft([]);
                setDraftHistory([]);
                setSelectedId(null);
              }}
            >
              <PencilSimpleLineIcon /> Draw line
            </Button>
          </div>
        }
      />

      <div className="grid h-[calc(100vh-190px)] min-h-[560px] grid-cols-[320px_minmax(0,1fr)] overflow-hidden rounded-card border border-border bg-card shadow-card">
        <aside className="flex min-h-0 flex-col overflow-y-auto border-r border-border">
          <div className="space-y-2 border-b border-border p-3">
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {(Object.keys(NETWORK_COLOURS) as MdpePipeSize[]).map((size) => (
                <span key={size} className="inline-flex items-center gap-1.5 text-xs font-medium">
                  <span className="h-1.5 w-5 rounded-full" style={{ background: NETWORK_COLOURS[size] }} />
                  {size} MM
                </span>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {lines.length} lines · {routed} on the map
            </p>
          </div>
          <div className="flex-1">
            {isLoading ? (
              <p className="p-3 text-sm text-muted-foreground">Loading...</p>
            ) : !lines.length ? (
              <p className="p-3 text-sm text-muted-foreground">No MDPE lines yet. Import the client&apos;s My Maps or draw a line.</p>
            ) : (
              layers.map(([layer, items]) => {
                const allShown = items.every((line) => !hidden.has(line.id));
                return (
                  <div key={layer} className="border-b border-border/70 py-1">
                    <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm font-semibold">
                      <Checkbox checked={allShown} onCheckedChange={(value) => toggle(items.map((line) => line.id), Boolean(value))} />
                      {layer}
                      <span className="ml-auto text-xs font-normal text-muted-foreground">{items.length}</span>
                    </label>
                    {/* Marks in this area that aren't on a line. */}
                    {(looseByLayer.get(layer) ?? []).map((mark) => (
                      <MarkRow key={mark.id} mark={mark} selected={mark.id === marks.editingId} shown={!hiddenMarks.has(mark.id)} onShownChange={(shown) => showMark(mark.id, shown)} onOpen={openMark} indent="pl-7" />
                    ))}
                    {items.map((line) => {
                      const metres = pathMetres(lineRoute(line));
                      return (
                        <div key={line.id}>
                          <div className={cn("flex items-center gap-2 py-1 pr-3 pl-7 text-sm hover:bg-muted/60", line.id === selectedId && "bg-primary-soft")}>
                          <Checkbox checked={!hidden.has(line.id)} onCheckedChange={(value) => toggle([line.id], Boolean(value))} aria-label={line.name} />
                          <span className="h-1.5 w-4 shrink-0 rounded-full" style={{ background: networkColour(line.pipeSize) }} />
                          <button type="button" className="min-w-0 flex-1 truncate text-left" onClick={() => select(line)} title={line.name}>
                            {line.name}
                          </button>
                          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{metres ? `${Math.round(metres)} m${routeFromPits(line) ? " · shots" : ""}` : "no route"}</span>
                          </div>
                          {/* Its marks, one row each (as in My Maps). */}
                          {(marksByLine.get(line.id) ?? []).map((mark) => (
                            <MarkRow key={mark.id} mark={mark} selected={mark.id === marks.editingId} shown={!hiddenMarks.has(mark.id) && !hidden.has(line.id)} onShownChange={(shown) => showMark(mark.id, shown)} onOpen={openMark} />
                          ))}
                        </div>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
          {selected ? (
            <div className="space-y-2 border-t border-border p-3 text-sm">
              <p className="font-semibold">
                <span className="mr-2 inline-block h-1.5 w-5 rounded-full align-middle" style={{ background: networkColour(selected.pipeSize) }} />
                {selected.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {[selected.pipeSize ? `${selected.pipeSize} mm` : "size not set", routeOf(selected).length > 1 ? `${Math.round(pathMetres(routeOf(selected)))} m on the map` : "no route", selected.totalLengthMetres ? `line length ${selected.totalLengthMetres} m` : "", `${selected.shotCount ?? 0} shots`].filter(Boolean).join(" · ")}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="outline" render={<Link href={`/projects/${selected.projectId}/mdpe/${selected.id}`} />} nativeButton={false}>
                  <ArrowSquareOutIcon /> Open line
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={Boolean(mode)}
                  onClick={() => {
                    setMode({ kind: "edit", lineId: selected.id });
                    // Editing a line shown from its shots starts from that path.
                    setDraft([...lineRoute(selected)]);
                    setDraftHistory([]);
                  }}
                >
                  <PencilSimpleLineIcon /> {routeOf(selected).length ? "Edit route" : "Draw route"}
                </Button>
                {/* The map already follows the shots when there's no route; this puts a drawn route back to the shots' path. */}
                {selected.shotCount && routeOf(selected).length > 1 ? (
                  <Button size="sm" variant="outline" disabled={busy} title="Replace the drawn route with the path through the HDD shots' pits" onClick={() => void routeFromShots(selected)}>
                    <PathIcon /> Reset to shots
                  </Button>
                ) : null}
                {routeOf(selected).length ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void saveRoute(selected.id, [], "drawn")
                        .then(() => toast.success("Route removed"))
                        .catch((error: Error) => toast.error(error.message))
                    }
                  >
                    <TrashIcon className="text-destructive" /> Remove route
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
        </aside>

        <div className="relative isolate min-h-0">
          {projectId ? (
            <NetworkMapCanvas
              lines={visible}
              selectedId={selectedId}
              onSelect={(id) => {
                const line = lines.find((item) => item.id === id);
                if (line) select(line);
              }}
              baseLayer={baseLayer}
              fitKey={`${projectId}-${lines.length}-${routed}`}
              focus={focus}
              draft={draft}
              drawing={Boolean(mode)}
              onDraftChange={changeDraft}
              onFinish={finish}
              marks={shownMarks}
              placing={Boolean(marks.placing)}
              selectedMarkId={marks.editingId}
              onPlace={(point) => void marks.place(point)}
              onMarkClick={(id) => marks.setEditingId(id)}
              onMarkMove={(id, point) => void marks.move(id, point)}
            />
          ) : (
            <div className="grid h-full place-items-center text-sm text-muted-foreground">
              <MapTrifoldIcon size={28} />
            </div>
          )}
          {projectId ? (
            <MarkToolbar
              state={marks}
              disabled={Boolean(mode)}
              drawingLine={mode?.kind === "new"}
              onDrawLine={() => {
                setMode({ kind: "new" });
                setDraft([]);
                setDraftHistory([]);
                setSelectedId(null);
              }}
            />
          ) : null}
          {marks.placing ? (
            <div className="absolute top-3 left-1/2 z-[500] -translate-x-1/2 rounded-md bg-foreground/85 px-3 py-1.5 text-xs text-white shadow-card">
              Click on the map to place the {marks.placing.kind === "valve" && marks.placing.size ? `${marks.placing.size}mm ball valve` : (MARK_TOOLS.find((tool) => tool.kind === marks.placing?.kind)?.label ?? "mark").toLowerCase()} · Esc to stop
            </div>
          ) : null}
          <div className="absolute top-3 right-3 z-[500] flex overflow-hidden rounded-md bg-card text-xs shadow-floating">
            {BASE_LAYERS.map((layer) => (
              <button key={layer.id} type="button" className={cn("px-2.5 py-1.5", baseLayer === layer.id ? "bg-primary text-white" : "hover:bg-muted")} onClick={() => setBaseLayer(layer.id)}>
                {layer.label}
              </button>
            ))}
          </div>
          {mode ? (
            <div className="absolute bottom-6 left-1/2 z-[500] flex -translate-x-1/2 items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm shadow-floating">
              <span className="text-muted-foreground">
                {mode.kind === "edit" ? "Edit the route: " : "Draw a line: "}click to extend it at the nearer end, drag a + to add a bend, drag a point to move it, right-click to remove · {draft?.length ?? 0} points
                {draft && draft.length > 1 ? ` · ${Math.round(pathMetres(draft))} m` : ""}
              </span>
              <Button size="sm" variant="outline" disabled={!draftHistory.length} onClick={undoDraft} title="Undo (Ctrl+Z)">
                <ArrowCounterClockwiseIcon /> Undo
              </Button>
              <Button size="sm" variant="outline" onClick={() => (setMode(null), setDraft(null))}>
                Cancel
              </Button>
              <Button size="sm" disabled={!draft || draft.length < 2} onClick={finish}>
                Finish
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      {/* The print sheet (hidden), drawn from the coordinates. */}
      <div className="pointer-events-none fixed -left-[10000px] top-0 w-[1587px]" aria-hidden>
        <NetworkMapSheet svgRef={sheetRef} title={`MDPE NETWORK MAP${project ? ` - ${project.name.toUpperCase()}` : ""}`} subtitle={[project?.client, project?.city].filter(Boolean).join(" · ")} lines={visible} marks={shownMarks} tiles={sheetTiles.tiles} credit={sheetTiles.credit} />
      </div>

      {projectId ? <ImportKmlDialog projectId={projectId} lines={lines} open={importing} onOpenChange={setImporting} /> : null}
      {finishing && draft ? (
        <NewLineDialog
          lines={lines}
          layers={layers.map(([layer]) => layer)}
          points={draft}
          onCancel={() => setFinishing(false)}
          onSave={async (target) => {
            try {
              if (target.lineId) await saveRoute(target.lineId, draft, "drawn");
              else {
                await mdpeApi.createLine(projectId, { name: target.name, pipeSize: target.size, area: target.layer || undefined, graph: { route: { points: draft, source: "drawn" } } });
                await refresh();
              }
              toast.success("Line saved");
              setFinishing(false);
              setMode(null);
              setDraft(null);
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Couldn't save the line");
            }
          }}
        />
      ) : null}
      {editingMark ? <MarkDialog key={editingMark.id} mark={editingMark} lines={lines} onClose={() => marks.setEditingId(null)} onSaved={marks.refresh} /> : null}
    </div>
  );
}

/** After drawing: a new line (name, size, layer) or the route of an existing line. */
function NewLineDialog({
  lines,
  layers,
  points,
  onCancel,
  onSave,
}: {
  lines: MdpeLine[];
  layers: string[];
  points: LatLng[];
  onCancel: () => void;
  onSave: (target: { lineId?: string; name: string; size: MdpePipeSize | ""; layer: string }) => Promise<void>;
}) {
  const [lineId, setLineId] = useState("");
  const [name, setName] = useState("");
  const [size, setSize] = useState<MdpePipeSize | "">("");
  const [layer, setLayer] = useState(layers[0] ?? "");
  const [saving, setSaving] = useState(false);
  const ready = lineId || name.trim();
  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Save the line</DialogTitle>
          <DialogDescription>{`${points.length} points, ${Math.round(pathMetres(points))} m. Give it to an existing MDPE line or make a new one.`}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <FormField label="Existing line (its route)">
            <SearchableSelect options={[{ value: "", label: "New line" }, ...lines.map((line) => ({ value: line.id, label: line.name }))]} value={lineId} onValueChange={(value) => setLineId(String(value ?? ""))} placeholder="New line" searchPlaceholder="Search line..." />
          </FormField>
          {!lineId ? (
            <>
              <FormField label="Name" required>
                <Input className="h-9" value={name} placeholder="e.g. ADRANI PATH" onChange={(event) => setName(event.target.value)} />
              </FormField>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Pipe size">
                  <Select value={size || "none"} onValueChange={(value) => setSize(value === "none" ? "" : (value as MdpePipeSize))}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Not set</SelectItem>
                      {MDPE_PIPE_SIZES.map((item) => (
                        <SelectItem key={item} value={item}>
                          {item} mm
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField label="Layer / area">
                  <Input className="h-9" value={layer} list="network-layers" onChange={(event) => setLayer(event.target.value)} />
                  <datalist id="network-layers">
                    {layers.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </FormField>
              </div>
            </>
          ) : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Back to the map
          </Button>
          <Button
            type="button"
            disabled={!ready || saving}
            onClick={() => {
              setSaving(true);
              void onSave({ lineId: lineId || undefined, name: name.trim(), size, layer: layer.trim() }).finally(() => setSaving(false));
            }}
          >
            {saving ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasGcMaterial, StockFromDrawing, type StockFromDrawingHandle } from "@/features/customers/isometric/StockFromDrawing";
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ArrowRightIcon,
  ArrowsOutCardinalIcon,
  CopyIcon,
  CursorIcon,
  HouseLineIcon,
  ImageIcon,
  LineSegmentIcon,
  ListBulletsIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
  PathIcon,
  TextTIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { useBreadcrumbLabel } from "@/components/layout/BreadcrumbLabelContext";
import { FormField } from "@/components/shared/FormField";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageLoading } from "@/components/shared/PageLoading";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDrawingRegistry } from "@/features/customers/isometric/drawing-registry-hooks";
import type { UploadedSymbol } from "@/features/customers/isometric/drawing-registry";
import type { Customer } from "@/features/customers/types/customer.types";
import { useProjectQuery } from "@/features/projects/hooks/useProjects";
import { apiRequest } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useDraftHistory } from "@/features/drawing/useDraftHistory";
import { useReportBatches, useSaveReportBatch } from "../hooks/useReportBatches";
import { customersApi } from "@/features/customers/api/customers.api";
import { customerLane, resolveBatchReportData, type ReportBatchRecord } from "../layout/resolve";
import { GC_DRAWING_KIND, fetchBatchCustomers, gcDrawingOf, reportBatchesApi } from "../services/report-templates.service";
import {
  LABEL_SIZE,
  SIZE_COLOUR,
  SKETCH_BOX,
  autoObjects,
  moveObject,
  newObjectId,
  objectBounds,
  objectsToShapes,
  HOUSE_RATIO,
  sketchArea,
  textOf,
  type LaneSketch,
  type LaneSketchView,
  type PipeSizeKey,
  type Point,
  type SketchObject,
} from "./lane-sketch";
import { LaneSketchSvg } from "./LaneSketchSvg";

type Tool = "select" | "pipe" | "line" | "arrow" | "text" | "house" | "tf" | "legend" | "image";

const TOOLS: { value: Tool; label: string; icon: typeof CursorIcon; hint: string }[] = [
  { value: "select", label: "Select", icon: CursorIcon, hint: "Click to pick, drag to move; drag a corner to resize, a dot to bend. Keys: V select, P pipe, L line, Del removes" },
  { value: "pipe", label: "Pipe", icon: PathIcon, hint: "Click the bends (start on the main pipe for a branch); double-click, Enter or right-click to finish" },
  { value: "line", label: "Line", icon: LineSegmentIcon, hint: "Click the bends; double-click, Enter or right-click to finish" },
  { value: "arrow", label: "Arrow", icon: ArrowRightIcon, hint: "Press where it starts, let go at the head" },
  { value: "text", label: "Text", icon: TextTIcon, hint: "Click where the words go" },
  { value: "house", label: "House", icon: HouseLineIcon, hint: "Click where the house goes, then pick its customer" },
  { value: "tf", label: "TF", icon: ArrowsOutCardinalIcon, hint: "Click where the TF note goes" },
  { value: "legend", label: "Legend", icon: ListBulletsIcon, hint: "Click where the pipe-size legend goes" },
  { value: "image", label: "Symbol", icon: ImageIcon, hint: "Pick a symbol below, then click where it goes" },
];

/** Shortest distance from a point to the segment a-b. */
function segmentDistance(point: Point, a: Point, b: Point) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length)) : 0;
  return Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dy));
}

const PIPE_SIZES: PipeSizeKey[] = ["20", "32", "63", "90", "125"];
const SNAP = 2;
/** The client's GC sheet cells behind the sketch: 48 columns across, rows of 6 pt (wide, short). */
const SHEET_CELL = { w: SKETCH_BOX.width / 48, h: 8 };
/**
 * The editor's paper: room around the report's sketch box to draw bigger; the print scales the whole
 * drawing down to fit the report (like the isometric drawing). Sketch units.
 */
const EDIT_AREA = { x: -SKETCH_BOX.width * 0.15, y: -SKETCH_BOX.height * 0.4, w: SKETCH_BOX.width * 1.3, h: SKETCH_BOX.height * 1.8 };
const snap = (value: number) => Math.round(value / SNAP) * SNAP;

/** `/projects/[id]/reports/[batchId]/sketch`: the GC report's lane sketch, drawn by hand over the automatic one. */
export function LaneSketchEditorPage({ projectId, batchId }: { projectId: string; batchId: string }) {
  const batchQuery = useQuery({ queryKey: ["report-batch", batchId], queryFn: () => reportBatchesApi.get(batchId) });
  const batch = batchQuery.data;
  const customersQuery = useQuery({
    queryKey: ["report-batch-customers", batchId, batch?.customerIds.join(",")],
    queryFn: () => fetchBatchCustomers(batch?.customerIds ?? []),
    enabled: Boolean(batch),
  });
  const { data: project } = useProjectQuery(projectId);
  useBreadcrumbLabel(projectId, project?.name);
  useBreadcrumbLabel(batchId, batch?.name);
  useDrawingRegistry();

  if (batchQuery.isLoading || customersQuery.isLoading) return <PageLoading />;
  if (!batch || !customersQuery.data) return <p className="p-4 text-sm text-destructive">Unable to load this report.</p>;
  return <Workspace key={batch.updatedAt} batch={batch} customers={customersQuery.data} project={project} title="Lane sketch" backHref={`/projects/${batch.projectId}?tab=reports`} />;
}

/**
 * `/customers/[id]/gc-drawing`: the customer's GC drawing (the sketch on their GC report), drawn by
 * hand over the automatic one. Kept as a hidden one-customer batch (kind gc_drawing); made on first save.
 */
export function GcDrawingEditorPage({ customerId }: { customerId: string }) {
  const customerQuery = useQuery({ queryKey: ["customer", customerId, "gc-drawing"], queryFn: () => customersApi.get(customerId) });
  const customer = customerQuery.data;
  const projectId = customer?.projectId ?? "";
  const { data: project } = useProjectQuery(projectId);
  const batches = useReportBatches(projectId);
  useBreadcrumbLabel(customerId, customer?.customerConnection.customerName);
  useDrawingRegistry();

  // Out here, as on the isometric page: a save re-keys the workspace, and the question comes right after it.
  const stock = useRef<StockFromDrawingHandle>(null);
  const { user } = useAuth();
  const isAdmin = user?.role === "admin" || user?.role === "super_admin";

  if (customerQuery.isLoading || batches.isLoading) return <PageLoading />;
  if (!customer) return <p className="p-4 text-sm text-destructive">Unable to load this customer.</p>;
  const stored = gcDrawingOf(batches.data, customer.id);
  const batch: ReportBatchRecord = stored ?? {
    id: "",
    projectId,
    templateId: "gc-report",
    kind: GC_DRAWING_KIND,
    name: customerLane(customer),
    customerIds: [customer.id],
    inputs: {},
    createdAt: "",
    updatedAt: "new",
  };
  return (
    <>
      <Workspace
        key={batch.updatedAt}
        batch={{ ...batch, name: customerLane(customer) }}
        customers={[customer]}
        project={project}
        title="GC Drawing"
        backHref={`/customers/${customer.id}/edit?tab=gc`}
        onSaved={() => hasGcMaterial(customer) && stock.current?.start(true)}
      />
      {isAdmin ? <StockFromDrawing hideButton handle={stock} steps={customer.isometricDrawing?.steps ?? []} customer={customer} /> : null}
    </>
  );
}

/** What the editor opens on: the drawing made by hand (also when it was taken off the report), else the automatic one. */
const start = (saved: LaneSketch, view: LaneSketchView) => ((saved.mode === "edited" || saved.mode === "none") && saved.objects?.length ? saved.objects : autoObjects(view));

function Workspace({
  batch,
  customers,
  project,
  title,
  backHref,
  onSaved,
}: {
  batch: ReportBatchRecord;
  customers: Customer[];
  project?: ReturnType<typeof useProjectQuery>["data"];
  title: string;
  backHref: string;
  /** After a save (a customer's GC drawing: asks about the stock, as the isometric drawing does). */
  onSaved?: () => void;
}) {
  const saved = useMemo(() => (batch.inputs?.laneSketch as LaneSketch | undefined) ?? {}, [batch.inputs]);
  // The report's data as it prints, with the automatic layout (the customers, names, lengths, TF).
  const view: LaneSketchView = useMemo(() => {
    const data = resolveBatchReportData({ name: batch.name, inputs: { ...batch.inputs, laneSketch: { ...saved, mode: "auto", objects: undefined } } }, customers, project);
    return data.laneSketch ?? { houses: [], flow: "both", laneName: batch.name, pipeSize: "" };
  }, [batch.inputs, batch.name, customers, project, saved]);
  const { draft, setDraft, undo, redo, reset, canUndo, canRedo } = useDraftHistory<SketchObject[]>(() => (start(saved, view)));
  const objects = draft;
  const save = useSaveReportBatch(batch.projectId);
  const queryClient = useQueryClient();
  const [tool, setTool] = useState<Tool>("select");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [drawing, setDrawing] = useState<Point[]>([]);
  const [ghost, setGhost] = useState<Point | null>(null);
  const [arrowStart, setArrowStart] = useState<Point | null>(null);
  const [symbolId, setSymbolId] = useState("");
  const [redrawing, setRedrawing] = useState(false);
  /** Right-click menu: the object and where it opens (in the drawing's box, px). */
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const drag = useRef<{ kind: "move" | "vertex" | "resize"; id: string; index?: number; last: Point } | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const symbols = useQuery({ queryKey: ["drawing-symbols"], queryFn: () => apiRequest<UploadedSymbol[]>("/drawing-symbols"), staleTime: 5 * 60_000 }).data ?? [];
  const dirty = JSON.stringify(objects) !== JSON.stringify(saved.mode === "edited" ? saved.objects : null);
  const selected = objects.find((object) => object.id === selectedId) ?? null;
  const shapes = useMemo(() => objectsToShapes(objects, view, EDIT_AREA.w, EDIT_AREA.h, EDIT_AREA), [objects, view]);
  const printArea = sketchArea(objects, view);
  const byId = new Map(customers.map((customer) => [customer.id, customer]));
  const customerName = (id: string) => byId.get(id)?.customerConnection.customerName || byId.get(id)?.customerConnection.trBpNo || "Customer";
  const housed = new Set(objects.flatMap((object) => (object.kind === "house" && object.customerId ? [object.customerId] : [])));

  const update = (id: string, patch: Partial<SketchObject>) => setDraft((current) => current.map((object) => (object.id === id ? ({ ...object, ...patch } as SketchObject) : object)));
  const add = (object: SketchObject) => {
    setDraft((current) => [...current, object]);
    setSelectedId(object.id);
  };
  const remove = (id: string) => {
    setDraft((current) => current.filter((object) => object.id !== id));
    setSelectedId(null);
  };
  const duplicate = (id: string) => {
    const object = objects.find((item) => item.id === id);
    if (object) add({ ...moveObject(object, 10, 10), id: newObjectId() });
  };  const menuObject = menu ? objects.find((object) => object.id === menu.id) ?? null : null;
  const menuRun = (action: () => void) => () => {
    action();
    setMenu(null);
  };
  // The menu closes on Esc or a click anywhere else.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const onDown = (event: globalThis.PointerEvent) => {
      if (!(event.target as HTMLElement | null)?.closest("[data-sketch-menu]")) close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown, true);
    };
  }, [menu]);


  /** Pointer position in sketch units. */
  const local = (event: ReactPointerEvent<SVGSVGElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [snap(EDIT_AREA.x + ((event.clientX - rect.left) / rect.width) * EDIT_AREA.w), snap(EDIT_AREA.y + ((event.clientY - rect.top) / rect.height) * EDIT_AREA.h)];
  };
  /** What is under the pointer: pipes, lines and arrows by their strokes (not their whole box), the rest by box. */
  const hit = (point: Point) => [...objects].reverse().find((object) => {
    const strokes = object.kind === "pipe" || object.kind === "line" ? object.points : object.kind === "arrow" ? [object.from, object.to] : null;
    if (strokes) return strokes.slice(1).some((end, at) => segmentDistance(point, strokes[at], end) <= 4);
    const box = objectBounds(object, view);
    return point[0] >= box.x && point[0] <= box.x + box.w && point[1] >= box.y && point[1] <= box.y + box.h;
  });
  const vertices = (object: SketchObject): Point[] => (object.kind === "pipe" || object.kind === "line" ? object.points : object.kind === "arrow" ? [object.from, object.to] : []);
  const near = (a: Point, b: Point, within = 5) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= within;

  const finishDrawing = () => {
    if (drawing.length >= 2) add(tool === "pipe" ? { id: newObjectId(), kind: "pipe", points: drawing, size: "20" } : { id: newObjectId(), kind: "line", points: drawing, width: 1 });
    setDrawing([]);
    // Back to Select after each pipe / line, like the other tools (no need to click Select).
    setTool("select");
  };
  /** Drop the current tool: keeps a pipe / line run of two or more points, back to Select. */
  const leaveTool = () => {
    if (drawing.length >= 2) finishDrawing();
    setDrawing([]);
    setArrowStart(null);
    setTool("select");
  };

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const point = local(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    // As in the isometric editor: with any tool, a click on something already drawn picks it (and drags it).
    // Pipe / line tools still start on a pipe or line (a service pipe begins on the main pipe).
    if (tool !== "select" && !drawing.length && !arrowStart) {
      const target = hit(point);
      if (target && !((tool === "pipe" || tool === "line") && (target.kind === "pipe" || target.kind === "line"))) {
        setSelectedId(target.id);
        drag.current = { kind: "move", id: target.id, last: point };
        return;
      }
    }
    switch (tool) {
      case "select": {
        if (selected) {
          const box = objectBounds(selected, view);
          if ((selected.kind === "house" || selected.kind === "image") && near(point, [box.x + box.w, box.y + box.h], 6)) {
            drag.current = { kind: "resize", id: selected.id, last: point };
            return;
          }
          const index = vertices(selected).findIndex((vertex) => near(point, vertex));
          if (index >= 0) {
            drag.current = { kind: "vertex", id: selected.id, index, last: point };
            return;
          }
        }
        const target = hit(point);
        setSelectedId(target?.id ?? null);
        if (target) drag.current = { kind: "move", id: target.id, last: point };
        return;
      }
      case "pipe":
      case "line":
        // A double-click, or a click on the last point again, finishes the run.
        if (event.detail >= 2 || (drawing.length >= 2 && near(drawing.at(-1)!, point, 3))) {
          finishDrawing();
          return;
        }
        setDrawing((current) => (current.length && near(current.at(-1)!, point, 0.5) ? current : [...current, point]));
        return;
      case "arrow":
        setArrowStart(point);
        return;
      case "text":
        add({ id: newObjectId(), kind: "text", x: point[0], y: point[1], text: "TEXT", size: LABEL_SIZE, anchor: "middle" });
        setTool("select");
        return;
      case "tf":
        add({ id: newObjectId(), kind: "text", x: point[0], y: point[1], text: "1 TF", size: LABEL_SIZE * 0.95, anchor: "middle" });
        setTool("select");
        return;
      case "house":
        add({ id: newObjectId(), kind: "house", x: point[0] - 55, y: point[1] - 44, w: 110 });
        setTool("select");
        return;
      case "legend":
        add({ id: newObjectId(), kind: "legend", x: point[0], y: point[1] });
        setTool("select");
        return;
      case "image":
        if (!symbolId) {
          toast.error("Pick a symbol first (in the panel)");
          return;
        }
        add({ id: newObjectId(), kind: "image", x: point[0] - 30, y: point[1] - 30, w: 60, h: 60, symbolId });
        setTool("select");
        return;
    }
  };

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const point = local(event);
    setGhost(point);
    const current = drag.current;
    if (!current) return;
    const dx = point[0] - current.last[0];
    const dy = point[1] - current.last[1];
    if (!dx && !dy) return;
    current.last = point;
    setDraft((items) =>
      items.map((object) => {
        if (object.id !== current.id) return object;
        if (current.kind === "move") return moveObject(object, dx, dy);
        if (current.kind === "resize") {
          // Free stretch: width and height each follow the corner.
          if (object.kind === "house") return { ...object, w: Math.max(20, object.w + dx), h: Math.max(16, (object.h ?? object.w * HOUSE_RATIO) + dy) };
          if (object.kind === "image") return { ...object, w: Math.max(10, object.w + dx), h: Math.max(10, object.h + dy) };
          return object;
        }
        const index = current.index ?? 0;
        if (object.kind === "pipe" || object.kind === "line") return { ...object, points: object.points.map((vertex, at) => (at === index ? point : vertex)) };
        if (object.kind === "arrow") return index === 0 ? { ...object, from: point } : { ...object, to: point };
        return object;
      }),
    );
  };

  const onPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    drag.current = null;
    if (tool === "arrow" && arrowStart) {
      const point = local(event);
      if (!near(point, arrowStart, 4)) add({ id: newObjectId(), kind: "arrow", from: arrowStart, to: point });
      setArrowStart(null);
      setTool("select");
    }
  };

  // Keys: Delete, Ctrl+Z / Y, Ctrl+D, Enter finishes a pipe / line, Esc cancels.
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName)) return;
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if ((event.ctrlKey || event.metaKey) && key === "y") {
        event.preventDefault();
        redo();
      } else if ((event.ctrlKey || event.metaKey) && key === "d" && selectedId) {
        event.preventDefault();
        duplicate(selectedId);
      } else if ((event.key === "Delete" || event.key === "Backspace") && selectedId) remove(selectedId);
      else if (event.key === "Enter" && drawing.length) finishDrawing();
      else if (!event.ctrlKey && !event.metaKey && !event.altKey && (key === "v" || key === "p" || key === "l")) {
        // Keys as in the isometric editor: V select, P pipe, L line.
        leaveTool();
        if (key !== "v") setTool(key === "p" ? "pipe" : "line");
      }
      else if (event.key === "Escape") {
        // Esc first puts the tool down (keeping a run of 2+ points), then clears the selection.
        if (tool !== "select") leaveTool();
        else setSelectedId(null);
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  });

  const submit = async () => {
    const laneSketch: LaneSketch = { ...saved, mode: "edited", objects };
    const stored = await save.mutateAsync({ id: batch.id || undefined, templateId: batch.templateId, kind: batch.kind, name: batch.name, customerIds: batch.customerIds, inputs: { ...batch.inputs, laneSketch } });
    // The page re-keys on the saved report, so what was saved is now the baseline.
    queryClient.setQueryData(["report-batch", batch.id], stored);
    toast.success("Sketch saved");
    onSaved?.();
  };

  const box = selected ? objectBounds(selected, view) : null;
  return (
    <div className="space-y-4">
      <PageHeader
        title={title}
        eyebrow={[project?.name, batch.name].filter(Boolean).join(" · ")}
        backHref={backHref}
        actions={
          <>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
              <ArrowCounterClockwiseIcon />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo}>
              <ArrowClockwiseIcon />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom((value) => Math.max(1, value - 0.5))}>
              <MagnifyingGlassMinusIcon />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom((value) => Math.min(3, value + 0.5))}>
              <MagnifyingGlassPlusIcon />
            </Button>
            {dirty ? (
              <Button type="button" variant="outline" disabled={save.isPending} onClick={() => reset(start(saved, view))}>
                Discard
              </Button>
            ) : null}
            <Button type="button" disabled={(!dirty && saved.mode !== "none") || save.isPending} onClick={() => void submit().catch(() => undefined)}>
              {save.isPending ? "Saving..." : "Save"}
            </Button>
          </>
        }
      />
      <div className="grid h-[calc(100vh-190px)] min-h-[560px] grid-cols-[340px_minmax(0,1fr)] overflow-hidden rounded-card border border-border bg-card shadow-card">
        <div className="min-h-0 space-y-4 overflow-y-auto border-r border-border p-4">
          <div>
            <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Tools</p>
            <div className="grid grid-cols-3 gap-1.5">
              {TOOLS.map((item) => (
                <Button
                  key={item.value}
                  type="button"
                  size="sm"
                  variant={tool === item.value ? "default" : "outline"}
                  title={item.hint}
                  onClick={() => {
                    // Leaving the pipe / line tool keeps a run of two or more points.
                    if (drawing.length >= 2) finishDrawing();
                    else setDrawing([]);
                    setArrowStart(null);
                    setTool(item.value);
                  }}
                >
                  <item.icon /> {item.label}
                </Button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground">{TOOLS.find((item) => item.value === tool)?.hint}
              {tool !== "select" ? ". Click anything already drawn to pick it; right-click the empty sheet or Esc puts the tool down." : ""}
            </p>
            {drawing.length >= 2 ? (
              <Button type="button" size="xs" variant="outline" className="mt-1.5" onClick={finishDrawing}>
                Finish this {tool === "pipe" ? "pipe" : "line"} ({drawing.length} points)
              </Button>
            ) : null}
          </div>

          {tool === "image" ? (
            <FormField label="Symbol" helper="Pictures uploaded under Inventory > Drawing symbols.">
              <SearchableSelect options={symbols.map((symbol) => ({ value: symbol.id, label: symbol.name }))} value={symbolId} placeholder="Pick a symbol..." onValueChange={setSymbolId} />
            </FormField>
          ) : null}

          {selected ? (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold capitalize">{selected.kind === "image" ? "Symbol" : selected.kind}</p>
                <div className="flex gap-1">
                  <Button type="button" size="icon-xs" variant="ghost" aria-label="Duplicate" title="Duplicate (Ctrl+D)" onClick={() => duplicate(selected.id)}>
                    <CopyIcon />
                  </Button>
                  <Button type="button" size="icon-xs" variant="ghost" aria-label="Delete" title="Delete" onClick={() => remove(selected.id)}>
                    <TrashIcon className="text-destructive" />
                  </Button>
                </div>
              </div>
              {selected.kind === "house" ? (
                <>
                  <FormField label="Customer">
                    <Select value={selected.customerId ?? "none"} onValueChange={(value) => update(selected.id, { customerId: value === "none" ? undefined : String(value) } as Partial<SketchObject>)}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No customer</SelectItem>
                        {customers.map((customer) => (
                          <SelectItem key={customer.id} value={customer.id}>
                            {customerName(customer.id)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormField>
                  <div className="grid grid-cols-2 gap-2">
                    <FormField label="Width">
                      <Input type="number" className="h-8" value={Math.round(selected.w)} onChange={(event) => update(selected.id, { w: Math.max(20, Number(event.target.value) || 20) } as Partial<SketchObject>)} />
                    </FormField>
                    <FormField label="Height">
                      <Input type="number" className="h-8" value={Math.round(selected.h ?? selected.w * HOUSE_RATIO)} onChange={(event) => update(selected.id, { h: Math.max(16, Number(event.target.value) || 16) } as Partial<SketchObject>)} />
                    </FormField>
                  </div>
                </>
              ) : null}
              {selected.kind === "pipe" ? (
                <FormField label="Pipe size (its colour)">
                  <Select value={selected.size || "none"} onValueChange={(value) => update(selected.id, { size: value === "none" ? "" : (value as PipeSizeKey) } as Partial<SketchObject>)}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Not known (black)</SelectItem>
                      {PIPE_SIZES.map((size) => (
                        <SelectItem key={size} value={size}>
                          <span className="inline-block size-2.5 rounded-full" style={{ background: SIZE_COLOUR[size] }} /> {size} mm
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              ) : null}
              {selected.kind === "line" ? (
                <>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={Boolean(selected.dashed)} onCheckedChange={(checked) => update(selected.id, { dashed: checked === true } as Partial<SketchObject>)} /> Dashed
                  </label>
                  <FormField label="Thickness">
                    <Input type="number" step="0.5" className="h-8" value={selected.width ?? 1} onChange={(event) => update(selected.id, { width: Math.max(0.5, Number(event.target.value) || 1) } as Partial<SketchObject>)} />
                  </FormField>
                </>
              ) : null}
              {selected.kind === "text" ? (
                <>
                  <FormField label="Text" helper={selected.bind ? "Blank: the customer's own value (name / length / TF)" : undefined}>
                    <Input className="h-8" value={selected.text ?? ""} placeholder={selected.bind ? textOf(selected, view) : ""} onChange={(event) => update(selected.id, { text: event.target.value || (selected.bind ? undefined : "") } as Partial<SketchObject>)} />
                  </FormField>
                  <div className="grid grid-cols-3 gap-2">
                    <FormField label="Size">
                      <Input type="number" step="0.5" className="h-8" value={selected.size ?? LABEL_SIZE} onChange={(event) => update(selected.id, { size: Math.max(4, Number(event.target.value) || LABEL_SIZE) } as Partial<SketchObject>)} />
                    </FormField>
                    <FormField label="Align">
                      <Select value={selected.anchor ?? "middle"} onValueChange={(value) => value && update(selected.id, { anchor: value as "start" | "middle" | "end" } as Partial<SketchObject>)}>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="start">Left</SelectItem>
                          <SelectItem value="middle">Centre</SelectItem>
                          <SelectItem value="end">Right</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormField>
                    <FormField label="Rotate°">
                      <Input type="number" step="15" className="h-8" value={selected.rotate ?? 0} onChange={(event) => update(selected.id, { rotate: Number(event.target.value) || 0 } as Partial<SketchObject>)} />
                    </FormField>
                  </div>
                  <FormField label="From a customer" helper="Keeps the text up to date with the customer's record.">
                    <div className="grid grid-cols-[1fr_110px] gap-2">
                      <Select value={selected.bind?.customerId ?? "none"} onValueChange={(value) => update(selected.id, { bind: value === "none" ? undefined : { customerId: String(value), field: selected.bind?.field ?? "name" }, text: value === "none" ? (selected.text ?? textOf(selected, view)) : undefined } as Partial<SketchObject>)}>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Typed text</SelectItem>
                          {customers.map((customer) => (
                            <SelectItem key={customer.id} value={customer.id}>
                              {customerName(customer.id)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select value={selected.bind?.field ?? "name"} disabled={!selected.bind} onValueChange={(value) => selected.bind && update(selected.id, { bind: { ...selected.bind, field: value as "name" | "service" | "tf" | "branch" } } as Partial<SketchObject>)}>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="name">Name</SelectItem>
                          <SelectItem value="service">20 mm length</SelectItem>
                          <SelectItem value="tf">TF</SelectItem>
                          <SelectItem value="branch">GC pipeline (32 / 63 mm)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </FormField>
                </>
              ) : null}
              {selected.kind === "image" ? (
                <div className="grid grid-cols-2 gap-2">
                  <FormField label="Width">
                    <Input type="number" className="h-8" value={Math.round(selected.w)} onChange={(event) => update(selected.id, { w: Math.max(10, Number(event.target.value) || 10) } as Partial<SketchObject>)} />
                  </FormField>
                  <FormField label="Height">
                    <Input type="number" className="h-8" value={Math.round(selected.h)} onChange={(event) => update(selected.id, { h: Math.max(10, Number(event.target.value) || 10) } as Partial<SketchObject>)} />
                  </FormField>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Nothing selected. Pick a tool, or click something on the sketch.</p>
          )}

          <div>
            <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Customers of this report</p>
            <div className="space-y-1">
              {customers.map((customer) => (
                <div key={customer.id} className="flex items-center gap-2 text-xs">
                  <span className="min-w-0 flex-1 truncate">{customerName(customer.id)}</span>
                  {housed.has(customer.id) ? (
                    <span className="text-muted-foreground">drawn</span>
                  ) : (
                    <Button type="button" size="xs" variant="outline" onClick={() => add({ id: newObjectId(), kind: "house", x: SKETCH_BOX.width / 2 - 55, y: 40, w: 110, customerId: customer.id })}>
                      Add house
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <Button type="button" size="sm" variant="outline" className="w-full" onClick={() => setRedrawing(true)}>
            Redraw from the data
          </Button>
        </div>

        <div ref={frame} className="relative min-h-0 overflow-auto bg-muted/40 p-4">
          <div className="relative mx-auto" style={{ width: `${zoom * 100}%`, maxWidth: zoom === 1 ? 1200 : undefined }}>
            <LaneSketchSvg view={view} width={EDIT_AREA.w} height={EDIT_AREA.h} shapes={shapes} grid={SHEET_CELL} className="block h-auto w-full rounded-sm border border-border bg-white shadow-card" />
            {/* Overlay for picking and handles, the same box over the drawing. */}
            <svg
              ref={svgRef}
              viewBox={`${EDIT_AREA.x} ${EDIT_AREA.y} ${EDIT_AREA.w} ${EDIT_AREA.h}`}
              className={cn("absolute inset-0 h-full w-full", tool === "select" ? "cursor-default" : "cursor-crosshair")}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerLeave={() => setGhost(null)}
              onContextMenu={(event) => {
                event.preventDefault();
                // Mid pipe / line / arrow: right-click finishes it and puts the tool down.
                if (drawing.length || arrowStart) {
                  leaveTool();
                  return;
                }
                // Right-click on something opens its menu there (any tool); on empty sheet it puts the tool down.
                const rect = event.currentTarget.getBoundingClientRect();
                const point: Point = [EDIT_AREA.x + ((event.clientX - rect.left) / rect.width) * EDIT_AREA.w, EDIT_AREA.y + ((event.clientY - rect.top) / rect.height) * EDIT_AREA.h];
                const target = hit(point);
                if (!target && tool !== "select") leaveTool();
                setSelectedId(target?.id ?? null);
                const host = event.currentTarget.parentElement?.getBoundingClientRect();
                setMenu(target && host ? { id: target.id, x: event.clientX - host.left, y: event.clientY - host.top } : null);
              }}
            >
              {/* What prints: the report's sketch box, grown to the drawing (scaled down to fit). */}
              <rect x={printArea.x} y={printArea.y} width={printArea.w} height={printArea.h} fill="none" stroke="#94a3b8" strokeWidth={0.8} strokeDasharray="6 4" pointerEvents="none" />
              {box ? <rect x={box.x - 2} y={box.y - 2} width={box.w + 4} height={box.h + 4} fill="none" stroke="#ea580c" strokeWidth={0.8} strokeDasharray="3 2" pointerEvents="none" /> : null}
              {selected && (selected.kind === "house" || selected.kind === "image") && box ? <rect x={box.x + box.w - 3} y={box.y + box.h - 3} width={6} height={6} fill="#fff" stroke="#ea580c" strokeWidth={0.8} pointerEvents="none" /> : null}
              {selected ? vertices(selected).map((vertex, index) => <circle key={index} cx={vertex[0]} cy={vertex[1]} r={3} fill="#fff" stroke="#ea580c" strokeWidth={0.8} pointerEvents="none" />) : null}
              {drawing.length ? (
                <polyline points={[...drawing, ...(ghost ? [ghost] : [])].map((point) => point.join(",")).join(" ")} fill="none" stroke="#ea580c" strokeWidth={1.2} strokeDasharray="4 3" pointerEvents="none" />
              ) : null}
              {arrowStart && ghost ? <line x1={arrowStart[0]} y1={arrowStart[1]} x2={ghost[0]} y2={ghost[1]} stroke="#ea580c" strokeWidth={1.2} strokeDasharray="4 3" pointerEvents="none" /> : null}
            </svg>
          </div>
          {menuObject && menu ? (
            <div
              data-sketch-menu
              role="menu"
              className="absolute z-30 w-48 space-y-1 rounded-lg border border-border bg-popover p-1.5 text-sm shadow-floating"
              style={{ left: menu.x + 16, top: menu.y + 16 }}
              onContextMenu={(event) => event.preventDefault()}
            >
              <p className="px-2 py-1 text-xs font-semibold text-muted-foreground capitalize">{menuObject.kind}</p>
              {menuObject.kind === "pipe" ? (
                <div className="grid grid-cols-5 gap-1 px-1 pb-1">
                  {PIPE_SIZES.map((size) => (
                    <button
                      key={size}
                      type="button"
                      role="menuitemradio"
                      aria-checked={menuObject.size === size}
                      className={cn("rounded-md border border-border px-1 py-0.5 text-[11px] hover:bg-muted", menuObject.size === size && "border-primary bg-primary-soft font-semibold text-primary")}
                      onClick={menuRun(() => update(menuObject.id, { size } as Partial<SketchObject>))}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              ) : null}
              {[
                { label: "Duplicate", run: () => duplicate(menuObject.id) },
                { label: "Bring to front", run: () => setDraft((current) => [...current.filter((item) => item.id !== menuObject.id), menuObject]) },
                { label: "Send to back", run: () => setDraft((current) => [menuObject, ...current.filter((item) => item.id !== menuObject.id)]) },
                ...(menuObject.kind === "house" && menuObject.h ? [{ label: "Reset house shape", run: () => update(menuObject.id, { h: undefined } as Partial<SketchObject>) }] : []),
                { label: "Delete", run: () => remove(menuObject.id), danger: true },
              ].map((item) => (
                <button key={item.label} type="button" role="menuitem" className={cn("w-full rounded-md px-2 py-1.5 text-left hover:bg-muted", "danger" in item && item.danger && "text-destructive")} onClick={menuRun(item.run)}>
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}
          <p className="mt-2 text-center text-xs text-muted-foreground">The dashed box prints on the GC report; draw outside it and the whole drawing is scaled down to fit. A house with a customer keeps that customer&apos;s name, 20 mm length and TF up to date.</p>
        </div>
      </div>

      <Dialog open={redrawing} onOpenChange={setRedrawing}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Redraw the sketch from the data?</DialogTitle>
            <DialogDescription>Everything you drew or moved is replaced by the automatic sketch of the report&apos;s customers. You can undo this.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRedrawing(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                setDraft(() => autoObjects(view));
                setSelectedId(null);
                setRedrawing(false);
              }}
            >
              Redraw
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

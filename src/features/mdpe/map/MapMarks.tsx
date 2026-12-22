"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowCounterClockwiseIcon, TrashIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { DatePicker } from "@/components/shared/DatePicker";
import { FormField } from "@/components/shared/FormField";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { clientBillingApi } from "@/features/client-billing/client-billing.api";
import type { MarkKind, ProjectMarker } from "@/features/client-billing/types";
import { cbKeys, useMarkers } from "@/features/client-billing/useClientBilling";
import { cn } from "@/lib/utils";
import { lineLocation } from "@/features/client-billing/line-location";
import { distanceToPath, type LatLng } from "../geo";
import type { MdpeLine } from "../types";
import { MARK_TOOLS, VALVE_SIZES, markCounts, markIcon, markLabel } from "./marks";

export type Placing = { kind: Exclude<MarkKind, "marker">; size: string };

const today = () => new Date().toISOString().slice(0, 10);
/** Within this many metres of a line's route, a mark belongs to that line. */
const ON_LINE_METRES = 25;

/** Up to this many metres from a line, a mark takes that line's name as its area (location). */
const AREA_METRES = 300;

/** The nearest line to a point within `maxMetres` of its route. */
function nearestLine(point: LatLng, lines: MdpeLine[], maxMetres: number) {
  let best: { line: MdpeLine; metres: number } | null = null;
  for (const line of lines) {
    const route = line.graph?.route?.points ?? [];
    if (route.length < 2) continue;
    const metres = distanceToPath(point, route);
    if (metres <= maxMetres && (!best || metres < best.metres)) best = { line, metres };
  }
  return best?.line ?? null;
}
/** The line a point sits on (nearest route within 25 m): used for counting valves once per line. */
const lineAt = (point: LatLng, lines: MdpeLine[]) => nearestLine(point, lines, ON_LINE_METRES);
/** The area a point is in: the nearest line's name (within 300 m), as the billing sheet's location. */
const areaAt = (point: LatLng, lines: MdpeLine[]) => {
  const line = nearestLine(point, lines, AREA_METRES);
  return line ? lineLocation(line.name, line.area) : "";
};
const lineArea = (line: MdpeLine) => lineLocation(line.name, line.area);
/** Where a mark goes in the area-wise lists. */
export const markArea = (mark: ProjectMarker) => mark.location?.trim().toUpperCase() || "NO AREA";

/** The project's marks and what the map does with them: place, move, edit, delete, show / hide by type. */
export function useMapMarks(projectId: string, lines: MdpeLine[]) {
  const queryClient = useQueryClient();
  const { data: marks = [] } = useMarkers(projectId);
  const [placing, setPlacing] = useState<Placing | null>(null);
  const [hiddenAreas, setHiddenAreas] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  /** What Undo takes back: a mark placed (removed again) or moved (put back where it was). */
  const [undoStack, setUndoStack] = useState<({ type: "place"; id: string } | { type: "move"; id: string; latitude: number; longitude: number; lineId: string | null; location: string })[]>([]);
  const refresh = () => queryClient.invalidateQueries({ queryKey: cbKeys.markers(projectId) });

  const place = async (point: LatLng) => {
    if (!placing) return;
    const line = lineAt(point, lines);
    const size = placing.kind === "valve" ? placing.size || line?.pipeSize || "" : null;
    try {
      const created = await clientBillingApi.createMarker(projectId, {
        date: today(),
        location: line ? lineArea(line) : areaAt(point, lines),
        kind: placing.kind,
        size,
        lineId: line?.id ?? null,
        latitude: point[0],
        longitude: point[1],
        counts: markCounts(placing.kind, size),
      });
      await refresh();
      setUndoStack((stack) => [...stack.slice(-49), { type: "place", id: created.id }]);
      setPlacing(null);
      setEditingId(created.id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't place the mark");
    }
  };
  const move = async (id: string, point: LatLng) => {
    const line = lineAt(point, lines);
    const before = marks.find((mark) => mark.id === id);
    try {
      await clientBillingApi.updateMarker(id, { latitude: point[0], longitude: point[1], lineId: line?.id ?? null, location: line ? lineArea(line) : areaAt(point, lines) });
      if (before?.latitude && before.longitude) {
        setUndoStack((stack) => [...stack.slice(-49), { type: "move", id, latitude: Number(before.latitude), longitude: Number(before.longitude), lineId: before.lineId, location: before.location }]);
      }
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't move the mark");
    }
  };
  const undo = async () => {
    const last = undoStack.at(-1);
    if (!last) return;
    setUndoStack((stack) => stack.slice(0, -1));
    try {
      if (last.type === "place") {
        await clientBillingApi.removeMarker(last.id);
        if (editingId === last.id) setEditingId(null);
      } else await clientBillingApi.updateMarker(last.id, { latitude: last.latitude, longitude: last.longitude, lineId: last.lineId, location: last.location });
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't undo");
    }
  };
  const shown = useMemo(() => marks.filter((mark) => !hiddenAreas.has(markArea(mark))), [marks, hiddenAreas]);
  return { marks, shown, placing, setPlacing, hiddenAreas, setHiddenAreas, editingId, setEditingId, place, move, refresh, undo, canUndo: undoStack.length > 0 };
}

const smallIcon = (kind: MarkKind, size: string | null, px: number) => (markIcon(kind, size).options.html as string).replace(/width="\d+" height="\d+"/, `width="${px}" height="${px}"`);

/**
 * Floating toolbar on the map (under the zoom buttons), as in My Maps: pick a mark, then click on the
 * map. A ball valve shows its sizes next to it.
 */
export function MarkToolbar({
  state,
  disabled,
  drawingLine,
  onDrawLine,
}: {
  state: ReturnType<typeof useMapMarks>;
  disabled?: boolean;
  /** A new line is being drawn (the line tool shows as picked). */
  drawingLine?: boolean;
  /** The line tool: start drawing a new line (click points on the map). */
  onDrawLine?: () => void;
}) {
  const { placing, setPlacing } = state;
  return (
    <div className="absolute top-[84px] left-[10px] z-[500] flex flex-col gap-1">
      {onDrawLine ? (
        <button
          type="button"
          title="Draw line: click along the road, then Finish"
          aria-label="Draw line"
          disabled={disabled && !drawingLine}
          onClick={() => {
            setPlacing(null);
            if (!drawingLine) onDrawLine();
          }}
          className={cn("grid size-[34px] place-items-center rounded-md bg-card shadow-floating disabled:opacity-40", drawingLine ? "ring-2 ring-primary" : "hover:bg-muted")}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
            <path d="M3 16 L8 9 L12 12 L17 4" fill="none" stroke="#dc2626" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="3" cy="16" r="2" fill="#fff" stroke="#111827" strokeWidth="1.2" />
            <circle cx="17" cy="4" r="2" fill="#fff" stroke="#111827" strokeWidth="1.2" />
          </svg>
        </button>
      ) : null}
      {MARK_TOOLS.map((tool) => {
        const active = placing?.kind === tool.kind;
        return (
          <div key={tool.kind} className="relative flex items-center">
            <button
              type="button"
              title={`${tool.label}: click, then click on the map`}
              aria-label={tool.label}
              disabled={disabled}
              onClick={() => setPlacing(active ? null : { kind: tool.kind, size: "" })}
              className={cn(
                "grid size-[34px] place-items-center rounded-md bg-card shadow-floating disabled:opacity-40",
                active ? "ring-2 ring-primary" : "hover:bg-muted",
              )}
            >
              <span dangerouslySetInnerHTML={{ __html: smallIcon(tool.kind, tool.kind === "valve" ? "90" : null, 20) }} />
            </button>
            {active && tool.sized ? (
              <div className="absolute left-[40px] flex gap-1 rounded-md bg-card p-1 shadow-floating">
                {["", ...VALVE_SIZES].map((size) => (
                  <button
                    key={size || "line"}
                    type="button"
                    onClick={() => setPlacing({ kind: "valve", size })}
                    className={cn("rounded px-2 py-0.5 text-xs whitespace-nowrap", placing?.size === size ? "bg-primary text-white" : "hover:bg-muted")}
                  >
                    {size ? `${size}` : "Line"}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
      {/* Undo the last mark placed / moved (Ctrl+Z). */}
      <button
        type="button"
        title="Undo the last mark placed or moved (Ctrl+Z)"
        aria-label="Undo"
        disabled={disabled || !state.canUndo}
        onClick={() => void state.undo()}
        className="mt-1 grid size-[34px] place-items-center rounded-md bg-card shadow-floating hover:bg-muted disabled:opacity-40"
      >
        <ArrowCounterClockwiseIcon size={18} />
      </button>
    </div>
  );
}

/** A mark as a row in the left panel (as in My Maps): its icon and name; a click shows it and opens it. */
export function MarkRow({
  mark,
  selected,
  shown,
  onShownChange,
  onOpen,
  indent = "pl-[52px]",
}: {
  mark: ProjectMarker;
  selected?: boolean;
  shown: boolean;
  onShownChange: (shown: boolean) => void;
  onOpen: (mark: ProjectMarker) => void;
  indent?: string;
}) {
  const kind = mark.kind === "marker" ? "note" : mark.kind;
  const name = kind === "note" ? mark.remarks?.trim() || "Note" : markLabel(kind, mark.size);
  return (
    <div className={cn("flex w-full items-center gap-2 py-1.5 pr-3 text-sm hover:bg-muted/60", indent, selected && "bg-primary-soft")}>
      <Checkbox checked={shown} onCheckedChange={(value) => onShownChange(Boolean(value))} aria-label={name} />
      <button type="button" onClick={() => onOpen(mark)} className="flex min-w-0 flex-1 items-center gap-2 text-left" title={name}>
        <span className="shrink-0" dangerouslySetInnerHTML={{ __html: smallIcon(kind, kind === "valve" ? mark.size : null, 20) }} />
        <span className="min-w-0 flex-1 truncate">{name}</span>
        {mark.date ? <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{mark.date.slice(0, 10).split("-").reverse().join(".")}</span> : null}
      </button>
    </div>
  );
}

/** Edit a mark: what it is, size, date, note / line; or delete it. */
export function MarkDialog({ mark, lines, onClose, onSaved }: { mark: ProjectMarker; lines: MdpeLine[]; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const [kind, setKind] = useState<MarkKind>(mark.kind === "marker" ? "note" : mark.kind);
  const [size, setSize] = useState(mark.size ?? "");
  const [date, setDate] = useState(mark.date ?? "");
  const [remarks, setRemarks] = useState(mark.remarks ?? "");
  const [location, setLocation] = useState((mark.location ?? "").toUpperCase());
  const areaOptions = useMemo(() => {
    const names = [...new Set([...lines.map((item) => lineArea(item)), ...(location ? [location] : [])])].sort();
    return names.map((name) => ({ value: name, label: name }));
  }, [lines, location]);
  const [busy, setBusy] = useState(false);
  const line = lines.find((item) => item.id === mark.lineId);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      await onSaved();
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save the mark");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{markLabel(kind, size)}</DialogTitle>
          <DialogDescription>
            {line ? `On ${line.name}` : "Not on a line"} · {Number(mark.latitude).toFixed(6)}, {Number(mark.longitude).toFixed(6)}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="What it is">
            <Select value={kind} onValueChange={(value) => setKind(value as MarkKind)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MARK_TOOLS.map((tool) => (
                  <SelectItem key={tool.kind} value={tool.kind}>
                    {tool.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          {kind === "valve" ? (
            <FormField label="Valve size">
              <Select value={size || "none"} onValueChange={(value) => setSize(value === "none" ? "" : String(value))}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not set</SelectItem>
                  {VALVE_SIZES.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item} mm
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          ) : (
            <div />
          )}
          <FormField label="Date">
            <DatePicker value={date} onChange={setDate} />
          </FormField>
          <FormField label="Area (billing location)">
            <SearchableSelect options={areaOptions} value={location} onValueChange={setLocation} placeholder="Pick the line / area" searchPlaceholder="Search lines..." />
          </FormField>
          <FormField label={kind === "note" ? "Note" : "Remarks"} className="sm:col-span-2">
            <Input className="h-9" value={remarks} placeholder={kind === "note" ? "e.g. new lay 90mm" : ""} onChange={(event) => setRemarks(event.target.value)} />
          </FormField>
        </div>
        <DialogFooter className="sm:justify-between">
          <Button type="button" variant="ghost" disabled={busy} onClick={() => void run(() => clientBillingApi.removeMarker(mark.id))}>
            <TrashIcon className="text-destructive" /> Delete
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(() =>
                  clientBillingApi.updateMarker(mark.id, { kind, size: kind === "valve" ? size || null : null, date, remarks, location, counts: markCounts(kind, size) }),
                )
              }
            >
              Save
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

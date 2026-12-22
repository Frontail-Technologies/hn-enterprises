"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { TrashIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { DatePicker } from "@/components/shared/DatePicker";
import { FormField } from "@/components/shared/FormField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { clientBillingApi } from "@/features/client-billing/client-billing.api";
import type { MarkKind, ProjectMarker } from "@/features/client-billing/types";
import { cbKeys, useMarkers } from "@/features/client-billing/useClientBilling";
import { cn } from "@/lib/utils";
import { distanceToPath, type LatLng } from "../geo";
import type { MdpeLine } from "../types";
import { MARK_TOOLS, VALVE_SIZES, markCounts, markIcon, markLabel } from "./marks";

export type Placing = { kind: Exclude<MarkKind, "marker">; size: string };

const today = () => new Date().toISOString().slice(0, 10);
/** Within this many metres of a line's route, a mark belongs to that line. */
const ON_LINE_METRES = 25;

/** The line a point sits on (nearest route within 25 m). */
function lineAt(point: LatLng, lines: MdpeLine[]) {
  let best: { line: MdpeLine; metres: number } | null = null;
  for (const line of lines) {
    const route = line.graph?.route?.points ?? [];
    if (route.length < 2) continue;
    const metres = distanceToPath(point, route);
    if (metres <= ON_LINE_METRES && (!best || metres < best.metres)) best = { line, metres };
  }
  return best?.line ?? null;
}

/** The project's marks and what the map does with them: place, move, edit, delete, show / hide by type. */
export function useMapMarks(projectId: string, lines: MdpeLine[]) {
  const queryClient = useQueryClient();
  const { data: marks = [] } = useMarkers(projectId);
  const [placing, setPlacing] = useState<Placing | null>(null);
  const [hiddenKinds, setHiddenKinds] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: cbKeys.markers(projectId) });

  const place = async (point: LatLng) => {
    if (!placing) return;
    const line = lineAt(point, lines);
    const size = placing.kind === "valve" ? placing.size || line?.pipeSize || "" : null;
    try {
      const created = await clientBillingApi.createMarker(projectId, {
        date: today(),
        location: line?.name.toUpperCase() ?? "",
        kind: placing.kind,
        size,
        lineId: line?.id ?? null,
        latitude: point[0],
        longitude: point[1],
        counts: markCounts(placing.kind, size),
      });
      await refresh();
      setPlacing(null);
      setEditingId(created.id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't place the mark");
    }
  };
  const move = async (id: string, point: LatLng) => {
    const line = lineAt(point, lines);
    try {
      await clientBillingApi.updateMarker(id, { latitude: point[0], longitude: point[1], lineId: line?.id ?? null, ...(line ? { location: line.name.toUpperCase() } : {}) });
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't move the mark");
    }
  };
  const shown = useMemo(() => marks.filter((mark) => !hiddenKinds.has(mark.kind)), [marks, hiddenKinds]);
  return { marks, shown, placing, setPlacing, hiddenKinds, setHiddenKinds, editingId, setEditingId, place, move, refresh };
}

/** Left-panel section: the mark tools (pick one, click on the map) and the marks by type with show / hide. */
export function MarksSection({ state, disabled }: { state: ReturnType<typeof useMapMarks>; disabled?: boolean }) {
  const { marks, placing, setPlacing, hiddenKinds, setHiddenKinds } = state;
  const [valveSize, setValveSize] = useState("");
  const groups = useMemo(() => {
    const map = new Map<string, { kind: MarkKind; size: string | null; count: number }>();
    for (const mark of marks) {
      const key = `${mark.kind}:${mark.kind === "valve" ? (mark.size ?? "") : ""}`;
      const entry = map.get(key) ?? { kind: mark.kind, size: mark.kind === "valve" ? mark.size : null, count: 0 };
      entry.count += 1;
      map.set(key, entry);
    }
    return [...map.values()].sort((a, b) => a.kind.localeCompare(b.kind) || Number(a.size ?? 0) - Number(b.size ?? 0));
  }, [marks]);
  return (
    <div className="space-y-2 border-b border-border p-3">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Marks</p>
      <div className="grid grid-cols-2 gap-1.5">
        {MARK_TOOLS.map((tool) => {
          const active = placing?.kind === tool.kind;
          return (
            <button
              key={tool.kind}
              type="button"
              disabled={disabled}
              onClick={() => setPlacing(active ? null : { kind: tool.kind, size: tool.kind === "valve" ? valveSize : "" })}
              className={cn(
                "flex items-center gap-1.5 rounded-md border px-2 py-1 text-left text-xs disabled:opacity-50",
                active ? "border-primary bg-primary-soft font-semibold text-primary" : "border-border hover:bg-muted",
              )}
            >
              <span className="shrink-0" dangerouslySetInnerHTML={{ __html: (markIcon(tool.kind, tool.kind === "valve" ? valveSize || "90" : null).options.html as string).replace(/width="26" height="26"/, 'width="18" height="18"') }} />
              {tool.label}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2 text-xs">
        <span className="text-muted-foreground">Valve size</span>
        <Select
          value={valveSize || "line"}
          onValueChange={(value) => {
            const size = value === "line" ? "" : String(value);
            setValveSize(size);
            if (placing?.kind === "valve") setPlacing({ kind: "valve", size });
          }}
        >
          <SelectTrigger className="h-7 w-32 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="line">Line&apos;s size</SelectItem>
            {VALVE_SIZES.map((size) => (
              <SelectItem key={size} value={size}>
                {size} mm
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {placing ? <p className="text-xs font-medium text-primary">Click on the map to place the {markLabel(placing.kind, placing.size).toLowerCase()}. Esc / click the tool again to stop.</p> : null}
      {groups.length ? (
        <div className="space-y-0.5 pt-1">
          {groups.map((group) => (
            <label key={`${group.kind}:${group.size}`} className="flex cursor-pointer items-center gap-2 text-xs">
              <Checkbox
                checked={!hiddenKinds.has(group.kind)}
                onCheckedChange={(value) =>
                  setHiddenKinds((current) => {
                    const next = new Set(current);
                    if (value) next.delete(group.kind);
                    else next.add(group.kind);
                    return next;
                  })
                }
              />
              <span dangerouslySetInnerHTML={{ __html: (markIcon(group.kind, group.size).options.html as string).replace(/width="26" height="26"/, 'width="16" height="16"') }} />
              <span className="flex-1">{markLabel(group.kind, group.size)}</span>
              <span className="text-muted-foreground tabular-nums">{group.count}</span>
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Edit a mark: what it is, size, date, note / line; or delete it. */
export function MarkDialog({ mark, lines, onClose, onSaved }: { mark: ProjectMarker; lines: MdpeLine[]; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const [kind, setKind] = useState<MarkKind>(mark.kind === "marker" ? "note" : mark.kind);
  const [size, setSize] = useState(mark.size ?? "");
  const [date, setDate] = useState(mark.date ?? "");
  const [remarks, setRemarks] = useState(mark.remarks ?? "");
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
                  clientBillingApi.updateMarker(mark.id, { kind, size: kind === "valve" ? size || null : null, date, remarks, counts: markCounts(kind, size) }),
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

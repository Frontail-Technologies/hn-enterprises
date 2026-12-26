"use client";

import { useEffect, useState } from "react";
import { PlusIcon, XIcon } from "@phosphor-icons/react";
import { FormField } from "@/components/shared/FormField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSaveMdpeLine } from "./useMdpe";
import { MDPE_PIPE_SIZES, type HddRoadRoute, type LineGps, type MdpeLine, type MdpePipeSize } from "./types";
import { GpsFields } from "./GpsFields";
import { gpsText, pointOf } from "./gps";
import { fetchLineRoad } from "./line-road";
import { metres } from "./hdd";

const numberOrNull = (value: string) => (value.trim() && Number.isFinite(Number(value)) ? Number(value) : null);

/** Add or edit an MDPE line (a road / section of the network). */
export function MdpeLineDialog({
  projectId,
  line,
  open,
  onOpenChange,
  onSaved,
}: {
  projectId: string;
  line?: MdpeLine | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (line: MdpeLine) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {/* Keyed so the form starts from the line each time it opens. */}
        {open ? <LineForm key={line?.id ?? "new"} projectId={projectId} line={line} onDone={(saved) => {
              if (saved) onSaved?.(saved);
              onOpenChange(false);
            }} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function LineForm({ projectId, line, onDone }: { projectId: string; line?: MdpeLine | null; onDone: (saved?: MdpeLine) => void }) {
  const save = useSaveMdpeLine(projectId);
  const [form, setForm] = useState({
    name: line?.name ?? "",
    location: line?.location ?? "",
    area: line?.area ?? "",
    pipeSize: (line?.pipeSize ?? "") as MdpePipeSize | "",
    totalLengthMetres: line?.totalLengthMetres ?? "",
    hddLengthMetres: line?.hddLengthMetres ?? "",
    poNumber: line?.poNumber ?? "",
    poDate: line?.poDate ?? "",
  });
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const gps = useLineGps(line?.graph?.gps);

  const submit = async () => {
    const saved = await save.mutateAsync({
      id: line?.id,
      name: form.name.trim(),
      location: form.location,
      area: form.area,
      pipeSize: form.pipeSize,
      totalLengthMetres: numberOrNull(form.totalLengthMetres),
      hddLengthMetres: numberOrNull(form.hddLengthMetres),
      poNumber: form.poNumber,
      poDate: form.poDate,
      // Only when the GPS was touched (or the line has some): lines without it are saved as before.
      ...(gps.changed ? { graph: { gps: gps.value() } } : {}),
    });
    onDone(saved);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{line ? "Edit MDPE line" : "Add MDPE line"}</DialogTitle>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Road name" required helper="Without the area, e.g. RUPKONWAR PATH">
          <Input autoFocus value={form.name} placeholder="e.g. VIP Road" onChange={(event) => set({ name: event.target.value })} />
        </FormField>
        <FormField label="Area" helper="e.g. DOWNTOWN">
          <Input value={form.area} onChange={(event) => set({ area: event.target.value })} />
        </FormField>
        <FormField label="Pipe size">
          <Select value={form.pipeSize} onValueChange={(value) => set({ pipeSize: (value ?? "") as MdpePipeSize | "" })}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Pick" />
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
        <FormField label="Total length (m)">
          <Input inputMode="decimal" value={form.totalLengthMetres} onChange={(event) => set({ totalLengthMetres: event.target.value })} />
        </FormField>
        <FormField label="HDD length (m)">
          <Input inputMode="decimal" value={form.hddLengthMetres} onChange={(event) => set({ hddLengthMetres: event.target.value })} />
        </FormField>
      </div>
      <LineGpsSection gps={gps} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={save.isPending} onClick={() => onDone()}>
          Cancel
        </Button>
        <Button type="button" disabled={!form.name.trim() || save.isPending || gps.fetching} onClick={() => void submit().catch(() => undefined)}>
          {save.isPending ? "Saving..." : line ? "Save" : "Add line"}
        </Button>
      </DialogFooter>
    </>
  );
}

type PointText = { lat: string; lng: string };
const textOf = (point?: { lat: number; lng: number }): PointText => (point ? { lat: gpsText(point.lat), lng: gpsText(point.lng) } : { lat: "", lng: "" });
const keyOf = (points: ({ lat: number; lng: number } | null)[]) => points.map((point) => (point ? `${point.lat.toFixed(6)},${point.lng.toFixed(6)}` : "-")).join("|");

/**
 * The line's start / end GPS (optional), via points, and the road between them from the map: worked
 * out 0.8 s after the points are right, again only when they change. Saved in graph.gps; the
 * network map's own route is not touched.
 */
function useLineGps(saved: LineGps | undefined) {
  const [start, setStart] = useState<PointText>(textOf(saved?.start));
  const [end, setEnd] = useState<PointText>(textOf(saved?.end));
  const [via, setVia] = useState<PointText[]>((saved?.via ?? []).map((point) => textOf(point)));
  const [road, setRoad] = useState<HddRoadRoute | undefined>(saved?.road);
  const [error, setError] = useState("");
  const [fetching, setFetching] = useState(false);
  const [touched, setTouched] = useState(false);
  const startPoint = pointOf(start.lat, start.lng);
  const endPoint = pointOf(end.lat, end.lng);
  const viaPoints = via.map((point) => pointOf(point.lat, point.lng));
  const filledVia = viaPoints.filter((point): point is { lat: number; lng: number } => Boolean(point));
  const key = startPoint && endPoint ? keyOf([startPoint, ...filledVia, endPoint]) : "";
  const roadKey = road ? keyOf([road.entry, ...(road.via ?? []), road.exit]) : "";
  const current = key && key === roadKey ? road : undefined;

  useEffect(() => {
    if (!key || key === roadKey || !startPoint || !endPoint) return;
    let live = true;
    const timer = setTimeout(() => {
      setFetching(true);
      setError("");
      fetchLineRoad(startPoint, endPoint, filledVia)
        .then((next) => live && setRoad(next))
        .catch((reason: unknown) => live && setError(reason instanceof Error ? reason.message : "Couldn't get the road"))
        .finally(() => live && setFetching(false));
    }, 800);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // The points are in `key`; the road is asked for again only when they change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, roadKey]);

  const touch = <T,>(setter: (value: T) => void) => (value: T) => {
    setTouched(true);
    setter(value);
  };
  return {
    start,
    end,
    via,
    setStart: touch(setStart),
    setEnd: touch(setEnd),
    setVia: touch(setVia),
    road: current,
    error,
    fetching,
    changed: touched,
    /** What is saved: the points that read fine, and the road only when it is for exactly those points. */
    value: (): LineGps => ({
      ...(startPoint ? { start: startPoint } : {}),
      ...(endPoint ? { end: endPoint } : {}),
      ...(filledVia.length ? { via: filledVia } : {}),
      ...(current ? { road: current } : {}),
    }),
  };
}

function LineGpsSection({ gps }: { gps: ReturnType<typeof useLineGps> }) {
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Line GPS (optional)</p>
      <div className="grid grid-cols-2 gap-3">
        <GpsFields label="Start" lat={gps.start.lat} lng={gps.start.lng} onChange={(lat, lng) => gps.setStart({ lat, lng })} />
        {gps.via.map((point, index) => (
          <div key={index} className="col-span-2 grid grid-cols-[1fr_1fr_auto] items-start gap-3">
            <GpsFields
              label={`Via ${index + 1}`}
              lat={point.lat}
              lng={point.lng}
              onChange={(lat, lng) => gps.setVia(gps.via.map((other, at) => (at === index ? { lat, lng } : other)))}
            />
            <Button type="button" size="icon" variant="ghost" className="mt-1.5 size-10" aria-label={`Remove via point ${index + 1}`} onClick={() => gps.setVia(gps.via.filter((_, at) => at !== index))}>
              <XIcon />
            </Button>
          </div>
        ))}
        <GpsFields label="End" lat={gps.end.lat} lng={gps.end.lng} onChange={(lat, lng) => gps.setEnd({ lat, lng })} />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Button type="button" size="sm" variant="outline" disabled={gps.via.length >= 8} onClick={() => gps.setVia([...gps.via, { lat: "", lng: "" }])} title="The road goes through this point: add one where the map takes a wrong way">
          <PlusIcon /> Via point
        </Button>
        {gps.fetching ? <span className="text-muted-foreground">Getting the road...</span> : null}
        {!gps.fetching && gps.road ? (
          <span className="text-muted-foreground">
            Road on map: <b className="text-foreground">{metres(gps.road.length, 0)} m</b> · {gps.road.bends.length} bend{gps.road.bends.length === 1 ? "" : "s"}
          </span>
        ) : null}
        {!gps.fetching && gps.error ? <span className="font-medium text-destructive">{gps.error}</span> : null}
      </div>
    </div>
  );
}

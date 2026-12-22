"use client";

import { shotMapMarks, type ShotMapMark } from "./line-route";
import { lineRoute } from "./line-route";
import { Fragment, useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { CircleMarker, MapContainer, Marker, Polyline, ScaleControl, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { BaseMapLayer, type BaseLayer } from "@/features/map/components/BaseMap";
import { networkColour } from "../colours";
import { boundsOf, distanceMetres, type LatLng } from "../geo";
import type { MdpeLine, MdpePinKind } from "../types";
import type { ProjectMarker } from "@/features/client-billing/types";
import { markIcon, markLabel } from "./marks";

const PIN_COLOURS: Record<MdpePinKind, string> = { valve: "#0f766e", chamber: "#a16207", marker: "#be185d", pit: "#111827", other: "#475569" };
const INDIA: [LatLng, LatLng] = [
  [5.5, 67.5],
  [37.8, 98],
];

/** A route point's handle while drawing / editing: a small white square (the ends a little bigger). */
const handleIcon = L.divIcon({ className: "", html: '<div style="width:10px;height:10px;background:#fff;border:2px solid #ea580c;transform:translate(-5px,-5px)"></div>', iconSize: [0, 0] });
const endIcon = L.divIcon({ className: "", html: '<div style="width:14px;height:14px;background:#ea580c;border:2px solid #fff;border-radius:3px;box-shadow:0 0 0 1px #ea580c;transform:translate(-7px,-7px)"></div>', iconSize: [0, 0] });
/** Mid-segment handle: drag (or click) it to put a new bend there. */
const midIcon = L.divIcon({
  className: "",
  html: '<div style="width:14px;height:14px;border-radius:50%;background:rgba(255,255,255,.9);border:1.5px solid #ea580c;color:#ea580c;font:700 12px/11px Arial;text-align:center;transform:translate(-7px,-7px);cursor:grab">+</div>',
  iconSize: [0, 0],
});

/** A click while drawing extends the route at the nearer end: before the start, or after the end. */
function extend(draft: LatLng[], point: LatLng): LatLng[] {
  if (draft.length >= 2 && distanceMetres(point, draft[0]) < distanceMetres(point, draft[draft.length - 1])) return [point, ...draft];
  return [...draft, point];
}

function FitTo({ points, fitKey }: { points: LatLng[]; fitKey: string }) {
  const map = useMap();
  const latest = useRef(points);
  useEffect(() => {
    latest.current = points;
  }, [points]);
  useEffect(() => {
    const bounds = boundsOf(latest.current);
    map.fitBounds(bounds ?? INDIA, { padding: [40, 40], maxZoom: 18 });
  }, [map, fitKey]);
  return null;
}

function FlyTo({ points }: { points: LatLng[] | null }) {
  const map = useMap();
  useEffect(() => {
    const bounds = points ? boundsOf(points) : null;
    if (bounds) map.flyToBounds(bounds, { padding: [60, 60], maxZoom: 18, duration: 0.6 });
  }, [map, points]);
  return null;
}

/** Clicks add a point while drawing (a double-click finishes), or place a mark while one is picked. */
function DrawClicks({ drawing, placing, onAdd, onFinish, onPlace }: { drawing: boolean; placing: boolean; onAdd: (point: LatLng) => void; onFinish: () => void; onPlace: (point: LatLng) => void }) {
  const map = useMapEvents({
    click(event) {
      const point: LatLng = [Math.round(event.latlng.lat * 1e7) / 1e7, Math.round(event.latlng.lng * 1e7) / 1e7];
      if (drawing) onAdd(point);
      else if (placing) onPlace(point);
    },
    dblclick() {
      if (drawing) onFinish();
    },
  });
  useEffect(() => {
    if (drawing) map.doubleClickZoom.disable();
    else map.doubleClickZoom.enable();
    map.getContainer().style.cursor = drawing || placing ? "crosshair" : "";
  }, [map, drawing, placing]);
  return null;
}

function InvalidateOnResize({ watch }: { watch: unknown }) {
  const map = useMap();
  useEffect(() => {
    const timer = setTimeout(() => map.invalidateSize(), 120);
    return () => clearTimeout(timer);
  }, [map, watch]);
  return null;
}

/**
 * The project's MDPE network on the map: each line's route in its size colour, HDD shots without
 * a route as dashed entry -> exit, pins and pits; drawing / editing a route with handles.
 */
export function NetworkMapCanvas({
  lines,
  selectedId,
  onSelect,
  baseLayer,
  fitKey,
  focus,
  draft,
  drawing,
  onDraftChange,
  onFinish,
  resizeKey,
  marks = [],
  placing = false,
  selectedMarkId = null,
  onPlace,
  onMarkClick,
  onMarkMove,
  onShotMarkClick,
}: {
  lines: MdpeLine[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  baseLayer: BaseLayer;
  fitKey: string;
  focus: LatLng[] | null;
  draft: LatLng[] | null;
  drawing: boolean;
  onDraftChange: (points: LatLng[]) => void;
  onFinish: () => void;
  resizeKey?: unknown;
  /** Ball valves, notes, chambers, markers on the map (drag to move, click to edit). */
  marks?: ProjectMarker[];
  placing?: boolean;
  selectedMarkId?: string | null;
  onPlace?: (point: LatLng) => void;
  onMarkClick?: (id: string) => void;
  onMarkMove?: (id: string, point: LatLng) => void;
  /** A mark from a shot's AS GRAPH was clicked: open that shot. */
  onShotMarkClick?: (mark: ShotMapMark) => void;
}) {
  const all = useMemo(
    () => lines.flatMap((line) => [...(line.graph?.route?.points ?? []), ...(line.pits ?? []).flatMap((pit) => [pit.entry, pit.exit].filter((point): point is LatLng => Boolean(point)))]),
    [lines],
  );

  return (
    <MapContainer center={[22.5, 80]} zoom={5} className="h-full w-full" preferCanvas={false} zoomControl>
      <BaseMapLayer layer={baseLayer} />
      <ScaleControl position="bottomleft" imperial={false} />
      <FitTo points={all} fitKey={fitKey} />
      <FlyTo points={focus} />
      <InvalidateOnResize watch={resizeKey} />
      <DrawClicks drawing={drawing} placing={placing} onAdd={(point) => onDraftChange(extend(draft ?? [], point))} onFinish={onFinish} onPlace={(point) => onPlace?.(point)} />

      {lines.map((line) => {
        // Its route, else the path through its shots' pits (solid either way).
        const route = lineRoute(line);
        const colour = networkColour(line.pipeSize);
        const selected = line.id === selectedId;
        const label = [line.pipeSize ? `${line.pipeSize} MM` : "", line.name].filter(Boolean).join(" · ");
        return (
          <Fragment key={line.id}>
            {route.length > 1 && !(drawing && selected) ? (
              <>
                {selected ? <Polyline positions={route} pathOptions={{ color: "#111827", weight: 10, opacity: 0.35 }} /> : null}
                <Polyline positions={route} pathOptions={{ color: colour, weight: selected ? 6 : 4, opacity: 0.95 }} eventHandlers={{ click: () => !drawing && onSelect(line.id) }}>
                  <Tooltip sticky>{label}</Tooltip>
                </Polyline>
              </>
            ) : null}
            {(line.pits ?? []).flatMap((pit) =>
              (["entry", "exit"] as const).map((end) =>
                pit[end] ? (
                  <CircleMarker key={`${line.id}-${pit.shotNo}-${end}`} center={pit[end]!} radius={3.5} pathOptions={{ color: "#111827", fillColor: "#fff", fillOpacity: 1, weight: 1.5 }}>
                    <Tooltip>{`${line.name} · shot ${pit.shotNo} ${end === "entry" ? "ENTRY" : "EXIT"} PIT`}</Tooltip>
                  </CircleMarker>
                ) : null,
              ),
            )}
            {(line.graph?.pins ?? []).map((pin) => (
              <CircleMarker key={pin.id} center={[pin.lat, pin.lng]} radius={5} pathOptions={{ color: "#fff", fillColor: PIN_COLOURS[pin.kind ?? "other"], fillOpacity: 1, weight: 1.5 }}>
                <Tooltip>{pin.name || pin.kind || "Pin"}</Tooltip>
              </CircleMarker>
            ))}
          </Fragment>
        );
      })}

      {/* Marks from the shots' AS GRAPH, along their shot (edited in the shot: a click opens it). */}
      {lines.flatMap(shotMapMarks).map((mark) => (
        <Marker key={`shot-${mark.id}`} position={mark.point} icon={markIcon(mark.kind, mark.size)} opacity={0.8} eventHandlers={{ click: () => !drawing && !placing && onShotMarkClick?.(mark) }}>
          <Tooltip direction="top" offset={[0, -12]}>{`${markLabel(mark.kind, mark.size)} · shot ${mark.shotNo} at ${Math.round(mark.atMetres)} m (from the shot)`}</Tooltip>
        </Marker>
      ))}

      {/* Marks: ball valves, notes, chambers, markers (drag to move, click to edit). */}
      {marks
        .filter((mark) => mark.latitude && mark.longitude)
        .map((mark) => (
          <Marker
            key={mark.id}
            position={[Number(mark.latitude), Number(mark.longitude)]}
            icon={markIcon(mark.kind, mark.size, mark.id === selectedMarkId)}
            draggable={!drawing && !placing}
            eventHandlers={{
              click: () => !drawing && !placing && onMarkClick?.(mark.id),
              dragend: (event) => {
                const at = (event.target as L.Marker).getLatLng();
                onMarkMove?.(mark.id, [Math.round(at.lat * 1e7) / 1e7, Math.round(at.lng * 1e7) / 1e7]);
              },
            }}
          >
            <Tooltip direction="top" offset={[0, mark.kind === "note" ? -24 : -12]}>
              {mark.kind === "note" ? mark.remarks || "Note" : markLabel(mark.kind, mark.size)}
              {mark.date ? ` · ${mark.date.split("-").reverse().join(".")}` : ""}
            </Tooltip>
          </Marker>
        ))}

      {/* The route being drawn / edited: drag a handle to move it, right-click it to remove it. */}
      {draft ? (
        <>
          {draft.length > 1 ? <Polyline positions={draft} pathOptions={{ color: "#ea580c", weight: 4, dashArray: "8 6" }} /> : null}
          {/* Middle of each segment: drag or click the + to add a bend there. */}
          {draft.slice(1).map((point, index) => {
            const from = draft[index];
            const middle: LatLng = [(from[0] + point[0]) / 2, (from[1] + point[1]) / 2];
            const insert = (at: LatLng) => onDraftChange([...draft.slice(0, index + 1), at, ...draft.slice(index + 1)]);
            return (
              <Marker
                key={`mid-${index}-${middle[0]}-${middle[1]}`}
                position={middle}
                icon={midIcon}
                draggable
                eventHandlers={{
                  click: (event) => {
                    L.DomEvent.stopPropagation(event);
                    insert(middle);
                  },
                  dragend: (event) => {
                    const at = (event.target as L.Marker).getLatLng();
                    insert([Math.round(at.lat * 1e7) / 1e7, Math.round(at.lng * 1e7) / 1e7]);
                  },
                }}
              />
            );
          })}
          {draft.map((point, index) => (
            <Marker
              key={`${index}-${point[0]}-${point[1]}`}
              position={point}
              icon={index === 0 || index === draft.length - 1 ? endIcon : handleIcon}
              draggable
              eventHandlers={{
                dragend: (event) => {
                  const at = (event.target as L.Marker).getLatLng();
                  onDraftChange(draft.map((item, itemIndex) => (itemIndex === index ? ([at.lat, at.lng] as LatLng) : item)));
                },
                contextmenu: () => onDraftChange(draft.filter((_, itemIndex) => itemIndex !== index)),
              }}
            />
          ))}
        </>
      ) : null}
    </MapContainer>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import L from "leaflet";
import { MapContainer, Marker, Popup, ScaleControl, TileLayer, useMap } from "react-leaflet";
import { MAP_STAGES, type CustomerMapPoint } from "../customer-map.types";
import { clusterPin, customerPin } from "./map-pins";

export type BaseLayer = "clean" | "street" | "satellite";

export const BASE_LAYERS: { id: BaseLayer; label: string }[] = [
  { id: "clean", label: "Clean" },
  { id: "street", label: "Detailed" },
  { id: "satellite", label: "Satellite" },
];

const INDIA_CENTER: [number, number] = [22.5, 80];
/** Shown when there are no pins to fit. */
const INDIA_BOUNDS = L.latLngBounds([5.5, 67.5], [37.8, 98]);

type Tiles = { url: string; attribution: string; maxZoom: number; labels?: string };

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";

export const TILES: Record<BaseLayer, Tiles> = {
  // Light grey roads and areas with only main place names: the pins stand out.
  clean: {
    url: `${ESRI}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
    labels: `${ESRI}/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`,
    attribution: "Tiles &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors",
    maxZoom: 16,
  },
  // Every road, shop and building name (busy, but best to find a house).
  street: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  },
  satellite: {
    url: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`,
    attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics",
    maxZoom: 19,
  },
};

/** Fits the view to the pins whenever `fitKey` changes (filters, "Fit all" button). */
function FitToPoints({ points, fitKey }: { points: CustomerMapPoint[]; fitKey: string }) {
  const map = useMap();
  // Latest pins, read when a fit is asked for (fitting on every pin change would fight the user's zoom).
  const pointsRef = useRef(points);
  useEffect(() => {
    pointsRef.current = points;
  }, [points]);
  useEffect(() => {
    const current = pointsRef.current;
    if (!current.length) {
      map.fitBounds(INDIA_BOUNDS);
      return;
    }
    map.fitBounds(L.latLngBounds(current.map((point) => [point.lat, point.lng] as [number, number])), {
      padding: [40, 40],
      maxZoom: 17,
    });
  }, [map, fitKey]);
  return null;
}

/** Flies to the chosen customer and opens its popup. */
function FlyToSelected({
  point,
  markers,
}: {
  point: CustomerMapPoint | undefined;
  markers: React.RefObject<Map<string, L.Marker>>;
}) {
  const map = useMap();
  useEffect(() => {
    if (!point) return;
    // Close enough that the pin is its own (not inside a count badge), so its popup can open.
    map.flyTo([point.lat, point.lng], Math.max(map.getZoom(), 18), { duration: 0.6 });
    const timer = setTimeout(() => markers.current?.get(point.id)?.openPopup(), 650);
    return () => clearTimeout(timer);
  }, [map, point, markers]);
  return null;
}

/** Keeps Leaflet's size right when the container changes (full screen, panel toggle). */
function InvalidateOnResize({ watch }: { watch: unknown }) {
  const map = useMap();
  useEffect(() => {
    const timer = setTimeout(() => map.invalidateSize(), 120);
    return () => clearTimeout(timer);
  }, [map, watch]);
  return null;
}

export function CustomerMapCanvas({
  points,
  baseLayer,
  fitKey,
  selected,
  onSelect,
  resizeKey,
  stageKey,
}: {
  points: CustomerMapPoint[];
  /** Chosen stage: pins turn green (done) / grey (pending). Empty = all orange. */
  stageKey: string;
  baseLayer: BaseLayer;
  /** Changes whenever the view should re-fit (filters, new data, "Fit all"). */
  fitKey: string;
  selected?: CustomerMapPoint;
  onSelect: (id: string) => void;
  resizeKey: unknown;
}) {
  const markers = useRef(new Map<string, L.Marker>());
  const tiles = TILES[baseLayer];

  return (
    <MapContainer
      center={INDIA_CENTER}
      zoom={5}
      maxZoom={19}
      minZoom={3}
      worldCopyJump
      scrollWheelZoom zoomControl={false} className="h-full w-full">
      <TileLayer key={baseLayer} url={tiles.url} attribution={tiles.attribution} maxZoom={tiles.maxZoom} maxNativeZoom={tiles.maxZoom} />
      {tiles.labels ? <TileLayer key={`${baseLayer}-labels`} url={tiles.labels} maxNativeZoom={tiles.maxZoom} zIndex={2} /> : null}
      <ScaleControl position="bottomleft" imperial={false} />
      <ZoomButtons />
      <FitToPoints points={points} fitKey={fitKey} />
      <FlyToSelected point={selected} markers={markers} />
      <InvalidateOnResize watch={resizeKey} />
      <NameLabelsWhenZoomed />
      <ClusteredPins points={points} stageKey={stageKey} markers={markers} onSelect={onSelect} />
    </MapContainer>
  );
}

/** Below this zoom, pins closer than CLUSTER_PX on screen are one round badge with the count. */
const SPREAD_ZOOM = 18;
const CLUSTER_PX = 52;

type MapItem =
  | { type: "cluster"; key: string; lat: number; lng: number; points: CustomerMapPoint[] }
  | { type: "pin"; key: string; point: CustomerMapPoint; lat: number; lng: number };

/**
 * Groups the pins by screen position for the current zoom (a simple grid, recomputed on zoom).
 * From SPREAD_ZOOM on every pin shows; pins on the very same spot are fanned out in a small ring
 * so none hides behind another.
 */
function useMapItems(points: CustomerMapPoint[]) {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  useEffect(() => {
    const update = () => setZoom(map.getZoom());
    // The first fit may have happened before this listener: read the zoom now too.
    update();
    map.on("zoomend", update);
    return () => {
      map.off("zoomend", update);
    };
  }, [map]);

  return useMemo<MapItem[]>(() => {
    if (zoom >= SPREAD_ZOOM) {
      const bySpot = new Map<string, CustomerMapPoint[]>();
      for (const point of points) {
        const spot = `${point.lat.toFixed(6)},${point.lng.toFixed(6)}`;
        bySpot.set(spot, [...(bySpot.get(spot) ?? []), point]);
      }
      return [...bySpot.values()].flatMap((group) =>
        group.map((point, index) => {
          if (group.length === 1) return { type: "pin" as const, key: point.id, point, lat: point.lat, lng: point.lng };
          // Same spot: a ring of 28 px around it.
          const centre = map.project([point.lat, point.lng], zoom);
          const angle = (2 * Math.PI * index) / group.length;
          const at = map.unproject(centre.add(L.point(Math.cos(angle) * 28, Math.sin(angle) * 28)), zoom);
          return { type: "pin" as const, key: point.id, point, lat: at.lat, lng: at.lng };
        }),
      );
    }
    // Greedy by distance on screen: a pin joins the first group whose centre pin is within CLUSTER_PX.
    const groups: { at: L.Point; points: CustomerMapPoint[] }[] = [];
    for (const point of points) {
      const at = map.project([point.lat, point.lng], zoom);
      const near = groups.find((group) => group.at.distanceTo(at) < CLUSTER_PX);
      if (near) near.points.push(point);
      else groups.push({ at, points: [point] });
    }
    return groups.map(({ points: group }) =>
      group.length === 1
        ? { type: "pin" as const, key: group[0].id, point: group[0], lat: group[0].lat, lng: group[0].lng }
        : {
            type: "cluster" as const,
            key: `c:${zoom}:${group[0].id}`,
            points: group,
            lat: group.reduce((sum, point) => sum + point.lat, 0) / group.length,
            lng: group.reduce((sum, point) => sum + point.lng, 0) / group.length,
          },
    );
  }, [map, points, zoom]);
}

function ClusteredPins({
  points,
  stageKey,
  markers,
  onSelect,
}: {
  points: CustomerMapPoint[];
  stageKey: string;
  markers: React.RefObject<Map<string, L.Marker>>;
  onSelect: (id: string) => void;
}) {
  const map = useMap();
  const items = useMapItems(points);
  // New pins are on the map after this render: sort out their names again.
  useEffect(() => declutterLabels(map), [map, items]);
  return (
    <>
      {items.map((item) =>
        item.type === "cluster" ? (
          <Marker
            key={item.key}
            position={[item.lat, item.lng]}
            icon={clusterPin(item.points.length)}
            title={`${item.points.length} customers - click to zoom in`}
            eventHandlers={{
              click: () => {
                const bounds = L.latLngBounds(item.points.map((point) => [point.lat, point.lng] as [number, number]));
                // All on one spot: straight to the zoom that fans them out.
                if (bounds.getNorthEast().equals(bounds.getSouthWest())) map.setView(bounds.getCenter(), SPREAD_ZOOM);
                else map.fitBounds(bounds, { padding: [60, 60], maxZoom: SPREAD_ZOOM });
              },
            }}
          />
        ) : (
          <Marker
            key={item.key}
            position={[item.lat, item.lng]}
            icon={customerPin(!stageKey ? "customer" : item.point.done.includes(stageKey) ? "done" : "pending", item.point.name || item.point.bpNo)}
            title={item.point.name || item.point.bpNo}
            ref={(marker) => {
              if (marker) markers.current?.set(item.point.id, marker);
              else markers.current?.delete(item.point.id);
            }}
            eventHandlers={{ click: () => onSelect(item.point.id) }}
          >
            <Popup maxWidth={280}>
              <CustomerPopup point={item.point} highlight={stageKey} />
            </Popup>
          </Marker>
        ),
      )}
    </>
  );
}

/**
 * Customer names next to the pins from street level (zoom 16+), and only where they don't run
 * into another name: the rest show on hover / in the popup.
 */
function NameLabelsWhenZoomed() {
  const map = useMap();
  useEffect(() => {
    const run = () => declutterLabels(map);
    run();
    map.on("zoomend moveend", run);
    return () => {
      map.off("zoomend moveend", run);
    };
  }, [map]);
  return null;
}

/** Hide each name that would run into one already shown (the pin's hover still shows it). */
function declutterLabels(map: L.Map) {
  requestAnimationFrame(() => {
    const container = map.getContainer();
    const show = map.getZoom() >= 16;
    container.classList.toggle("hn-show-labels", show);
    if (!show) return;
    const labels = [...container.querySelectorAll<HTMLElement>(".hn-pin-label")];
    for (const label of labels) label.style.visibility = "";
    // Count badges stay readable: names give way to them too.
    const taken: DOMRect[] = [...container.querySelectorAll<HTMLElement>(".hn-map-cluster")].map((badge) => badge.getBoundingClientRect());
    // Other pins too: a name over someone else's pin hides it.
    const pins = [...container.querySelectorAll<HTMLElement>(".hn-map-pin")].map((pin) => ({ pin, box: pin.querySelector("svg")?.getBoundingClientRect() }));
    const overlaps = (box: DOMRect, other: DOMRect) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top;
    for (const label of labels) {
      const box = label.getBoundingClientRect();
      const own = label.closest(".hn-map-pin");
      const hit = taken.some((other) => overlaps(box, other)) || pins.some(({ pin, box: other }) => pin !== own && other && overlaps(box, other));
      if (hit) label.style.visibility = "hidden";
      else taken.push(box);
    }
  });
}

/** Name, project and every stage with done / pending, the chosen stage highlighted. */
function CustomerPopup({ point, highlight }: { point: CustomerMapPoint; highlight: string }) {
  const doneCount = MAP_STAGES.filter((stage) => point.done.includes(stage.key)).length;
  return (
    <div className="w-60 text-[13px]">
      <p className="font-semibold text-foreground">{point.name || "Unnamed customer"}</p>
      <p className="text-xs text-muted-foreground">
        BP: {point.bpNo || "-"}
        {point.projectName ? ` · ${point.projectName}` : ""}
      </p>
      <div className="mt-2 flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">Work done</span>
        <span className="tabular-nums text-muted-foreground">
          {doneCount} / {MAP_STAGES.length}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-green-600" style={{ width: `${(doneCount / MAP_STAGES.length) * 100}%` }} />
      </div>
      <ul className="mt-2 grid max-h-48 grid-cols-2 gap-x-3 gap-y-0.5 overflow-y-auto">
        {MAP_STAGES.map((stage) => {
          const done = point.done.includes(stage.key);
          return (
            <li
              key={stage.key}
              className={`flex items-center gap-1.5 text-xs ${stage.key === highlight ? "font-semibold" : ""} ${done ? "text-foreground" : "text-muted-foreground"}`}
            >
              <span
                className={`flex size-3.5 shrink-0 items-center justify-center rounded-full text-[9px] leading-none text-white ${done ? "bg-green-600" : "bg-slate-300"}`}
              >
                {done ? "✓" : ""}
              </span>
              <span className="truncate">{stage.label}</span>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 flex gap-3 border-t border-border pt-2">
        <Link href={`/customers/${point.id}`} className="font-medium text-primary hover:underline">
          Open customer
        </Link>
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${point.lat},${point.lng}`}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-primary hover:underline"
        >
          Directions
        </a>
      </div>
    </div>
  );
}

/** + / − in the top right (Leaflet's own control, placed out of the panel's way). */
function ZoomButtons() {
  const map = useMap();
  useEffect(() => {
    const control = L.control.zoom({ position: "topright" });
    control.addTo(map);
    return () => {
      control.remove();
    };
  }, [map]);
  return null;
}

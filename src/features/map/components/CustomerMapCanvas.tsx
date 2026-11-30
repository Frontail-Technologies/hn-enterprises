"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import L from "leaflet";
import { MapContainer, Marker, Popup, ScaleControl, TileLayer, useMap } from "react-leaflet";
import { MAP_STAGES, type CustomerMapPoint, type PinKind } from "../customer-map.types";
import { customerPin } from "./map-pins";

export type BaseLayer = "clean" | "street" | "satellite";

export const BASE_LAYERS: { id: BaseLayer; label: string }[] = [
  { id: "clean", label: "Clean" },
  { id: "street", label: "Detailed" },
  { id: "satellite", label: "Satellite" },
];

const INDIA_CENTER: [number, number] = [22.5, 80];
/** India with a little margin; the map can't be panned or zoomed out past it. */
const INDIA_BOUNDS = L.latLngBounds([5.5, 67.5], [37.8, 98]);

/** No zooming out further than all of India (panning is held by maxBounds on the map). */
function LockToIndia() {
  const map = useMap();
  useEffect(() => {
    const fit = () => map.setMinZoom(Math.max(map.getBoundsZoom(INDIA_BOUNDS, true), 3));
    fit();
    map.on("resize", fit);
    return () => {
      map.off("resize", fit);
    };
  }, [map]);
  return null;
}

type Tiles = { url: string; attribution: string; maxZoom: number; labels?: string };

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";

const TILES: Record<BaseLayer, Tiles> = {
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
    map.flyTo([point.lat, point.lng], Math.max(map.getZoom(), 17), { duration: 0.6 });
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
      maxBounds={INDIA_BOUNDS}
      maxBoundsViscosity={1}
      scrollWheelZoom zoomControl={false} className="h-full w-full">
      <TileLayer key={baseLayer} url={tiles.url} attribution={tiles.attribution} maxZoom={tiles.maxZoom} maxNativeZoom={tiles.maxZoom} />
      {tiles.labels ? <TileLayer key={`${baseLayer}-labels`} url={tiles.labels} maxNativeZoom={tiles.maxZoom} zIndex={2} /> : null}
      <ScaleControl position="bottomleft" imperial={false} />
      <LockToIndia />
      <ZoomButtons />
      <FitToPoints points={points} fitKey={fitKey} />
      <FlyToSelected point={selected} markers={markers} />
      <InvalidateOnResize watch={resizeKey} />
      <NameLabelsWhenZoomed />
      {points.map((point) => {
        const kind: PinKind = !stageKey ? "customer" : point.done.includes(stageKey) ? "done" : "pending";
        return (
          <Marker
            key={point.id}
            position={[point.lat, point.lng]}
            icon={customerPin(kind, point.name || point.bpNo)}
            title={point.name || point.bpNo}
            ref={(marker) => {
              if (marker) markers.current.set(point.id, marker);
              else markers.current.delete(point.id);
            }}
            eventHandlers={{ click: () => onSelect(point.id) }}
          >
            <Popup maxWidth={280}>
              <CustomerPopup point={point} highlight={stageKey} />
            </Popup>
          </Marker>
        );
      })}
    </MapContainer>
  );
}

/** Customer names next to the pins only from street level (zoom 15+), so a wide view stays readable. */
function NameLabelsWhenZoomed() {
  const map = useMap();
  useEffect(() => {
    const update = () => map.getContainer().classList.toggle("hn-show-labels", map.getZoom() >= 15);
    update();
    map.on("zoomend", update);
    return () => {
      map.off("zoomend", update);
    };
  }, [map]);
  return null;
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

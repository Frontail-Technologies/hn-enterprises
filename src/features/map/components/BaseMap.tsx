"use client";

import { useEffect } from "react";
import L from "leaflet";
import { TileLayer, useMap } from "react-leaflet";
import "maplibre-gl/dist/maplibre-gl.css";

/**
 * The map background, shared by the Customers map and the MDPE Network Map. All free for
 * business use, no API key (OpenStreetMap data):
 * - Clean: VersaTiles Colorful (vector), very plain so pins and pipelines stand out.
 * - Detailed: OpenFreeMap Liberty (vector), buildings, bus stops, closest to Google.
 * - All names: OpenStreetMap standard (images), every lane and shop name, to find a house.
 * - Satellite: Esri imagery with road and place names on top.
 */
export type BaseLayer = "clean" | "detailed" | "names" | "satellite";

export const BASE_LAYERS: { id: BaseLayer; label: string }[] = [
  { id: "clean", label: "Clean" },
  { id: "detailed", label: "Detailed" },
  { id: "names", label: "All names" },
  { id: "satellite", label: "Satellite" },
];

type Tiles =
  | { kind: "vector"; style: string; attribution: string }
  | { kind: "raster"; url: string; attribution: string; maxZoom: number; overlays?: string[] };

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const TILES: Record<BaseLayer, Tiles> = {
  clean: {
    kind: "vector",
    style: "https://tiles.versatiles.org/assets/styles/colorful/style.json",
    attribution: `<a href="https://versatiles.org">VersaTiles</a> ${OSM}`,
  },
  detailed: {
    kind: "vector",
    style: "https://tiles.openfreemap.org/styles/liberty",
    attribution: `<a href="https://openfreemap.org">OpenFreeMap</a> ${OSM}`,
  },
  names: {
    kind: "raster",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: OSM,
    maxZoom: 19,
  },
  satellite: {
    kind: "raster",
    url: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`,
    overlays: [`${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`, `${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`],
    attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics",
    maxZoom: 19,
  },
};

/** The chosen background inside a react-leaflet MapContainer. */
export function BaseMapLayer({ layer }: { layer: BaseLayer }) {
  const tiles = TILES[layer] ?? TILES.clean;
  if (tiles.kind === "vector") return <VectorTiles key={layer} style={tiles.style} attribution={tiles.attribution} />;
  return (
    <>
      <TileLayer key={layer} url={tiles.url} attribution={tiles.attribution} maxZoom={19} maxNativeZoom={tiles.maxZoom} />
      {(tiles.overlays ?? []).map((url) => (
        <TileLayer key={`${layer}-${url}`} url={url} maxZoom={19} maxNativeZoom={tiles.maxZoom} zIndex={2} />
      ))}
    </>
  );
}

/** A vector style drawn by MapLibre under Leaflet (loaded on first use, client only). */
function VectorTiles({ style, attribution }: { style: string; attribution: string }) {
  const map = useMap();
  useEffect(() => {
    let layer: L.Layer | null = null;
    let cancelled = false;
    void import("@maplibre/maplibre-gl-leaflet").then(({ maplibreGL }) => {
      if (cancelled) return;
      layer = maplibreGL({ style, attributionControl: false } as never);
      layer.getAttribution = () => attribution;
      layer.addTo(map);
    });
    return () => {
      cancelled = true;
      layer?.remove();
    };
  }, [map, style, attribution]);
  return null;
}

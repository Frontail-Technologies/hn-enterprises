import { useQuery } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { apiRequest } from "@/lib/api-client";
import type { CatalogueItem, CatalogueKind, IsometricPipeSize } from "./catalogue";

/**
 * The isometric drawing's material comes from the stock master (docs/MATERIALS_AND_SYMBOLS_PLAN.md):
 * each material says how it is drawn (`drawing`). Drawing items keep the material's id
 * (step.variant = "m:<id>"), so a rename or archive never breaks a drawing. This module holds the
 * loaded materials and uploaded symbols for the (synchronous) drawing code; `useDrawingRegistry`
 * loads them and re-renders when they arrive. (No customer-module imports here: catalogue.ts,
 * fittings.ts and the customer mappers import each other through this file.)
 */
export type MaterialDrawing = {
  symbol: string;
  size?: string;
  toSize?: string;
  role: "onPipe" | "elbow" | "tee" | "straight";
  group: string;
  auto?: "giPipe" | "giElbow" | "giTee" | "reducerElbow" | "reducerTee" | "reducerSocket" | "meterAdapter" | "meterClamp" | "warningPlate";
};
export type StockMaterialRow = { id: string; name: string; unit: string; category: string | null; drawing?: MaterialDrawing | null; archivedAt?: string | null };
export type UploadedSymbol = { id: string; name: string; fileUrl: string; turns: boolean; scale: string | number; tint: "asImage" | "pipeColour" };

/** Picker group of what the drawing counts by itself (not picked). */
export const AUTO_GROUP = "Counted by the drawing";
export const MATERIAL_CODE = "m:";
/** Name compared without case and spaces (as fittings.ts materialKey, which imports this module's users). */
const materialKey = (name: string) => name.replace(/\s+/g, "").toLowerCase();

let rows: StockMaterialRow[] = [];
let byId = new Map<string, StockMaterialRow>();
let uploads = new Map<string, UploadedSymbol>();
let version = 0;
const listeners = new Set<() => void>();

export function setDrawingRegistry(materials: StockMaterialRow[], symbols: UploadedSymbol[]) {
  rows = materials;
  byId = new Map(materials.map((row) => [row.id, row]));
  uploads = new Map(symbols.map((symbol) => [symbol.id, symbol]));
  version += 1;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Loads the stock materials and uploaded symbols; re-renders the caller when they change. */
export function useDrawingRegistry() {
  const materials = useQuery({ queryKey: ["customers", "fitting-materials"], queryFn: () => apiRequest<StockMaterialRow[]>("/customers/fitting-materials?includeArchived=1"), staleTime: 5 * 60_000 });
  const symbols = useQuery({ queryKey: ["drawing-symbols"], queryFn: () => apiRequest<UploadedSymbol[]>("/drawing-symbols"), staleTime: 5 * 60_000 });
  useEffect(() => {
    if (materials.data && symbols.data) setDrawingRegistry(materials.data, symbols.data);
  }, [materials.data, symbols.data]);
  return useSyncExternalStore(subscribe, () => version, () => 0);
}

/** The material behind a "m:<id>" code. */
export const registryMaterial = (code: string | undefined) => (code?.startsWith(MATERIAL_CODE) ? byId.get(code.slice(MATERIAL_CODE.length)) : undefined);
export const uploadedSymbol = (id: string) => uploads.get(id);
export const registryLoaded = () => rows.length > 0;

/** "builtin:fitting:RE" -> kind fitting + the code prefix its tag comes from. */
const TAG_PREFIX: Record<string, string> = { MF: "mfElbow", RE: "redElbow", RT: "redTee", RC: "redCoupler", RS: "redSocket", F: "" };
export function builtinOf(symbol: string): { kind: CatalogueKind; code?: string } | null {
  const [source, kind, tag] = symbol.split(":");
  if (source !== "builtin" || !kind || kind === "auto") return null;
  return { kind: kind as CatalogueKind, code: kind === "fitting" ? TAG_PREFIX[tag ?? "F"] ?? "" : undefined };
}

/** A material as a drawing item (the picker's and the sheet's view of it). */
export function materialItem(row: StockMaterialRow, fieldByName: Map<string, string | undefined>): CatalogueItem | undefined {
  const drawing = row.drawing;
  if (!drawing) return undefined;
  const builtin = builtinOf(drawing.symbol);
  return {
    code: `${MATERIAL_CODE}${row.id}`,
    kind: builtin?.kind ?? "accessory",
    name: row.name,
    group: drawing.group as CatalogueItem["group"],
    size: drawing.size as IsometricPipeSize | undefined,
    field: fieldByName.get(materialKey(row.name)),
    replaces: drawing.role === "onPipe" ? undefined : drawing.role,
  };
}

/** Picker items: drawn materials that are not archived and not counted by the drawing itself. */
export const pickableMaterials = () => rows.filter((row) => row.drawing && !row.archivedAt && row.drawing.group !== AUTO_GROUP);

/** The stock name of what the drawing counts itself ("1/2" GI ELBOW"...), or undefined when no material has that role. */
export function autoMaterialName(auto: NonNullable<MaterialDrawing["auto"]>, size?: string, toSize?: string) {
  const match = rows.find((row) => row.drawing?.auto === auto && (!size || row.drawing.size === size) && (!toSize || row.drawing.toSize === toSize) && !row.archivedAt);
  return match?.name;
}

/** Loads the drawing registry once for the whole app (reports and sheets drawn anywhere use it). */
export function DrawingRegistryLoader() {
  useDrawingRegistry();
  return null;
}

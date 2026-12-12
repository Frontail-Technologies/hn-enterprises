"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import { apiRequest } from "@/lib/api-client";
import { drawingRegistryVersion, setDrawingRegistry, subscribeDrawingRegistry, type StockMaterialRow, type UploadedSymbol } from "./drawing-registry";

/**
 * Loads the stock materials and uploaded symbols into the drawing registry and re-renders the
 * caller when they change. (Kept apart from drawing-registry.ts, which server pages import too.)
 */
export function useDrawingRegistry() {
  const materials = useQuery({ queryKey: ["customers", "fitting-materials"], queryFn: () => apiRequest<StockMaterialRow[]>("/customers/fitting-materials?includeArchived=1"), staleTime: 5 * 60_000 });
  const symbols = useQuery({ queryKey: ["drawing-symbols"], queryFn: () => apiRequest<UploadedSymbol[]>("/drawing-symbols"), staleTime: 5 * 60_000 });
  useEffect(() => {
    if (materials.data && symbols.data) setDrawingRegistry(materials.data, symbols.data);
  }, [materials.data, symbols.data]);
  return useSyncExternalStore(subscribeDrawingRegistry, drawingRegistryVersion, () => 0);
}

/** Loads the drawing registry once for the whole app (reports and sheets drawn anywhere use it). */
export function DrawingRegistryLoader() {
  useDrawingRegistry();
  return null;
}

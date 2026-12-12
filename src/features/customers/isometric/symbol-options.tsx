"use client";

import type { CatalogueKind } from "./catalogue";
import { builtinOf, type UploadedSymbol } from "./drawing-registry";
import { itemSymbol } from "./symbols";
import { SymbolShapes } from "./ToolMark";

/** The app's own drawing symbols, as a material's `drawing.symbol` names them. */
export const BUILTIN_SYMBOLS: { key: string; label: string }[] = [
  { key: "builtin:valve", label: "Ball valve" },
  { key: "builtin:appliance", label: "Appliance valve (A arrow)" },
  { key: "builtin:regulator", label: "Regulator" },
  { key: "builtin:meter", label: "Meter" },
  { key: "builtin:socket", label: "Coupling / socket (S)" },
  { key: "builtin:union", label: "Union (U)" },
  { key: "builtin:plug", label: "Plug (P)" },
  { key: "builtin:clamp", label: "Clamp (C)" },
  { key: "builtin:nipple", label: "Nipple (N)" },
  { key: "builtin:gutka", label: "Gutka (G)" },
  { key: "builtin:rccGuard", label: "RCC guard" },
  { key: "builtin:accessory", label: "Accessory (X)" },
  { key: "builtin:fitting:MF", label: "M/F elbow (MF tag)" },
  { key: "builtin:fitting:RE", label: "Reducer elbow (RE tag)" },
  { key: "builtin:fitting:RT", label: "Reducer tee (RT tag)" },
  { key: "builtin:fitting:RC", label: "Reducer coupler" },
  { key: "builtin:fitting:RS", label: "Reducer socket" },
  { key: "builtin:fitting:F", label: "Other joint fitting (F tag)" },
  { key: "builtin:auto", label: "No symbol (counted by the drawing)" },
];

/** A symbol drawn small, for pickers and lists: a built-in key, or an uploaded symbol. */
export function SymbolPreview({ symbol, upload, size = 36 }: { symbol: string; upload?: UploadedSymbol; size?: number }) {
  const builtin = builtinOf(symbol);
  return (
    <svg width={size} height={size} viewBox="-14 -14 28 28" aria-hidden="true" className="shrink-0 rounded border border-border bg-white">
      {builtin ? (
        (() => {
          const drawn = itemSymbol(builtin.kind as CatalogueKind, builtin.code);
          return (
            <>
              {drawn.turns ? <line x1={-13} y1={0} x2={13} y2={0} stroke="#64748b" strokeWidth={1.2} /> : null}
              <SymbolShapes shapes={drawn.shapes} stroke="#1d4ed8" fill="#dbeafe" />
            </>
          );
        })()
      ) : upload ? (
        <image href={upload.fileUrl} x={-12} y={-12} width={24} height={24} preserveAspectRatio="xMidYMid meet" />
      ) : (
        <text x={0} y={4} textAnchor="middle" fontSize={9} fill="#94a3b8">
          -
        </text>
      )}
    </svg>
  );
}

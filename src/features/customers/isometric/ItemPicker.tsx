"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { CATALOGUE, catalogueItem, stockItem, type CatalogueItem, type IsometricPipeSize } from "./catalogue";
import { MATERIAL_CODE, pickableMaterials, registryLoaded } from "./drawing-registry";
import { useDrawingRegistry } from "./drawing-registry-hooks";
import { materialKey } from "../fittings/fittings";
import { useFittingMaterials } from "../fittings/useFittingMaterials";
import { ToolMark } from "./ToolMark";

/** Usual group order; groups set on materials that are not here show after them, then "Others". */
const GROUPS: string[] = ["Valves", "Regulator & meter", "Fittings", "Nipples", "Joint fittings", "Supports & guard", "Others"];
const SIZE_FILTERS: { value: IsometricPipeSize | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "1/2", label: '1/2"' },
  { value: "3/4", label: '3/4"' },
  { value: "1", label: '1"' },
];

/**
 * Pick the material to put on the drawing: the issue slip's items with their sizes and symbols,
 * grouped, with a search. Sized items show the line's size first (`size`); the size chips filter.
 */
export function ItemPicker({
  size,
  onPick,
  onClose,
  className,
  style,
}: {
  size?: IsometricPipeSize;
  onPick: (item: CatalogueItem) => void;
  onClose: () => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<IsometricPipeSize | "all">(size ?? "all");
  const box = useRef<HTMLDivElement>(null);

  // Esc or a click outside closes it.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onDown = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown, true);
    };
  }, [onClose]);

  // The stock master's materials, as each was set up for the drawing (Inventory -> material ->
  // "Isometric drawing"); a fitting with no drawing settings shows under "Others" as a tagged item.
  const registry = useDrawingRegistry();
  const { data: stock = [] } = useFittingMaterials();
  const all = useMemo(() => {
    void registry;
    if (!registryLoaded()) {
      // Not loaded yet (or an older server): the built-in list.
      const known = new Set(CATALOGUE.map((item) => materialKey(item.name)));
      const automatic = /GI ELBOW|GI TEE|METER ADAPTER|METER CLAMP/i;
      return [...CATALOGUE, ...stock.filter((row) => !known.has(materialKey(row.name)) && !automatic.test(row.name)).map((row) => stockItem(row.name))];
    }
    const drawn = pickableMaterials();
    const drawnIds = new Set(drawn.map((row) => row.id));
    const items = drawn.map((row) => catalogueItem(`${MATERIAL_CODE}${row.id}`)).filter((item): item is CatalogueItem => Boolean(item));
    const others = stock
      .filter((row) => !drawnIds.has(row.id) && !row.drawing && !row.archivedAt)
      .map((row) => ({ ...stockItem(row.name), code: `${MATERIAL_CODE}${row.id}` }));
    return [...items, ...others];
  }, [registry, stock]);

  const items = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((item) => {
      // Items without a size (regulators, meter, guard...) always show.
      if (filter !== "all" && item.size && item.size !== filter) return false;
      const text = `${item.name} ${item.group} ${item.kind}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [query, filter, all]);

  return (
    <div
      ref={box}
      role="dialog"
      aria-label="Pick a material"
      data-iso-menu
      className={cn("z-40 flex max-h-[420px] w-[330px] flex-col overflow-hidden rounded-lg border border-border bg-popover text-sm shadow-floating", className)}
      style={style}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="space-y-2 border-b border-border p-2">
        <div className="flex items-center gap-1.5 rounded-md border border-input px-2">
          <MagnifyingGlassIcon size={14} className="text-muted-foreground" />
          <input
            autoFocus
            className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none"
            placeholder="Search: valve, nipple 3/4, regulator..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Enter" && items[0]) onPick(items[0]);
            }}
          />
          <button type="button" aria-label="Close" className="text-muted-foreground hover:text-foreground" onClick={onClose}>
            <XIcon size={14} />
          </button>
        </div>
        <div className="flex gap-1">
          {SIZE_FILTERS.map((chip) => (
            <button
              key={chip.value}
              type="button"
              onClick={() => setFilter(chip.value)}
              className={cn(
                "rounded-md border px-2 py-0.5 text-xs",
                filter === chip.value ? "border-primary bg-primary-soft font-semibold text-primary" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1">
        {[...GROUPS.filter((group) => group !== "Others"), ...new Set(items.map((item) => item.group).filter((group) => !GROUPS.includes(group))), "Others"].map((group) => {
          const rows = items.filter((item) => item.group === group);
          if (!rows.length) return null;
          return (
            <div key={group} className="py-1">
              <p className="px-2 pb-1 text-[11px] font-semibold text-muted-foreground uppercase">{group}</p>
              {rows.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => onPick(item)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted"
                >
                  <span className="grid size-6 shrink-0 place-items-center text-foreground">
                    <ToolMark kind={item.kind} code={item.code} size={18} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  {item.replaces ? <span className="text-[10px] text-muted-foreground">at a joint</span> : null}
                </button>
              ))}
            </div>
          );
        })}
        {!items.length ? <p className="p-4 text-center text-xs text-muted-foreground">Nothing matches.</p> : null}
      </div>
    </div>
  );
}

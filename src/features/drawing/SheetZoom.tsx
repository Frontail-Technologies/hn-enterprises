"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CornersOutIcon, MagnifyingGlassMinusIcon, MagnifyingGlassPlusIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 4;
const clampZoom = (value: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value * 100) / 100));

/** A4 portrait at 96 dpi (the isometric sheet). */
const A4 = { width: 794, height: 1123 };

/**
 * A drawing sheet with zoom: 100% fits the space (the whole page, or its width
 * with `fit="width"`); Ctrl + scroll or the buttons zoom in to read details.
 * `sheetWidth` / `sheetHeight` give the page's shape (default A4 portrait).
 */
export function SheetZoom({
  children,
  fit = "page",
  sheetWidth = A4.width,
  sheetHeight = A4.height,
  maxWidth = sheetWidth,
  className,
}: {
  children: ReactNode;
  fit?: "page" | "width";
  sheetWidth?: number;
  sheetHeight?: number;
  maxWidth?: number;
  className?: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 800, h: 600 });
  const [zoom, setZoom] = useState(1);
  const anchor = useRef<{ x: number; y: number; screenX: number; screenY: number } | null>(null);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setBox({ w: element.clientWidth, h: element.clientHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const pad = 32;
  const byWidth = Math.min(box.w - pad, maxWidth);
  const base = fit === "page" ? Math.min(byWidth, ((box.h - pad) * sheetWidth) / sheetHeight) : byWidth;
  const width = Math.max(base, 200) * zoom;

  const zoomTo = (next: number, screenX?: number, screenY?: number) => {
    const element = scroller.current;
    const value = clampZoom(next);
    if (!element || value === zoom) return;
    const sx = screenX ?? element.clientWidth / 2;
    const sy = screenY ?? element.clientHeight / 2;
    // Remember the spot under the mouse as a fraction of the sheet, to keep it there.
    anchor.current = { x: (element.scrollLeft + sx) / zoom, y: (element.scrollTop + sy) / zoom, screenX: sx, screenY: sy };
    setZoom(value);
  };

  useEffect(() => {
    const element = scroller.current;
    const pinned = anchor.current;
    if (!element || !pinned) return;
    element.scrollLeft = pinned.x * zoom - pinned.screenX;
    element.scrollTop = pinned.y * zoom - pinned.screenY;
    anchor.current = null;
  }, [zoom]);

  const wheel = useRef<(event: WheelEvent) => void>(() => {});
  useEffect(() => {
    wheel.current = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = scroller.current?.getBoundingClientRect();
      if (!rect) return;
      zoomTo(zoom * Math.exp(-event.deltaY * 0.0025), event.clientX - rect.left, event.clientY - rect.top);
    };
  });
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const listener = (event: WheelEvent) => wheel.current(event);
    element.addEventListener("wheel", listener, { passive: false });
    return () => element.removeEventListener("wheel", listener);
  }, []);

  return (
    <div className={cn("relative min-h-0 min-w-0 overflow-hidden", className)}>
      <div ref={scroller} className="absolute inset-0 overflow-auto">
        <div className="flex min-h-full min-w-full items-start justify-center p-4" style={{ width: Math.max(width + pad, box.w) }}>
          <div style={{ width }} className="shrink-0">
            {children}
          </div>
        </div>
      </div>
      <div className="absolute right-4 bottom-4 flex items-center gap-0.5 rounded-lg border border-border bg-white/95 p-1 shadow-card">
        <button type="button" aria-label="Zoom out" title="Zoom out (Ctrl + scroll)" className="grid size-7 place-items-center rounded-md hover:bg-muted" onClick={() => zoomTo(zoom / 1.25)}>
          <MagnifyingGlassMinusIcon size={16} />
        </button>
        <button type="button" title="Fit" className="min-w-12 rounded-md px-1 text-xs font-semibold tabular-nums hover:bg-muted" onClick={() => setZoom(1)}>
          {Math.round(zoom * 100)}%
        </button>
        <button type="button" aria-label="Zoom in" title="Zoom in (Ctrl + scroll)" className="grid size-7 place-items-center rounded-md hover:bg-muted" onClick={() => zoomTo(zoom * 1.25)}>
          <MagnifyingGlassPlusIcon size={16} />
        </button>
        <button type="button" aria-label="Fit the sheet" title="Fit the sheet" className="grid size-7 place-items-center rounded-md hover:bg-muted" onClick={() => setZoom(1)}>
          <CornersOutIcon size={16} />
        </button>
      </div>
    </div>
  );
}

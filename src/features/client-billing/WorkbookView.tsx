"use client";

import { useMemo, useState, type CSSProperties } from "react";
import type { Cell as XlCell, Workbook, Worksheet } from "exceljs";
import { MagnifyingGlassMinusIcon, MagnifyingGlassPlusIcon } from "@phosphor-icons/react";
import { UnderlineTabs } from "@/components/shared/UnderlineTabs";
import { FullViewPortal } from "@/components/shared/table/FullViewPortal";
import { FullViewToggleButton } from "@/components/shared/table/FullViewToggleButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { EditableCell } from "./ra-excel";

/**
 * A workbook shown the way Excel shows it: column letters, row numbers, grid lines, the cells' own
 * borders, bold, fills, merged cells and column widths, with the sheet tabs on top. Cells of
 * `editable` (a draft bill's current quantities) can be typed in.
 */

const colName = (index: number) => {
  let name = "";
  let n = index;
  while (n > 0) {
    const rest = (n - 1) % 26;
    name = String.fromCharCode(65 + rest) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
};

const us = (places: number, min = 0) => new Intl.NumberFormat("en-US", { minimumFractionDigits: min, maximumFractionDigits: places });

/** The cell's value as Excel would print it (formula results, its number format). */
function shown(cell: XlCell): string {
  let value: unknown = cell.value;
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const record = value as unknown as Record<string, unknown>;
    // A formula's result (exceljs keeps a 0 result only on cell.result).
    if ("formula" in record || "sharedFormula" in record) value = (cell as unknown as { result?: unknown }).result ?? record.result ?? "";
    else if ("richText" in record) value = (record.richText as { text: string }[]).map((part) => part.text).join("");
  }
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toLocaleDateString("en-GB");
  if (typeof value === "number") {
    const format = cell.numFmt ?? "";
    if (format.includes("%")) return `${us(format.includes(".00") ? 2 : 0, format.includes(".00") ? 2 : 0).format(value * 100)}%`;
    if (format.includes(".00")) return us(2, 2).format(value);
    if (format.includes(".###")) return us(3).format(value);
    return us(10).format(value);
  }
  return String(value);
}

type Span = { rows: number; cols: number };

function layout(sheet: Worksheet) {
  const spans = new Map<string, Span>();
  const hidden = new Set<string>();
  for (const range of (sheet.model as { merges?: string[] }).merges ?? []) {
    const [from, to] = range.split(":");
    const a = sheet.getCell(from);
    const b = sheet.getCell(to);
    const top = Number(a.row);
    const left = Number(a.col);
    const bottom = Number(b.row);
    const right = Number(b.col);
    spans.set(`${top}:${left}`, { rows: bottom - top + 1, cols: right - left + 1 });
    for (let r = top; r <= bottom; r += 1) for (let c = left; c <= right; c += 1) if (r !== top || c !== left) hidden.add(`${r}:${c}`);
  }
  const columns = Math.max(sheet.columnCount, 1);
  const widths = Array.from({ length: columns }, (_, index) => Math.round(((sheet.getColumn(index + 1).width ?? 9) * 7 + 6)));
  return { spans, hidden, rows: Math.max(sheet.rowCount, 1), columns, widths };
}

function cellStyle(cell: XlCell): CSSProperties {
  const style: CSSProperties = {};
  const border = cell.border;
  if (border?.top) style.borderTop = "1px solid #222";
  if (border?.bottom) style.borderBottom = "1px solid #222";
  if (border?.left) style.borderLeft = "1px solid #222";
  if (border?.right) style.borderRight = "1px solid #222";
  if (cell.font?.bold) style.fontWeight = 700;
  if (cell.font?.size) style.fontSize = `${Math.round(cell.font.size * 1.25)}px`;
  const fill = cell.fill as { fgColor?: { argb?: string } } | undefined;
  if (fill?.fgColor?.argb) style.background = `#${fill.fgColor.argb.slice(2)}`;
  const align = cell.alignment;
  if (align?.horizontal === "center" || align?.horizontal === "centerContinuous") style.textAlign = "center";
  else if (align?.horizontal === "right" || typeof cell.value === "number" || (cell.value && typeof cell.value === "object" && "formula" in (cell.value as object) && typeof (cell as unknown as { result?: unknown }).result === "number")) style.textAlign = "right";
  // Wrapped text stays in its cell (as Excel); unwrapped text runs over empty neighbours.
  if (align?.wrapText === false) style.whiteSpace = "nowrap";
  else Object.assign(style, { whiteSpace: "pre-wrap", overflowWrap: "anywhere", overflow: "hidden" });
  return style;
}

export function WorkbookView({
  workbook,
  sheet,
  onSheet,
  editable = {},
  typed = {},
  onType,
  className,
}: {
  workbook: Workbook;
  sheet: string;
  onSheet: (name: string) => void;
  editable?: Record<string, EditableCell>;
  typed?: Record<string, number>;
  onType?: (breakupId: string, value: number | undefined) => void;
  className?: string;
}) {
  const sheets = workbook.worksheets;
  const active = sheets.find((item) => item.name === sheet) ?? sheets[0];
  const grid = useMemo(() => (active ? layout(active) : null), [active]);
  const [selected, setSelected] = useState<string>("A1");
  const [zoom, setZoom] = useState(1);
  const [fullView, setFullView] = useState(false);
  if (!active || !grid) return null;
  const selectedCell = active.getCell(selected);
  const selectedFormula = (() => {
    const value = selectedCell.value as unknown;
    if (value && typeof value === "object" && "formula" in (value as Record<string, unknown>)) return `=${(value as { formula: string }).formula}`;
    return shown(selectedCell);
  })();

  const zoomBy = (step: number) => setZoom((current) => Math.min(1.6, Math.max(0.6, Math.round((current + step) * 10) / 10)));
  const editing = Boolean(onType) && Object.keys(editable).length > 0;

  return (
    <FullViewPortal active={fullView} onExit={() => setFullView(false)}>
    <div className={cn("flex min-h-0 flex-col overflow-hidden rounded-card border border-border bg-card", fullView ? "h-full flex-1" : className)}>
      {/* Sheet tabs (on top, so every sheet is in reach without scrolling the page) + zoom / full view */}
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-2 pt-1">
        <div className="min-w-0 flex-1">
          <UnderlineTabs
            items={sheets.map((item) => ({ id: item.name, label: item.name.trim() }))}
            active={active.name}
            onChange={(name) => {
              onSheet(name);
              setSelected("A1");
            }}
          />
        </div>
        <div className="flex shrink-0 items-center gap-0.5 pb-1">
          <Button type="button" variant="ghost" size="icon-xs" aria-label="Zoom out" title="Zoom out" disabled={zoom <= 0.6} onClick={() => zoomBy(-0.1)}>
            <MagnifyingGlassMinusIcon size={13} />
          </Button>
          <Button type="button" variant="ghost" size="xs" className="w-12 tabular-nums" title="Reset zoom" onClick={() => setZoom(1)}>
            {Math.round(zoom * 100)}%
          </Button>
          <Button type="button" variant="ghost" size="icon-xs" aria-label="Zoom in" title="Zoom in" disabled={zoom >= 1.6} onClick={() => zoomBy(0.1)}>
            <MagnifyingGlassPlusIcon size={13} />
          </Button>
          <FullViewToggleButton active={fullView} onToggle={() => setFullView((current) => !current)} />
        </div>
      </div>
      {/* Name box + formula bar */}
      <div className="flex shrink-0 items-center border-b border-border bg-muted/40 text-xs">
        <span className="w-20 shrink-0 border-r border-border px-3 py-1.5 font-semibold text-foreground tabular-nums">{selected}</span>
        <span className="px-2 font-semibold text-muted-foreground italic">fx</span>
        <span className="min-w-0 flex-1 truncate py-1.5 pr-2 font-mono text-foreground select-text">{selectedFormula}</span>
        {editing ? (
          <span className="hidden shrink-0 items-center gap-3 pr-3 text-muted-foreground md:flex">
            <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-sm border border-border bg-[#fff8db]" /> can be typed</span>
            <span className="text-[#1d4ed8]">from app work</span>
            <span className="text-[#c2410c]">typed</span>
          </span>
        ) : null}
      </div>

      <div className="ra-print-area min-h-0 flex-1 overflow-auto bg-muted/20">
        <table
          className="border-collapse bg-white font-[Arial,sans-serif] text-[12.5px] text-black"
          style={{ tableLayout: "fixed", width: 40 + grid.widths.reduce((sum, width) => sum + width, 0), zoom }}
        >
          <colgroup>
            <col style={{ width: 40 }} />
            {grid.widths.map((width, index) => (
              <col key={index} style={{ width }} />
            ))}
          </colgroup>
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="sticky left-0 z-20 border border-border bg-muted" />
              {grid.widths.map((_, index) => (
                <th key={index} className={cn("border border-border bg-muted py-0.5 font-sans text-[11px] font-medium text-muted-foreground", selected.replace(/\d+/g, "") === colName(index + 1) && "bg-primary-soft font-semibold text-primary")}>
                  {colName(index + 1)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: grid.rows }, (_, r) => {
              const row = r + 1;
              const height = active.getRow(row).height;
              return (
                <tr key={row} style={height ? { height: Math.round(height * 1.33) } : undefined}>
                  <td className={cn("sticky left-0 z-[5] border border-border bg-muted text-center font-sans text-[11px] font-medium text-muted-foreground", Number(selected.replace(/\D+/g, "")) === row && "bg-primary-soft font-semibold text-primary")}>{row}</td>
                  {Array.from({ length: grid.columns }, (_, c) => {
                    const column = c + 1;
                    if (grid.hidden.has(`${row}:${column}`)) return null;
                    const span = grid.spans.get(`${row}:${column}`);
                    const address = `${colName(column)}${row}`;
                    const cell = active.getCell(row, column);
                    const edit = editable[`${active.name}!${address}`];
                    const isSelected = selected === address;
                    return (
                      <td
                        key={column}
                        rowSpan={span?.rows}
                        colSpan={span?.cols}
                        onClick={() => setSelected(address)}
                        style={cellStyle(cell)}
                        className={cn(
                          "border border-[#e1e1e1] px-1 py-[1px] align-middle leading-snug",
                          edit && onType && "bg-[#fff8db]",
                          edit?.from === "typed" && "text-[#c2410c]",
                          edit?.from === "measure" && "text-[#1d4ed8]",
                          isSelected && "outline-2 -outline-offset-2 outline-primary",
                        )}
                      >
                        {edit && onType && isSelected ? (
                          <Input
                            autoFocus
                            type="number"
                            step="any"
                            defaultValue={typed[edit.breakupId] ?? (shown(cell) === "0" ? "" : String(Number(String(shown(cell)).replace(/,/g, "")) || ""))}
                            className="h-5 rounded-none border-0 bg-white px-0 text-right text-[12.5px] focus-visible:ring-0 md:text-[12.5px]"
                            onBlur={(event) => onType(edit.breakupId, event.target.value === "" ? undefined : Number(event.target.value))}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                // As Excel: Enter keeps the number and goes to the cell below.
                                (event.target as HTMLInputElement).blur();
                                setSelected(`${colName(column)}${row + 1}`);
                              }
                              if (event.key === "Escape") setSelected("A1");
                            }}
                          />
                        ) : (
                          shown(cell)
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
    </FullViewPortal>
  );
}

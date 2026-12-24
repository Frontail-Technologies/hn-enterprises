"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CaretDownIcon, CaretRightIcon, CaretUpIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { FullViewPortal } from "./FullViewPortal";
import { FullViewToggleButton } from "./FullViewToggleButton";
import { SectionTablePrintButton, type TablePrint } from "./SectionTablePrint";

/**
 * A report-style table: column groups over the headings (e.g. "Quantity" over Previous / This bill /
 * Cumulative), rows in sections with their own heading and subtotal (collapsible), a total row, and
 * nothing cut off - text wraps, and every column can be widened by dragging its heading's edge (kept
 * per `storageKey`). For bill sheets and summaries; long searchable lists use ListTable.
 */

export type SectionColumn<T> = {
  id: string;
  header: ReactNode;
  /** Heading spanning this column and its neighbours with the same group. */
  group?: string;
  align?: "start" | "center" | "end";
  /** Starting width in px (default 120). */
  width?: number;
  /** Stays in view when scrolling sideways (first columns only). */
  pin?: boolean;
  cell: (row: T) => ReactNode;
  /** Plain text of the cell, for the search box. */
  text?: (row: T) => string;
  /** Value to sort by when its heading is clicked (rows sort inside their section). */
  sort?: (row: T) => string | number;
};

export type TableSection<T> = {
  id: string;
  /** Section heading row (none: the rows follow straight on). */
  title?: ReactNode;
  /** Shown on the heading row, under the columns (e.g. the section's totals). */
  summary?: Record<string, ReactNode>;
  rows: T[];
  /** Subtotal row under the section. */
  subtotal?: Record<string, ReactNode>;
  /** Strong rows (e.g. "Net payable"). */
  strong?: (row: T) => boolean;
};

const alignClass = (align?: "start" | "center" | "end") => (align === "end" ? "text-right" : align === "center" ? "text-center" : "text-left");

function readWidths(key?: string): Record<string, number> {
  if (!key || typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(`section-table:${key}`) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
}

export function SectionTable<T extends { id: string }>({
  columns,
  sections,
  total,
  storageKey,
  searchPlaceholder,
  empty = "Nothing to show.",
  toolbar,
  maxHeightClassName = "max-h-[calc(100vh-260px)]",
  className,
  print,
}: {
  columns: SectionColumn<T>[];
  sections: TableSection<T>[];
  total?: Record<string, ReactNode>;
  storageKey?: string;
  /** Shows a search box (matches the columns' `text`). */
  searchPlaceholder?: string;
  empty?: string;
  toolbar?: ReactNode;
  maxHeightClassName?: string;
  className?: string;
  /** Shows Print: the table (or the screen's own document) as a PDF, preview first. */
  print?: TablePrint;
}) {
  const [widths, setWidths] = useState<Record<string, number>>(() => readWidths(storageKey));
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set());
  const [search, setSearch] = useState("");
  const [fullView, setFullView] = useState(false);
  const [sortBy, setSortBy] = useState<{ id: string; desc: boolean } | null>(null);
  const drag = useRef<{ id: string; startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    if (storageKey) window.localStorage.setItem(`section-table:${storageKey}`, JSON.stringify(widths));
  }, [storageKey, widths]);

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const current = drag.current;
      if (!current) return;
      setWidths((all) => ({ ...all, [current.id]: Math.max(60, Math.round(current.startWidth + event.clientX - current.startX)) }));
    };
    const up = () => {
      drag.current = null;
      document.body.style.cursor = "";
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, []);

  const widthOf = (column: SectionColumn<T>) => widths[column.id] ?? column.width ?? 120;
  // Left offsets of the pinned columns (they must come first).
  const pinLeft = useMemo(() => {
    const left: Record<string, number> = {};
    let x = 0;
    for (const column of columns) {
      if (!column.pin) break;
      left[column.id] = x;
      x += widths[column.id] ?? column.width ?? 120;
    }
    return left;
  }, [columns, widths]);
  const pinStyle = (column: SectionColumn<T>) => (column.id in pinLeft ? { position: "sticky" as const, left: pinLeft[column.id], zIndex: 2 } : undefined);

  // Heading rows: group headings (when any column has a group) over the column headings.
  const hasGroups = columns.some((column) => column.group);
  const groups: { label?: string; span: number; first: SectionColumn<T> }[] = [];
  for (const column of columns) {
    const last = groups.at(-1);
    if (last && column.group && last.label === column.group) last.span += 1;
    else groups.push({ label: column.group, span: 1, first: column });
  }

  const query = search.trim().toLowerCase();
  const searched = query
    ? sections
        .map((section) => ({ ...section, rows: section.rows.filter((row) => columns.some((column) => column.text?.(row).toLowerCase().includes(query))) }))
        .filter((section) => section.rows.length)
    : sections;
  const sortColumn = sortBy ? columns.find((column) => column.id === sortBy.id) : undefined;
  const shown = sortColumn?.sort
    ? searched.map((section) => ({
        ...section,
        rows: [...section.rows].sort((a, b) => {
          const x = sortColumn.sort!(a);
          const y = sortColumn.sort!(b);
          const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
          return sortBy!.desc ? -order : order;
        }),
      }))
    : searched;
  // Click: ascending, again: descending, again: the table's own order.
  const cycleSort = (id: string) =>
    setSortBy((current) => (current?.id !== id ? { id, desc: false } : current.desc ? null : { id, desc: true }));
  const headLabel = (column: SectionColumn<T>) =>
    column.sort ? (
      <button type="button" onClick={() => cycleSort(column.id)} className={cn("inline-flex cursor-pointer items-center gap-1 uppercase", column.align === "center" && "justify-center")}>
        {column.header}
        {sortBy?.id === column.id ? sortBy.desc ? <CaretDownIcon size={10} /> : <CaretUpIcon size={10} /> : null}
      </button>
    ) : (
      column.header
    );
  const tableWidth = columns.reduce((sum, column) => sum + widthOf(column), 0);
  const nothing = shown.every((section) => !section.rows.length);

  // As the client's sheets: whole words, wrapped, dark and bold.
  const headCell = "border-b border-r border-border bg-muted px-3 py-2 align-bottom text-[11.5px] leading-tight font-bold break-words text-foreground uppercase";
  const toggle = (id: string) =>
    setClosed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <FullViewPortal active={fullView} onExit={() => setFullView(false)}>
      <div className={cn("flex min-h-0 flex-col overflow-hidden rounded-card border border-border bg-card", fullView && "h-full flex-1", className)}>
        <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
          {searchPlaceholder ? (
            <div className="relative w-full max-w-xs">
              <MagnifyingGlassIcon size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground" />
              <Input className="h-8 pl-8" value={search} placeholder={searchPlaceholder} onChange={(event) => setSearch(event.target.value)} />
            </div>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            {toolbar}
            {print ? <SectionTablePrintButton print={print} columns={columns} sections={sections} total={total} /> : null}
            <FullViewToggleButton active={fullView} onToggle={() => setFullView((current) => !current)} />
          </div>
        </div>
        <div className={cn("min-h-0 flex-1 overflow-auto", !fullView && maxHeightClassName)}>
          <table className="border-separate border-spacing-0 text-[13px]" style={{ tableLayout: "fixed", width: tableWidth, minWidth: "100%" }}>
            <colgroup>
              {columns.map((column) => (
                <col key={column.id} style={{ width: widthOf(column) }} />
              ))}
            </colgroup>
            <thead className="sticky top-0 z-10">
              {hasGroups ? (
                <tr>
                  {groups.map((group) =>
                    group.label ? (
                      <th key={`g-${group.first.id}`} colSpan={group.span} className={cn(headCell, "text-center text-foreground")}>
                        {group.label}
                      </th>
                    ) : (
                      <th key={`g-${group.first.id}`} rowSpan={2} style={pinStyle(group.first)} className={cn(headCell, "relative align-bottom", alignClass(group.first.align))}>
                        {headLabel(group.first)}
                        <Resizer onStart={(x) => (drag.current = { id: group.first.id, startX: x, startWidth: widthOf(group.first) })} />
                      </th>
                    ),
                  )}
                </tr>
              ) : null}
              <tr>
                {columns
                  .filter((column) => !hasGroups || column.group)
                  .map((column) => (
                    <th key={column.id} style={pinStyle(column)} className={cn(headCell, "relative", alignClass(column.align))}>
                      {headLabel(column)}
                      <Resizer onStart={(x) => (drag.current = { id: column.id, startX: x, startWidth: widthOf(column) })} />
                    </th>
                  ))}
              </tr>
            </thead>
            <tbody>
              {nothing ? (
                <tr>
                  <td colSpan={columns.length} className="px-3 py-10 text-center text-muted-foreground">
                    {query ? "No matching rows." : empty}
                  </td>
                </tr>
              ) : null}
              {shown.map((section) => {
                const open = !closed.has(section.id) || Boolean(query);
                return (
                  <Fragment key={section.id}>
                    {section.title ? (
                      <tr className="cursor-pointer" onClick={() => toggle(section.id)}>
                        {(() => {
                          // The heading spans the columns up to the first one with a summary figure.
                          const first = columns.findIndex((column) => section.summary?.[column.id] !== undefined && section.summary?.[column.id] !== null);
                          const span = first <= 0 ? columns.length : first;
                          return [
                            <td key="title" colSpan={span} style={pinStyle(columns[0])} className="border-b border-border bg-primary-soft px-3 py-2 font-semibold text-foreground">
                              <span className="flex items-start gap-1.5">
                                {open ? <CaretDownIcon size={12} className="mt-1 shrink-0" /> : <CaretRightIcon size={12} className="mt-1 shrink-0" />}
                                <span className="min-w-0 break-words">{section.title}</span>
                              </span>
                            </td>,
                            ...columns.slice(span).map((column) => (
                              <td key={column.id} className={cn("border-b border-border bg-primary-soft px-3 py-2 font-semibold text-foreground tabular-nums", alignClass(column.align))}>
                                {section.summary?.[column.id]}
                              </td>
                            )),
                          ];
                        })()}
                      </tr>
                    ) : null}
                    {open
                      ? section.rows.map((row) => (
                          <tr key={row.id} className="group hover:bg-muted/40">
                            {columns.map((column) => (
                              <td
                                key={column.id}
                                style={pinStyle(column)}
                                className={cn(
                                  "border-r border-b border-border/70 bg-card px-3 py-1.5 align-top break-words group-hover:bg-muted/40",
                                  column.align && column.align !== "start" && "tabular-nums",
                                  alignClass(column.align),
                                  section.strong?.(row) && "font-semibold",
                                  section.title && column === columns[0] && "pl-7",
                                )}
                              >
                                {column.cell(row)}
                              </td>
                            ))}
                          </tr>
                        ))
                      : null}
                    {open && section.subtotal ? (
                      <tr>
                        {columns.map((column) => (
                          <td key={column.id} style={pinStyle(column)} className={cn("border-b border-border bg-muted/50 px-3 py-1.5 font-semibold tabular-nums", alignClass(column.align))}>
                            {section.subtotal?.[column.id]}
                          </td>
                        ))}
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
            {total ? (
              <tfoot className="sticky bottom-0 z-10">
                <tr>
                  {columns.map((column) => (
                    <td key={column.id} style={pinStyle(column)} className={cn("border-t-2 border-border bg-muted px-3 py-2 font-bold tabular-nums", alignClass(column.align))}>
                      {total[column.id]}
                    </td>
                  ))}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      </div>
    </FullViewPortal>
  );
}

/** The drag handle on a heading's right edge. */
function Resizer({ onStart }: { onStart: (x: number) => void }) {
  return (
    <span
      role="separator"
      aria-orientation="vertical"
      title="Drag to widen"
      onPointerDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
        document.body.style.cursor = "col-resize";
        onStart(event.clientX);
      }}
      className="absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-primary/40"
    />
  );
}

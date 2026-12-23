"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  useTable,
  type Column,
  type ColumnDef,
  type ColumnFiltersState,
  type ColumnSizingState,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { flushSync } from "react-dom";
import {
  FunnelSimpleIcon,
  CaretDownIcon,
  CaretUpIcon,
} from "@phosphor-icons/react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, type EmptyIllustrationName } from "@/components/shared/EmptyState";
import { tableDensity } from "@/components/shared/table/density";
import { useFullViewActive } from "@/components/shared/table/FullViewContext";
import { FullViewPortal } from "@/components/shared/table/FullViewPortal";
import { FullViewToggleButton } from "@/components/shared/table/FullViewToggleButton";
import { TableScrollNav } from "@/components/shared/table/TableScrollNav";
import { cn, pluralize } from "@/lib/utils";
import {
  enterpriseGridFeatures,
  type EnterpriseGridFeatures,
} from "./features";
import type { EnterpriseColumn } from "./types";

// Keep in sync with tableDensity.rowHeight (h-9.5 = 38px, DS-TABLE).
const ROW_HEIGHT = 38;
const SELECT_COLUMN_ID = "__select__";
const SELECT_COLUMN_WIDTH = 44;
const ACTIONS_COLUMN_ID = "__actions__";
const LEGACY_PIN_COUNT = 4;
const OVERSCAN = 10;
// Wide grids (e.g. the Customers master sheet, ~60 columns) only draw the
// scrolling columns that are on screen, like rows. Narrow grids draw all of
// them, so column `grow` (fill spare width) keeps working there.
const COLUMN_VIRTUALIZE_MIN = 20;
const COLUMN_OVERSCAN = 3;
const EMPTY_VALUE = "—";

const INTERACTIVE_TARGET_SELECTOR =
  "button, a, input, [role='checkbox'], [role='button'], [data-slot='checkbox'], [data-row-ignore-click]";

function hasTextSelection() {
  return typeof window !== "undefined" && (window.getSelection()?.toString().trim().length ?? 0) > 0;
}

function isInteractiveClickTarget(target: EventTarget | null): boolean {
  return target instanceof Element
    ? Boolean(target.closest(INTERACTIVE_TARGET_SELECTOR))
    : false;
}

function formatCellValue(value: string | number | boolean | null | undefined) {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value == null) return EMPTY_VALUE;
  const text = String(value).trim();
  return text || EMPTY_VALUE;
}

interface EnterpriseDataGridProps<T extends { id: string }> {
  columns: EnterpriseColumn<T>[];
  /**
   * A totals row kept at the bottom (sticky, like Excel's frozen total row): column key -> what to
   * show, worked out from the rows left after the column filters.
   */
  footer?: (visibleRows: T[]) => Record<string, ReactNode>;
  /** Report-style headings: whole words wrapped onto more lines, dark and bold (as the client's sheets), instead of one cut line. */
  wrapHeaders?: boolean;
  data: T[];
  emptyTitle?: string;
  emptyIllustration?: EmptyIllustrationName;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  fillHeight?: boolean;
  maxHeightClassName?: string;
  enableFullView?: boolean;
  onRowClick?: (row: T) => void;
  getRowClassName?: (row: T) => string | undefined;
  /**
   * Row colour (hex, e.g. a work stage): a tint over the whole row,
   * pinned cells included, and a 5 px stripe on its left edge.
   */
  getRowTint?: (row: T) => string | undefined;
  rowSelection?: RowSelectionState;
  onRowSelectionChange?: (next: RowSelectionState) => void;
  getRowLabel?: (row: T) => string;
  onVisibleRowsChange?: (context: {
    filteredIds: string[];
    filterSignature: string;
  }) => void;
  itemLabel?: string;
  /**
   * Optional externally-controlled sort (mirrors rowSelection/onRowSelectionChange
   * above) - pass both together to drive real server-side sorting instead of the
   * grid's own local in-memory sort. When provided, only columns listed in
   * `sortableColumnKeys` render as sortable; every other column's header sort
   * affordance is disabled rather than silently sorting just the current page.
   * Omit both to keep the default fully-local sort behavior.
   */
  sorting?: SortingState;
  onSortingChange?: (next: SortingState) => void;
  sortableColumnKeys?: string[];
  /**
   * Optional externally-controlled column filters (same mirrored pattern as
   * sorting above) - pass both together so a parent can read the currently
   * selected Excel-filter values (e.g. to send them to a server query) and/or
   * reset them. The grid's own filtering behavior on `data` is unchanged
   * either way; this only makes the selection observable/settable from
   * outside. Omit both to keep the state fully internal as before.
   */
  columnFilters?: ColumnFiltersState;
  onColumnFiltersChange?: (next: ColumnFiltersState) => void;
  /** Column widths dragged earlier (by column key), and where to keep new ones. Pass both or neither. */
  savedColumnWidths?: ColumnSizingState;
  onSaveColumnWidths?: (next: ColumnSizingState) => void;
  /** false = no own border/radius, for use inside a framed card (ListTable). */
  framed?: boolean;
  /** Replaces the default empty state when `data` is empty. */
  emptyState?: ReactNode;
  /** Renders a per-row actions cell, kept visible on the right edge. */
  renderRowActions?: (row: T) => ReactNode;
  rowActionsWidth?: number;
  /** Controlled Full View (pass both to drive it from outside, e.g. a toolbar toggle). */
  fullView?: boolean;
  onFullViewChange?: (next: boolean) => void;
  /** Show the count + Full View bar above the grid. Default true; it always shows inside Full View. */
  showSummaryBar?: boolean;
}

export function EnterpriseDataGrid<T extends { id: string }>({
  columns,
  data,
  emptyTitle = "No records found",
  emptyIllustration,
  isLoading,
  isError,
  onRetry,
  fillHeight = false,
  maxHeightClassName,
  enableFullView = false,
  onRowClick,
  getRowClassName,
  getRowTint,
  rowSelection,
  onRowSelectionChange,
  getRowLabel,
  onVisibleRowsChange,
  itemLabel = "record",
  sorting: externalSorting,
  onSortingChange: onExternalSortingChange,
  sortableColumnKeys,
  columnFilters: externalColumnFilters,
  onColumnFiltersChange: onExternalColumnFiltersChange,
  savedColumnWidths,
  onSaveColumnWidths,
  framed = true,
  emptyState,
  renderRowActions,
  rowActionsWidth = 96,
  fullView: externalFullView,
  onFullViewChange,
  showSummaryBar = true,
  footer,
  wrapHeaders = false,
}: EnterpriseDataGridProps<T>) {
  // Heading cells: fixed one line, or grow with wrapped words.
  const headHeight = wrapHeaders ? "min-h-11 py-1.5" : tableDensity.rowHeight;
  const [internalFullView, setInternalFullView] = useState(false);
  const isExternalFullView = externalFullView !== undefined && onFullViewChange !== undefined;
  const fullView = isExternalFullView ? externalFullView : internalFullView;
  const setFullView = (next: boolean | ((current: boolean) => boolean)) => {
    const value = typeof next === "function" ? next(fullView) : next;
    if (isExternalFullView) onFullViewChange!(value);
    else setInternalFullView(value);
  };
  const inheritedFullView = useFullViewActive();
  const isFullViewActive = fullView || inheritedFullView;
  const effectiveFillHeight = fillHeight || isFullViewActive;

  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  // The scroll area is also kept in state: opening/closing full view moves the
  // grid into (or out of) a dialog, so the element changes after this render.
  // Re-rendering when it appears lets the row/column virtualizers measure the
  // new element - otherwise full view kept the old (empty) column window and
  // showed blank columns.
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(null);
  const attachScrollArea = useCallback((element: HTMLDivElement | null) => {
    scrollAreaRef.current = element;
    setScrollElement(element);
  }, []);

  const [internalColumnFilters, setInternalColumnFilters] = useState<ColumnFiltersState>([]);
  const isExternalColumnFilters = externalColumnFilters !== undefined && onExternalColumnFiltersChange !== undefined;
  const columnFilters = isExternalColumnFilters ? externalColumnFilters : internalColumnFilters;
  const [internalSorting, setInternalSorting] = useState<SortingState>([]);
  const isExternalSort = externalSorting !== undefined && onExternalSortingChange !== undefined;
  const sorting = isExternalSort ? externalSorting : internalSorting;
  const enableSelection = rowSelection !== undefined;

  // The live widths stay in the grid (they change on every mouse move of a
  // drag) and are handed over to be saved once the drag pauses.
  const [columnSizing, setColumnSizing] = useState<ColumnSizingState>(savedColumnWidths ?? {});
  /**
   * Before a drag: a growing column's drawn width (base + spare) becomes its set width, so the
   * drag starts from what is on screen (TanStack resizes from the base width) and growing stops.
   */
  const freezeGrowWidths = (handle: HTMLElement) => {
    const headerRow = handle.closest("[data-col-id]")?.parentElement;
    if (!headerRow) return;
    const drawn: ColumnSizingState = {};
    for (const cell of headerRow.querySelectorAll<HTMLElement>("[data-col-id]")) {
      const id = cell.dataset.colId;
      if (id && cell.style.flexGrow === "1" && !(id in columnSizing)) drawn[id] = Math.round(cell.getBoundingClientRect().width);
    }
    if (Object.keys(drawn).length) flushSync(() => setColumnSizing((previous) => ({ ...previous, ...drawn })));
  };
  const [syncedWidths, setSyncedWidths] = useState(savedColumnWidths);
  if (savedColumnWidths !== syncedWidths) {
    // Changed from outside, e.g. "Reset to default".
    setSyncedWidths(savedColumnWidths);
    setColumnSizing(savedColumnWidths ?? {});
  }
  useEffect(() => {
    if (!onSaveColumnWidths || columnSizing === (savedColumnWidths ?? columnSizing)) return;
    const timer = setTimeout(() => onSaveColumnWidths(columnSizing), 200);
    return () => clearTimeout(timer);
  }, [columnSizing, savedColumnWidths, onSaveColumnWidths]);

  const pinnedStart = useMemo(() => {
    // Columns marked `pin` are pinned; grids that mark none keep the original
    // first-four pinning.
    const leading = columns.filter((column) => column.leadingPin).map((column) => column.key);
    const business = columns.filter((column) => !column.leadingPin);
    const explicit = business.filter((column) => column.pin);
    const businessPins = (explicit.length ? explicit : business.slice(0, LEGACY_PIN_COUNT)).map((column) => column.key);
    return [...(enableSelection ? [SELECT_COLUMN_ID] : []), ...leading, ...businessPins];
  }, [columns, enableSelection]);

  // Pinning is visually/functionally disabled on mobile (narrow tables are
  // unusable with a frozen column boundary) without touching the desktop
  // pin configuration above - `pinnedStart` stays computed exactly as
  // before, so resizing back to desktop restores it immediately.
  const isMobile = useIsMobile();

  const tableColumns = useMemo<ColumnDef<EnterpriseGridFeatures, T>[]>(() => {
    const defs: ColumnDef<EnterpriseGridFeatures, T>[] = [];

    if (enableSelection) {
      defs.push({
        id: SELECT_COLUMN_ID,
        header: () => null,
        cell: () => null,
        size: SELECT_COLUMN_WIDTH,
        minSize: SELECT_COLUMN_WIDTH,
        maxSize: SELECT_COLUMN_WIDTH,
        enableResizing: false,
        enableSorting: false,
      });
    }

    for (const column of columns) {
      defs.push({
        id: column.key,
        accessorFn: (row: T) => column.getValue(row),
        header: column.label,
        size: column.width ?? 140,
        minSize: column.minWidth ?? 60,
        maxSize: column.maxWidth,
        enableResizing: column.enableResizing ?? true,
        enableSorting: isExternalSort
          ? (sortableColumnKeys?.includes(column.key) ?? false)
          : (column.enableSorting ?? true),
        enableColumnFilter: column.filterable ?? true,
        sortFn: "alphanumeric",
        filterFn: (row, _columnId, filterValue: string[]) => {
          if (!filterValue?.length) return true;
          if (column.getFilterGroups) {
            const groups = column.getFilterGroups(row.original);
            return groups.some((group) => filterValue.includes(group));
          }
          return filterValue.includes(
            formatCellValue(column.getValue(row.original)),
          );
        },
        cell: ({ row }) =>
          column.render
            ? column.render(row.original)
            : formatCellValue(column.getValue(row.original)),
        meta: { grow: column.grow, align: column.align },
      });
    }

    if (renderRowActions) {
      defs.push({
        id: ACTIONS_COLUMN_ID,
        header: () => null,
        cell: () => null,
        size: rowActionsWidth,
        minSize: rowActionsWidth,
        maxSize: rowActionsWidth,
        enableResizing: false,
        enableSorting: false,
        enableColumnFilter: false,
      });
    }

    return defs;
  }, [columns, enableSelection, isExternalSort, sortableColumnKeys, renderRowActions, rowActionsWidth]);

  const table = useTable({
    features: enterpriseGridFeatures,
    columns: tableColumns,
    data,
    getRowId: (row: T) => row.id,
    state: {
      columnFilters,
      sorting,
      rowSelection: rowSelection ?? {},
      columnSizing,
      columnPinning: isMobile ? { start: [], end: [] } : { start: pinnedStart, end: [] },
    },
    onColumnFiltersChange: (updater) => {
      const next = typeof updater === "function" ? updater(columnFilters) : updater;
      if (isExternalColumnFilters) onExternalColumnFiltersChange!(next);
      else setInternalColumnFilters(next);
    },
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      if (isExternalSort) onExternalSortingChange!(next);
      else setInternalSorting(next);
    },
    onRowSelectionChange: (updater) => {
      if (!onRowSelectionChange) return;
      const current = rowSelection ?? {};
      onRowSelectionChange(
        typeof updater === "function" ? updater(current) : updater,
      );
    },
    onColumnSizingChange: setColumnSizing,
    columnResizeMode: "onChange",
    enableRowSelection: enableSelection,
  });

  const rows = table.getRowModel().rows;
  const startPinnedCount = table.getStartVisibleLeafColumns().length;

  const totalCount = data.length;
  const visibleCount = rows.length;
  const resultSummaryText =
    visibleCount === totalCount
      ? `${totalCount} ${pluralize(itemLabel, totalCount)}`
      : `${visibleCount} of ${totalCount} ${pluralize(itemLabel)}`;

  const filterSignature = useMemo(
    () => JSON.stringify(columnFilters),
    [columnFilters],
  );
  const lastSignatureRef = useRef<string | null>(null);
  useEffect(() => {
    if (!onVisibleRowsChange) return;
    const filteredIds = rows.map((row) => row.original.id);
    const signature = `${filterSignature}|${filteredIds.join(",")}`;
    if (lastSignatureRef.current === signature) return;
    lastSignatureRef.current = signature;
    onVisibleRowsChange({ filteredIds, filterSignature });
  }, [filterSignature, rows, onVisibleRowsChange]);

  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollElement,
    estimateSize: () => ROW_HEIGHT,
    getItemKey: (index) => rows[index]?.id ?? index,
    overscan: OVERSCAN,
  });

  const startColumns = table.getStartVisibleLeafColumns();
  const centerColumns = table
    .getCenterVisibleLeafColumns()
    .filter((column) => column.id !== ACTIONS_COLUMN_ID);
  const virtualizeColumns = centerColumns.length > COLUMN_VIRTUALIZE_MIN;
  const startWidth = startColumns.reduce((sum, column) => sum + column.getSize(), 0);

  const columnVirtualizer = useVirtualizer({
    horizontal: true,
    count: virtualizeColumns ? centerColumns.length : 0,
    getScrollElement: () => scrollElement,
    estimateSize: (index) => centerColumns[index]?.getSize() ?? 140,
    getItemKey: (index) => centerColumns[index]?.id ?? index,
    paddingStart: startWidth,
    overscan: COLUMN_OVERSCAN,
  });

  // Re-measure when columns are resized, shown/hidden or (un)pinned.
  const columnLayoutSignature = `${startWidth}|${centerColumns
    .map((column) => `${column.id}:${column.getSize()}`)
    .join(",")}`;
  useEffect(() => {
    columnVirtualizer.measure();
  }, [columnLayoutSignature, columnVirtualizer]);

  const virtualColumns = virtualizeColumns ? columnVirtualizer.getVirtualItems() : null;

  /**
   * Header cells / row cells in display order. For wide grids: pinned start
   * columns, a spacer standing in for the off-screen columns on the left, the
   * on-screen columns, a spacer for the rest, then the actions column - so the
   * scroll width (and everything you can scroll to) is unchanged.
   */
  function arrangeSlots<X>(
    items: X[],
    getId: (item: X) => string,
  ): Array<{ key: string; item?: X; spacerWidth?: number }> {
    if (!virtualColumns) {
      // Same order as the header (pinned columns first). Row cells come in
      // definition order, so a pinned column defined later (e.g. the title
      // column of the project Activity table) used to sit under another header.
      const position = new Map<string, number>(
        [...table.getStartVisibleLeafColumns(), ...table.getCenterVisibleLeafColumns(), ...table.getEndVisibleLeafColumns()].map(
          (column, index): [string, number] => [column.id, index],
        ),
      );
      return [...items]
        .sort((a, b) => (position.get(getId(a)) ?? Number.MAX_SAFE_INTEGER) - (position.get(getId(b)) ?? Number.MAX_SAFE_INTEGER))
        .map((item) => ({ key: getId(item), item }));
    }
    const byId = new Map(items.map((item) => [getId(item), item]));
    const slots: Array<{ key: string; item?: X; spacerWidth?: number }> = [];
    for (const column of startColumns) {
      const item = byId.get(column.id);
      if (item) slots.push({ key: column.id, item });
    }
    const first = virtualColumns[0];
    const last = virtualColumns[virtualColumns.length - 1];
    if (first && first.start > startWidth) {
      slots.push({ key: "__spacer_start__", spacerWidth: first.start - startWidth });
    }
    for (const virtualColumn of virtualColumns) {
      const id = centerColumns[virtualColumn.index]?.id;
      const item = id ? byId.get(id) : undefined;
      if (id && item) slots.push({ key: id, item });
    }
    const remaining = last ? columnVirtualizer.getTotalSize() - last.end : 0;
    if (remaining > 0) slots.push({ key: "__spacer_end__", spacerWidth: remaining });
    const actions = byId.get(ACTIONS_COLUMN_ID);
    if (actions) slots.push({ key: ACTIONS_COLUMN_ID, item: actions });
    return slots;
  }

  const allOnPageSelected =
    enableSelection &&
    rows.length > 0 &&
    rows.every((row) => rowSelection?.[row.id]);
  const someOnPageSelected =
    enableSelection &&
    !allOnPageSelected &&
    rows.some((row) => rowSelection?.[row.id]);

  function toggleAllVisible() {
    if (!onRowSelectionChange) return;
    const next = { ...(rowSelection ?? {}) };
    for (const row of rows) {
      if (allOnPageSelected) delete next[row.id];
      else next[row.id] = true;
    }
    onRowSelectionChange(next);
  }

  function toggleRow(id: string) {
    if (!onRowSelectionChange) return;
    const next = { ...(rowSelection ?? {}) };
    if (next[id]) delete next[id];
    else next[id] = true;
    onRowSelectionChange(next);
  }

  const showLoading = Boolean(isLoading);
  const showError = !showLoading && isError && data.length === 0;
  // Only an empty dataset replaces the grid. When column filters hide every
  // row the header stays (with a message below it) so filters can be cleared.
  const showEmpty = !showLoading && !showError && data.length === 0;
  const filteredToNothing = !showLoading && !showError && data.length > 0 && rows.length === 0;
  // On full-height pages the grid fills the card; an empty or error message sits in its middle.
  const stretch = effectiveFillHeight;

  const gridBody = (
    <div
      className={cn(
        "flex flex-col bg-card",
        isFullViewActive || !framed ? "rounded-none" : "rounded-card border border-border",
        stretch && "h-full min-h-0 flex-1",
      )}
    >
      {enableFullView && (showSummaryBar || isFullViewActive) ? (
        <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-1.5">
          <span className="text-[13px] text-muted-foreground">
            {resultSummaryText}
          </span>
          <FullViewToggleButton
            active={fullView}
            onToggle={() => setFullView((current) => !current)}
          />
        </div>
      ) : null}

      <div
        className={cn(
          "group/enterprise-grid relative flex min-h-0 flex-col",
          stretch
            ? "flex-1"
            : (maxHeightClassName ?? "max-h-[68vh]"),
        )}
      >
        {showLoading ? (
          <div aria-busy="true" aria-label="Loading records">
            <div className={cn(tableDensity.headerBg, tableDensity.rowHeight, "border-b border-border")} />
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className={cn("flex items-center gap-6 border-b border-border px-3", tableDensity.rowHeight)}>
                <Skeleton className="h-3 w-40 rounded-full" />
                <Skeleton className="h-3 w-24 rounded-full" />
                <Skeleton className="h-3 w-32 rounded-full" />
                <Skeleton className="hidden h-3 w-20 rounded-full md:block" />
              </div>
            ))}
          </div>
        ) : showError ? (
          // Centred in the space left (on full-height pages the table fills the page).
          <div className="flex flex-1 flex-col items-center justify-center">
            <EmptyState
              illustration="error"
              title="Couldn't load records"
              description="Check your connection and try again."
              action={onRetry ? { label: "Retry", onClick: onRetry } : undefined}
            />
          </div>
        ) : showEmpty ? (
          <div className="flex flex-1 flex-col items-center justify-center">
            {emptyState ?? <EmptyState title={emptyTitle} illustration={emptyIllustration} />}
          </div>
        ) : (
          <>
            <div
              ref={attachScrollArea}
              className="min-w-0 flex-1 overflow-auto will-change-scroll"
            >
              <div style={{ width: table.getTotalSize(), minWidth: "100%" }}>
                <div className="sticky top-0 z-20">
                  {table.getHeaderGroups().map((headerGroup) => (
                    <div key={headerGroup.id} className="flex">
                      {arrangeSlots(headerGroup.headers, (entry) => entry.column.id).map(({ key, item: header, spacerWidth }) => {
                        if (!header) {
                          return (
                            <div
                              key={key}
                              aria-hidden="true"
                              style={{ width: spacerWidth, flexShrink: 0 }}
                              className={cn(headHeight, tableDensity.headerBg, "border-b border-border")}
                            />
                          );
                        }
                        const column = header.column;
                        const pinned = column.getIsPinned();
                        const canSort = column.getCanSort();
                        const sorted = column.getIsSorted();
                        const isSelectColumn = header.id === SELECT_COLUMN_ID;
                        const isPinnedRegionEnd = isLastPinnedStartColumn(
                          column,
                          startPinnedCount,
                        );

                        if (header.id === ACTIONS_COLUMN_ID) {
                          return (
                            <div
                              key={header.id}
                              style={actionsStyle(rowActionsWidth)}
                              className={cn(headHeight, tableDensity.headerBg, "z-30 border-b border-l border-border")}
                            >
                              <span className="sr-only">Actions</span>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={header.id}
                            data-col-id={column.id}
                            style={{ ...pinnedStyle(column, pinned), flexGrow: growOf(column, columnSizing) }}
                            className={cn(
                              headHeight,
                              tableDensity.headerText,
                              tableDensity.cellPaddingX,
                              tableDensity.headerBg,
                              "flex shrink-0 items-center gap-1 border-r border-b font-semibold",
                              tableDensity.cellDividerColor,
                              wrapHeaders ? "font-bold text-foreground" : tableDensity.headerText2,
                              "border-b-border",
                              pinned && "z-30 text-foreground",
                              isPinnedRegionEnd &&
                                tableDensity.pinnedRegionDivider,
                            )}
                          >
                            {isSelectColumn ? (
                              <Checkbox
                                className={tableDensity.checkboxSize}
                                checked={allOnPageSelected}
                                indeterminate={someOnPageSelected}
                                onCheckedChange={toggleAllVisible}
                                onClick={(event) => event.stopPropagation()}
                                aria-label={
                                  allOnPageSelected
                                    ? "Deselect all rows"
                                    : "Select all rows"
                                }
                                disabled={rows.length === 0}
                              />
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={!canSort}
                                  onClick={header.column.getToggleSortingHandler()}
                                  className={cn(
                                    // Buttons don't inherit text-transform: the heading's capitals are set here too.
                                    "flex min-w-0 flex-1 items-center gap-1 text-left uppercase",
                                    !wrapHeaders && "truncate",
                                    alignOf(column) === "center" && "justify-center text-center",
                                    canSort && "cursor-pointer",
                                  )}
                                >
                                  <span className={wrapHeaders ? "leading-tight break-words" : "truncate leading-snug"}>
                                    {String(column.columnDef.header ?? "")}
                                  </span>
                                  {sorted === "asc" ? (
                                    <CaretUpIcon size={11} />
                                  ) : sorted === "desc" ? (
                                    <CaretDownIcon size={11} />
                                  ) : null}
                                </button>
                                <EnterpriseColumnFilter
                                  column={column}
                                  data={data}
                                  columnDef={columns.find(
                                    (c) => c.key === header.id,
                                  )}
                                />
                              </>
                            )}
                            {header.column.getCanResize() ? (
                              <div
                                onMouseDown={(event) => {
                                  freezeGrowWidths(event.currentTarget);
                                  header.getResizeHandler()(event);
                                }}
                                onTouchStart={(event) => {
                                  freezeGrowWidths(event.currentTarget);
                                  header.getResizeHandler()(event);
                                }}
                                onClick={(event) => event.stopPropagation()}
                                data-row-ignore-click="true"
                                className="absolute right-0 top-0 h-full w-1 cursor-col-resize touch-none select-none hover:bg-primary/40"
                              />
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>

                <div
                  style={{
                    height: rowVirtualizer.getTotalSize(),
                    position: "relative",
                  }}
                >
                  {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                    const row = rows[virtualRow.index];
                    if (!row) return null;
                    const isSelected = Boolean(rowSelection?.[row.id]);

                    return (
                      <div
                        key={row.id}
                        style={{
                          position: "absolute",
                          top: 0,
                          left: 0,
                          width: "100%",
                          height: ROW_HEIGHT,
                          transform: `translateY(${virtualRow.start}px)`,
                        }}
                        onClick={(event) => {
                          if (isInteractiveClickTarget(event.target)) return;
                          // Dragging over text to copy it ends in a click too: keep the selection, don't open the row.
                          if (hasTextSelection()) return;
                          onRowClick?.(row.original);
                        }}
                        className={cn(
                          "group flex bg-card transition-colors",
                          tableDensity.hoverBg,
                          onRowClick && "cursor-pointer",
                          isSelected && "bg-primary/5 hover:bg-primary/10",
                          getRowClassName?.(row.original),
                        )}
                      >
                        {arrangeSlots(row.getAllCells(), (entry) => entry.column.id).map(({ key, item: cell, spacerWidth }, slotIndex) => {
                          const tint = isSelected ? undefined : getRowTint?.(row.original);
                          // Layered over each cell's own (opaque) background, so pinned cells tint too.
                          const tintStyle = tint
                            ? {
                                backgroundImage: `linear-gradient(${tint}38, ${tint}38)`,
                                ...(slotIndex === 0 ? { boxShadow: `inset 5px 0 0 ${tint}` } : {}),
                              }
                            : undefined;
                          if (!cell) {
                            return (
                              <div
                                key={key}
                                aria-hidden="true"
                                style={{ width: spacerWidth, flexShrink: 0 }}
                                className={cn(tableDensity.rowHeight, "border-b", tableDensity.rowBottomBorder)}
                              />
                            );
                          }
                          const pinned = cell.column.getIsPinned();
                          const isSelectColumn =
                            cell.column.id === SELECT_COLUMN_ID;
                          const isPinnedRegionEnd = isLastPinnedStartColumn(
                            cell.column,
                            startPinnedCount,
                          );

                          if (cell.column.id === ACTIONS_COLUMN_ID) {
                            return (
                              <div
                                key={cell.id}
                                data-row-ignore-click="true"
                                style={actionsStyle(rowActionsWidth)}
                                className={cn(
                                  tableDensity.rowHeight,
                                  tableDensity.pinnedBodyBg,
                                  "z-10 flex items-center justify-end border-b border-l border-border px-1.5 group-hover:bg-surface-hover",
                                  isSelected && "bg-primary-soft group-hover:bg-primary-soft",
                                )}
                              >
                                {renderRowActions?.(row.original)}
                              </div>
                            );
                          }

                          return (
                            <div
                              key={cell.id}
                              style={{ ...pinnedStyle(cell.column, pinned), flexGrow: growOf(cell.column, columnSizing), ...tintStyle }}
                              className={cn(
                                tableDensity.rowHeight,
                                tableDensity.bodyText,
                                tableDensity.cellPaddingX,
                                "flex shrink-0 items-center truncate border-r border-b font-normal text-foreground",
                                tableDensity.cellDividerColor,
                                tableDensity.rowBottomBorder,
                                pinned && cn("z-10", tableDensity.pinnedBodyBg, "group-hover:bg-surface-hover"),
                                isPinnedRegionEnd &&
                                  tableDensity.pinnedRegionDivider,
                                isSelected && pinned && "bg-primary/5 group-hover:bg-primary/10",
                              )}
                            >
                              {isSelectColumn ? (
                                <Checkbox
                                  className={tableDensity.checkboxSize}
                                  checked={isSelected}
                                  onCheckedChange={() => toggleRow(row.id)}
                                  onClick={(event) => event.stopPropagation()}
                                  aria-label={
                                    getRowLabel?.(row.original) ??
                                    (isSelected ? "Deselect row" : "Select row")
                                  }
                                />
                              ) : (
                                <span
                                  className="block w-full max-w-full truncate"
                                  title={String(cell.getValue() ?? "")}
                                >
                                  {table.FlexRender({ cell })}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
                {footer && table.getHeaderGroups()[0] ? (
                  <div className="sticky bottom-0 z-20 flex">
                    {(() => {
                      const values = footer(rows.map((row) => row.original));
                      return arrangeSlots(table.getHeaderGroups()[0].headers, (entry) => entry.column.id).map(({ key, item: header, spacerWidth }, slotIndex) => {
                        if (!header) return <div key={key} aria-hidden="true" style={{ width: spacerWidth, flexShrink: 0 }} className={cn(tableDensity.rowHeight, "border-t-2 border-border bg-muted")} />;
                        if (header.id === ACTIONS_COLUMN_ID) return <div key={header.id} style={actionsStyle(rowActionsWidth)} className={cn(tableDensity.rowHeight, "z-30 border-t-2 border-l border-border bg-muted")} />;
                        const pinned = header.column.getIsPinned();
                        return (
                          <div
                            key={header.id}
                            style={{ ...pinnedStyle(header.column, pinned), flexGrow: growOf(header.column, columnSizing) }}
                            className={cn(
                              tableDensity.rowHeight,
                              tableDensity.cellPaddingX,
                              // The first column holds the label ("TOTAL="), the others their totals.
                              "flex shrink-0 items-center truncate border-r border-t-2 border-border bg-muted text-[13px] font-bold text-foreground tabular-nums",
                              slotIndex === 0 ? "justify-start" : alignOf(header.column) === "center" ? "justify-center" : "justify-end",
                              pinned && "z-30",
                            )}
                          >
                            {values[header.id]}
                          </div>
                        );
                      });
                    })()}
                  </div>
                ) : null}
                {filteredToNothing ? (
                  <div className="sticky left-0 w-full max-w-3xl">
                    <EmptyState
                      illustration="search"
                      title="No matching records"
                      description="No rows match the column filters."
                      action={{ label: "Clear column filters", onClick: () => table.setColumnFilters([]) }}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </>
        )}
        <TableScrollNav scrollRef={scrollAreaRef} group="enterprise-grid" />
      </div>
    </div>
  );

  if (!enableFullView) return gridBody;

  return (
    <FullViewPortal active={fullView} onExit={() => setFullView(false)}>
      {gridBody}
    </FullViewPortal>
  );
}

type SizedPinnableColumn = {
  getSize: () => number;
  getStart: (region: "start") => number;
};

function pinnedStyle(
  column: SizedPinnableColumn,
  pinned: false | "start" | "end",
): CSSProperties {
  return {
    width: column.getSize(),
    position: pinned ? "sticky" : "relative",
    left: pinned === "start" ? column.getStart("start") : undefined,
  };
}

/**
 * Columns marked `grow` absorb spare width so the grid fills its container, until the user sets
 * widths by dragging (then every width is what they drew, as in Excel).
 */
function alignOf(column: { columnDef: { meta?: unknown } }) {
  return (column.columnDef.meta as { align?: "start" | "center" | "end" } | undefined)?.align;
}

function growOf(column: { id: string; columnDef: { meta?: unknown } }, sizing: ColumnSizingState): number | undefined {
  return (column.columnDef.meta as { grow?: boolean } | undefined)?.grow && !(column.id in sizing) ? 1 : undefined;
}

/** The actions column is always last, so it sticks to the right edge. */
function actionsStyle(width: number): CSSProperties {
  return { width, position: "sticky", right: 0, marginLeft: "auto" };
}

type PinnableColumn = {
  id: string;
  getIsPinned: () => false | "start" | "end";
  getPinnedIndex: () => number;
};

function isLastPinnedStartColumn(
  column: PinnableColumn,
  startPinnedCount: number,
): boolean {
  if (column.id === SELECT_COLUMN_ID) return false;
  return (
    column.getIsPinned() === "start" &&
    column.getPinnedIndex() === startPinnedCount - 1
  );
}

function EnterpriseColumnFilter<T extends { id: string }>({
  column,
  data,
  columnDef,
}: {
  column: Column<EnterpriseGridFeatures, T, unknown>;
  data: T[];
  columnDef: EnterpriseColumn<T> | undefined;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const active = Boolean(
    (column.getFilterValue() as string[] | undefined)?.length,
  );
  const selected = (column.getFilterValue() as string[] | undefined) ?? [];
  const [draft, setDraft] = useState<string[]>(selected);

  const isRemote = Boolean(columnDef?.getRemoteFilterOptions);
  const [remoteValues, setRemoteValues] = useState<string[]>([]);
  const [remoteLoading, setRemoteLoading] = useState(false);

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setDraft(selected);
      setSearch("");
      // Always fetch fresh on open rather than caching across opens - the
      // scope this depends on (search/project/other column filters) can
      // change between opens and there's no cheap signal here to know when
      // a re-fetch is actually needed.
      if (columnDef?.getRemoteFilterOptions) {
        setRemoteLoading(true);
        columnDef
          .getRemoteFilterOptions()
          .then(setRemoteValues)
          .catch(() => setRemoteValues([]))
          .finally(() => setRemoteLoading(false));
      }
    }
    setOpen(nextOpen);
  }

  const values = useMemo(() => {
    // Closed dropdowns need no values; building them for every column on every
    // grid render was a large share of the wide-grid render cost.
    if (!columnDef || !open) return [];
    const unique = isRemote
      ? remoteValues
      : Array.from(
          new Set(
            data.flatMap((row) =>
              columnDef.getFilterGroups
                ? columnDef.getFilterGroups(row)
                : [formatCellValue(columnDef.getValue(row))],
            ),
          ),
        );
    return unique
      .filter((value) => value.toLowerCase().includes(search.toLowerCase()))
      .sort((a, b) => a.localeCompare(b));
  }, [columnDef, data, search, isRemote, remoteValues, open]);

  function toggleValue(value: string) {
    setDraft((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  }

  if (!columnDef || columnDef.filterable === false) return null;

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={`Filter ${columnDef.label}`}
            onClick={(event) => event.stopPropagation()}
            className={cn(
              "inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border border-transparent text-muted-foreground hover:border-border hover:bg-background hover:text-foreground",
              active && "border-primary/30 bg-primary/10 text-primary",
            )}
          >
            <FunnelSimpleIcon size={12} />
          </button>
        }
      />
      <PopoverContent
        align="end"
        className="w-72"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="space-y-2">
          <div>
            <p className="text-xs font-semibold text-foreground">
              {columnDef.label}
            </p>
            <p className="text-xs text-muted-foreground">
              Select values to show
            </p>
          </div>
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search values..."
            className="h-8"
          />
          <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border border-border p-1">
            {isRemote && remoteLoading ? (
              <p className="px-2 py-1.5 text-xs text-muted-foreground">Loading values...</p>
            ) : null}
            {values.map((value) => (
              <label
                key={value}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-muted"
              >
                <input
                  type="checkbox"
                  checked={draft.includes(value)}
                  onChange={() => toggleValue(value)}
                  className="h-3.5 w-3.5 accent-primary"
                />
                <span className="truncate" title={value}>
                  {value}
                </span>
              </label>
            ))}
          </div>
          <div className="flex justify-between gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setDraft([]);
                column.setFilterValue([]);
                setOpen(false);
              }}
            >
              Clear
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                column.setFilterValue(draft);
                setOpen(false);
              }}
            >
              Apply
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

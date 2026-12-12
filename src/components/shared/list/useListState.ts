"use client";

import { useCallback, useMemo, useState } from "react";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { SortState } from "./types";

export type ListStateOptions = {
  pageSize?: number;
  initialSort?: SortState;
  initialFilters?: Record<string, string>;
  /** Persists column visibility and widths per list in this browser. */
  storageKey?: string;
};

// "widths2": widths saved before growing columns were frozen on drag (2026-12) could hold a
// column's base width only (e.g. Item Name at 60 px); those are left behind.
type SavedKind = "columns" | "widths2";

function readSaved<V>(kind: SavedKind, key?: string): Record<string, V> {
  if (!key || typeof window === "undefined") return {};
  try {
    return (JSON.parse(window.localStorage.getItem(`list-${kind}:${key}`) ?? "{}") ?? {}) as Record<string, V>;
  } catch {
    return {};
  }
}

function writeSaved<V>(kind: SavedKind, key: string | undefined, value: Record<string, V>) {
  if (!key) return;
  try {
    window.localStorage.setItem(`list-${kind}:${key}`, JSON.stringify(value));
  } catch {
    // Storage can be blocked; the change still works for this session.
  }
}

/**
 * All interactive state for a ListTable: search, filters, sort, paging,
 * column visibility and row selection. Server-backed pages feed
 * `debouncedSearch`, `filters`, `sort`, `page` and `pageSize` into their query;
 * client-side pages pass it to `useClientRows`.
 */
export function useListState({ pageSize: initialPageSize = 50, initialSort = null, initialFilters = {}, storageKey }: ListStateOptions = {}) {
  const [search, setSearchValue] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>(initialFilters);
  const [sort, setSortValue] = useState<SortState>(initialSort);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeValue] = useState(initialPageSize);
  // Dashboard pages only render in the browser (behind the auth gate), so saved
  // columns are read before the first paint instead of popping in afterwards.
  const [columnVisibility, setColumnVisibility] = useState<Record<string, boolean>>(() => readSaved("columns", storageKey));
  const [columnWidths, setColumnWidthsValue] = useState<Record<string, number>>(() => readSaved("widths2", storageKey));
  const [selection, setSelection] = useState<ReadonlySet<string>>(() => new Set());
  const debouncedSearch = useDebouncedValue(search.trim(), 300);

  const setSearch = useCallback((value: string) => {
    setSearchValue(value);
    setPage(1);
  }, []);

  const setFilter = useCallback((id: string, value: string) => {
    setFilters((current) => {
      const next = { ...current };
      if (value) next[id] = value;
      else delete next[id];
      return next;
    });
    setPage(1);
  }, []);

  const clearFilters = useCallback(() => {
    setFilters({});
    setSearchValue("");
    setPage(1);
  }, []);

  const setSort = useCallback((value: SortState) => {
    setSortValue(value);
    setPage(1);
  }, []);

  const setPageSize = useCallback((value: number) => {
    setPageSizeValue(value);
    setPage(1);
  }, []);

  const saveColumns = useCallback(
    (next: Record<string, boolean>) => {
      setColumnVisibility(next);
      writeSaved("columns", storageKey, next);
    },
    [storageKey],
  );

  /** Widths the user dragged, by column id. */
  const setColumnWidths = useCallback(
    (next: Record<string, number>) => {
      setColumnWidthsValue(next);
      writeSaved("widths2", storageKey, next);
    },
    [storageKey],
  );

  const isColumnVisible = useCallback(
    (id: string, defaultHidden?: boolean) => columnVisibility[id] ?? !defaultHidden,
    [columnVisibility],
  );

  const toggleRow = useCallback((id: string) => {
    setSelection((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const setRowsSelected = useCallback((ids: string[], selected: boolean) => {
    setSelection((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (selected) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => setSelection(new Set()), []);
  const replaceSelection = useCallback((ids: string[]) => setSelection(new Set(ids)), []);

  const activeFilterCount = Object.keys(filters).length;
  const hasQuery = Boolean(search.trim()) || activeFilterCount > 0;

  return useMemo(
    () => ({
      search,
      setSearch,
      debouncedSearch,
      filters,
      setFilter,
      clearFilters,
      activeFilterCount,
      hasQuery,
      sort,
      setSort,
      page,
      setPage,
      pageSize,
      setPageSize,
      isColumnVisible,
      setColumnVisible: (id: string, visible: boolean) => saveColumns({ ...columnVisibility, [id]: visible }),
      columnWidths,
      setColumnWidths,
      resetColumns: () => {
        saveColumns({});
        setColumnWidths({});
      },
      selection,
      toggleRow,
      setRowsSelected,
      clearSelection,
      replaceSelection,
    }),
    [search, setSearch, debouncedSearch, filters, setFilter, clearFilters, activeFilterCount, hasQuery, sort, setSort, page, pageSize, setPageSize, isColumnVisible, saveColumns, columnVisibility, columnWidths, setColumnWidths, selection, toggleRow, setRowsSelected, clearSelection, replaceSelection],
  );
}

export type ListState = ReturnType<typeof useListState>;

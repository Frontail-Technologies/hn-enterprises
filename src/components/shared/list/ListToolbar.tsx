"use client";

import { FormField } from "@/components/shared/FormField";
import { useState, type ReactNode } from "react";
import { format, parseISO } from "date-fns";
import {
  CaretDownIcon,
  CheckIcon,
  ColumnsIcon,
  FunnelSimpleIcon,
  MagnifyingGlassIcon,
  XIcon,
} from "@phosphor-icons/react";
import { DatePicker } from "@/components/shared/DatePicker";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { ListState } from "./useListState";
import { joinFilterValue, splitFilterValue, type FilterOption, type ListColumn, type ListFilter } from "./types";

type SelectFilter = Extract<ListFilter, { options: unknown }>;

const isSelect = (filter: ListFilter): filter is SelectFilter => filter.type !== "dateRange";
const shortDate = (value: string) => format(parseISO(value), "dd MMM yyyy");

function QuickFilter({ filter, state }: { filter: SelectFilter; state: ListState }) {
  const [open, setOpen] = useState(false);
  const value = state.filters[filter.id];
  const selected = filter.options.find((option) => option.value === value);
  const choose = (next: string) => {
    state.setFilter(filter.id, next);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="compact"
            className={cn("max-w-56", selected && "border-primary/40 bg-primary-soft text-foreground hover:bg-primary-soft")}
          />
        }
      >
        <span className="truncate">{selected ? `${filter.label}: ${selected.label}` : filter.label}</span>
        <CaretDownIcon size={12} className="shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[90vw] p-0">
        <Command>
          {filter.options.length > 7 ? <CommandInput placeholder={`Search ${filter.label.toLowerCase()}...`} /> : null}
          <CommandList>
            <CommandEmpty>No matches</CommandEmpty>
            <CommandGroup>
              <CommandItem value={`__all ${filter.label}`} onSelect={() => choose("")}>
                <CheckIcon size={14} className={cn(value ? "opacity-0" : "opacity-100")} />
                All
              </CommandItem>
              {filter.options.map((option) => (
                <CommandItem key={option.value} value={`${option.label} ${option.value}`} onSelect={() => choose(option.value)}>
                  <CheckIcon size={14} className={cn(option.value === value ? "opacity-100" : "opacity-0")} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="break-words">{option.label}</span>
                    {option.secondary ? <span className="break-words text-xs text-muted-foreground">{option.secondary}</span> : null}
                  </span>
</CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** Filters panel: pick several values (ticks), with search when the list is long. */
function MultiFilterSelect({ filter, state }: { filter: SelectFilter; state: ListState }) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<FilterOption[] | null>(null);
  const [loading, setLoading] = useState(false);
  const options = loaded ?? filter.options;
  const values = splitFilterValue(state.filters[filter.id]);
  const labels = values.map((value) => options.find((option) => option.value === value)?.label ?? value);
  const openChange = (next: boolean) => {
    setOpen(next);
    if (next && filter.loadOptions) {
      setLoading(true);
      filter
        .loadOptions()
        .then(setLoaded)
        .catch(() => setLoaded(null))
        .finally(() => setLoading(false));
    }
  };
  const toggle = (value: string) =>
    state.setFilter(filter.id, joinFilterValue(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]));

  return (
    <Popover open={open} onOpenChange={openChange}>
      <PopoverTrigger render={<Button variant="outline" data-field-picker="" className="h-9 w-full justify-between font-normal" />}>
        <span className={cn("truncate", !values.length && "text-muted-foreground")}>
          {values.length ? labels.join(", ") : `All ${filter.label.toLowerCase()}`}
        </span>
        <CaretDownIcon size={12} className="shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) min-w-64 p-0">
        <Command>
          {options.length > 7 ? <CommandInput placeholder={`Search ${filter.label.toLowerCase()}...`} /> : null}
          <CommandList>
            <CommandEmpty>{loading ? "Loading..." : "No values"}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => {
                const checked = values.includes(option.value);
                return (
                  <CommandItem key={option.value} value={`${option.label} ${option.value}`} onSelect={() => toggle(option.value)}>
                    <span
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded border",
                        checked ? "border-primary bg-primary text-primary-foreground" : "border-input",
                      )}
                    >
                      {checked ? <CheckIcon size={11} weight="bold" /> : null}
                    </span>
                    <span className="break-words">{option.label}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
        {values.length ? (
          <div className="border-t border-border p-1">
            <Button variant="ghost" size="sm" className="w-full" onClick={() => state.setFilter(filter.id, "")}>
              Clear {filter.label.toLowerCase()}
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function FiltersPanel({ filters, state, resultCount }: { filters: ListFilter[]; state: ListState; resultCount?: number }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  // Filters under their headings (in first-seen order), narrowed by the search box.
  const groups: [string, ListFilter[]][] = [];
  for (const filter of filters) {
    if (needle && !`${filter.label} ${filter.group ?? ""}`.toLowerCase().includes(needle)) continue;
    const group = filter.group ?? "";
    const found = groups.find(([name]) => name === group);
    if (found) found[1].push(filter);
    else groups.push([group, [filter]]);
  }
  const count = filters.filter((filter) => state.filters[filter.id] || (filter.type === "dateRange" && state.filters[filter.toId])).length;

  return (
    <>
      <Button variant="outline" size="compact" onClick={() => setOpen(true)}>
        <FunnelSimpleIcon size={14} />
        Filters
        {count ? (
          <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">{count}</span>
        ) : null}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full gap-0 sm:max-w-sm">
          <SheetHeader className="border-b border-border px-5 py-4">
            <SheetTitle>Filters</SheetTitle>
          </SheetHeader>
          {filters.length > 10 ? (
            <div className="border-b border-border px-5 py-3">
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search filters..." className="h-9" />
            </div>
          ) : null}
          <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
            {groups.map(([group, groupFilters]) => (
              <div key={group || "_"} className="flex flex-col gap-4">
                {group ? (
                  <p className="border-b border-border pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{group}</p>
                ) : null}
                {groupFilters.map((filter) => (
                  <section key={filter.id} className="flex flex-col gap-2">
                    {/* A dropdown carries its name as the field's label; a date range keeps a heading. */}
                    {isSelect(filter) ? null : <h3 className="text-[13px] font-semibold text-foreground">{filter.label}</h3>}
                    {isSelect(filter) && filter.multiple ? (
                      <FormField label={filter.label}>
                        <MultiFilterSelect filter={filter} state={state} />
                      </FormField>
                    ) : isSelect(filter) ? (
                      <FormField label={filter.label}>
                        <SearchableSelect
                          value={state.filters[filter.id] ?? "all"}
                          onValueChange={(value) => state.setFilter(filter.id, value === "all" ? "" : value)}
                          options={[{ value: "all", label: `All ${filter.label.toLowerCase()}` }, ...filter.options]}
                          className="h-9 w-full"
                        />
                      </FormField>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <FormField label="From">
                          <DatePicker value={state.filters[filter.id]} onChange={(value) => state.setFilter(filter.id, value)} placeholder="From" className="h-9" />
                        </FormField>
                        <FormField label="To">
                          <DatePicker value={state.filters[filter.toId]} onChange={(value) => state.setFilter(filter.toId, value)} placeholder="To" className="h-9" />
                        </FormField>
                      </div>
                    )}
                  </section>
                ))}
              </div>
            ))}
            {!groups.length ? <p className="text-sm text-muted-foreground">No filter matches “{query}”.</p> : null}
          </div>
          <SheetFooter className="flex-row justify-end gap-2 border-t border-border px-5 py-4">
            <Button variant="ghost" onClick={state.clearFilters}>
              Clear all
            </Button>
            <Button onClick={() => setOpen(false)}>{resultCount == null ? "Done" : `Show ${resultCount.toLocaleString("en-IN")} results`}</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}

function ColumnsMenu<T>({ columns, state }: { columns: ListColumn<T>[]; state: ListState }) {
  const hideable = columns.filter((column) => column.hideable !== false);
  if (hideable.length < 2) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" size="compact" />}>
        <ColumnsIcon size={14} />
        Columns
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Show columns</DropdownMenuLabel>
          {hideable.map((column) => (
            <DropdownMenuCheckboxItem
              key={column.id}
              checked={state.isColumnVisible(column.id, column.defaultHidden)}
              onCheckedChange={(checked) => state.setColumnVisible(column.id, Boolean(checked))}
            >
              {column.header}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={state.resetColumns}>Reset to default</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-card ps-3 pe-1 text-xs font-medium text-foreground">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label}`}
        className="flex size-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <XIcon size={11} weight="bold" />
      </button>
    </span>
  );
}

export function FilterChips({ filters, state }: { filters: ListFilter[]; state: ListState }) {
  const chips: { key: string; label: string; onRemove: () => void }[] = [];
  if (state.search.trim()) chips.push({ key: "search", label: `Search: “${state.search.trim()}”`, onRemove: () => state.setSearch("") });
  for (const filter of filters) {
    if (isSelect(filter)) {
      const value = state.filters[filter.id];
      if (!value) continue;
      const picked = filter.multiple ? splitFilterValue(value) : [value];
      const label = picked.map((item) => filter.options.find((option) => option.value === item)?.label ?? item).join(", ");
      chips.push({ key: filter.id, label: `${filter.label}: ${label}`, onRemove: () => state.setFilter(filter.id, "") });
    } else {
      const from = state.filters[filter.id];
      const to = state.filters[filter.toId];
      if (!from && !to) continue;
      const range = from && to ? `${shortDate(from)} – ${shortDate(to)}` : from ? `from ${shortDate(from)}` : `until ${shortDate(to!)}`;
      chips.push({
        key: filter.id,
        label: `${filter.label}: ${range}`,
        onRemove: () => {
          state.setFilter(filter.id, "");
          state.setFilter(filter.toId, "");
        },
      });
    }
  }
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <Chip key={chip.key} label={chip.label} onRemove={chip.onRemove} />
      ))}
      <Button variant="link" size="sm" className="h-7 px-1" onClick={state.clearFilters}>
        Clear all
      </Button>
    </div>
  );
}

export function ListToolbar<T>({
  columns,
  filters,
  state,
  searchPlaceholder = "Search...",
  resultCount,
  actions,
  searchable = true,
}: {
  columns: ListColumn<T>[];
  filters: ListFilter[];
  state: ListState;
  searchPlaceholder?: string;
  resultCount?: number;
  actions?: ReactNode;
  searchable?: boolean;
}) {
  const panelFilters = filters.filter((filter) => !(isSelect(filter) && filter.quick));

  return (
    <div className="soft-controls flex flex-col gap-3 lg:flex-row lg:items-center">
      {searchable ? (
      <div className="relative w-full lg:max-w-xs">
        <MagnifyingGlassIcon size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={state.search}
          onChange={(event) => state.setSearch(event.target.value)}
          placeholder={searchPlaceholder}
          aria-label="Search"
          className="h-8 rounded-lg pl-9 text-[13px] md:text-[13px]"
        />
      </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 lg:ms-auto">
        {filters.filter(isSelect).filter((filter) => filter.quick).map((filter) => (
          <QuickFilter key={filter.id} filter={filter} state={state} />
        ))}
        {/* The Filters panel holds only filters that are not already toolbar dropdowns. */}
        {panelFilters.length ? <FiltersPanel filters={panelFilters} state={state} resultCount={resultCount} /> : null}
        <ColumnsMenu columns={columns} state={state} />
        {actions}
      </div>
    </div>
  );
}

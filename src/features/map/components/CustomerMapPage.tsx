"use client";

import { FormField } from "@/components/shared/FormField";
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowsInIcon,
  ArrowsOutIcon,
  CornersOutIcon,
  MagnifyingGlassIcon,
  SidebarSimpleIcon,
} from "@phosphor-icons/react";
import { PageShell } from "@/components/shared/PageShell";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useProjectsQuery } from "@/features/projects/hooks/useProjects";
import { projectOption } from "@/features/projects/utils/project-option";
import { apiRequest } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { MAP_STAGES, PIN_STYLE, type CustomerMapPoint, type PinKind } from "../customer-map.types";
import { BASE_LAYERS, type BaseLayer } from "./CustomerMapCanvas";
import { pinMarkup } from "./map-pins";

// Leaflet touches `window`: load the map in the browser only.
const CustomerMapCanvas = dynamic(() => import("./CustomerMapCanvas").then((module) => module.CustomerMapCanvas), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

const LIST_LIMIT = 200;

/**
 * Customers on a map: only those with a saved location (survey GPS). Filter by
 * project and search; pick one stage to colour pins done / pending; zoom, clean / detailed / satellite maps, full screen, and a list
 * that jumps to the customer on the map.
 */
export function CustomerMapPage() {
  const { data: projects = [] } = useProjectsQuery();
  const [projectId, setProjectId] = useState("");
  // One stage at a time; empty = every customer as an orange pin.
  const [stageKey, setStageKey] = useState("");
  // With a stage chosen: which groups are on the map (both on at first; tap to hide one).
  const [showDone, setShowDone] = useState(true);
  const [showPending, setShowPending] = useState(true);
  const [search, setSearch] = useState("");
  const [baseLayer, setBaseLayer] = useState<BaseLayer>("names");
  const [selectedId, setSelectedId] = useState<string>();
  const [manualFit, setManualFit] = useState(0);
  const [fullScreen, setFullScreen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);

  const { data: points = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["map", "customers", projectId || "all"],
    queryFn: () =>
      apiRequest<CustomerMapPoint[]>(`/dashboard/customer-map${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ""}`),
  });

  const counts = useMemo(() => {
    const done = stageKey ? points.filter((point) => point.done.includes(stageKey)).length : 0;
    return { all: points.length, done, pending: points.length - done };
  }, [points, stageKey]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return points.filter((point) => {
      if (query && !point.name.toLowerCase().includes(query) && !point.bpNo.toLowerCase().includes(query)) return false;
      if (!stageKey) return true;
      return point.done.includes(stageKey) ? showDone : showPending;
    });
  }, [points, stageKey, showDone, showPending, search]);

  const pinKind = (point: CustomerMapPoint): PinKind =>
    !stageKey ? "customer" : point.done.includes(stageKey) ? "done" : "pending";

  const selected = visible.find((point) => point.id === selectedId);

  // The view re-fits when the project, stages or loaded pins change, or on "Fit all"
  // (not on search, so typing doesn't keep moving the map).
  const fitKey = `${manualFit}|${projectId}|${stageKey}|${showDone}|${showPending}|${points.length}`;
  const refit = () => setManualFit((key) => key + 1);

  const mapArea = (
    <div
      className={cn(
        // isolate: Leaflet's panes (z 400-1000) and the tools here stay under dialogs, menus and the top bar.
        "relative isolate flex min-h-[520px] overflow-hidden rounded-card border border-border bg-card shadow-card",
        fullScreen ? "fixed inset-3 z-50 min-h-0" : "md:min-h-0 md:flex-1",
      )}
    >
      {panelOpen ? (
        <aside className="flex w-72 shrink-0 flex-col border-r border-border max-md:absolute max-md:inset-y-0 max-md:left-0 max-md:z-[600] max-md:bg-card max-md:shadow-lg">
          <div className="space-y-3 border-b border-border p-3">
            <div className="relative">
              <MagnifyingGlassIcon size={15} className="absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customer or BP no." className="h-8 pl-8 text-[13px]" />
            </div>
            <FormField label="Project">
            <SearchableSelect
              value={projectId || "all"}
              onValueChange={(value) => {
                setProjectId(!value || value === "all" ? "" : value);
                setSelectedId(undefined);
              }}
              options={[{ value: "all", label: "All projects" }, ...projects.map(projectOption)]}
              placeholder="All projects"
              searchPlaceholder="Search projects..."
              className="h-8 w-full text-[13px]"
            />
            </FormField>
            <FormField label="Stage">
            <SearchableSelect
              value={stageKey || "all"}
              onValueChange={(value) => {
                setStageKey(!value || value === "all" ? "" : value);
                setShowDone(true);
                setShowPending(true);
              }}
              options={[{ value: "all", label: "All customers (no stage)" }, ...MAP_STAGES.map((stage) => ({ value: stage.key, label: stage.label }))]}
              placeholder="Choose a stage"
              searchPlaceholder="Search stages..."
              className="h-8 w-full text-[13px]"
            />
            </FormField>
            {stageKey ? (
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { kind: "done", on: showDone, toggle: () => setShowDone((value) => !value), count: counts.done },
                    { kind: "pending", on: showPending, toggle: () => setShowPending((value) => !value), count: counts.pending },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={item.toggle}
                    aria-pressed={item.on}
                    title={item.on ? `Hide ${PIN_STYLE[item.kind].label.toLowerCase()}` : `Show ${PIN_STYLE[item.kind].label.toLowerCase()}`}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors",
                      item.on ? "border-border bg-card" : "border-dashed border-border bg-muted/40 opacity-60",
                    )}
                  >
                    {/* Fixed markup from our own constants. */}
                    <span className="inline-flex h-6 w-[18px] shrink-0 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: pinMarkup(item.kind) }} />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold tabular-nums text-foreground">{item.count.toLocaleString("en-IN")}</span>
                      <span className={cn("block text-xs text-muted-foreground", !item.on && "line-through")}>{PIN_STYLE[item.kind].label}</span>
                    </span>
                  </button>
                ))}
                <p className="col-span-2 text-[11px] text-muted-foreground">Tap a box to hide or show those pins.</p>
              </div>
            ) : (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {/* Fixed markup from our own constants. */}
                <span className="inline-flex h-5 w-[15px] shrink-0 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: pinMarkup("customer") }} />
                Every customer. Choose a stage to see done / pending.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between px-3 py-2 text-xs text-muted-foreground">
            <span>
              {isLoading ? "Loading..." : `${visible.length.toLocaleString("en-IN")} of ${points.length.toLocaleString("en-IN")} on map`}
            </span>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
            {visible.slice(0, LIST_LIMIT).map((point) => (
              <li key={point.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(point.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted/60",
                    point.id === selectedId && "bg-primary/8",
                  )}
                >
                  <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: PIN_STYLE[pinKind(point)].color }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-foreground">{point.name || "Unnamed customer"}</span>
                    <span className="block truncate text-xs text-muted-foreground">{point.bpNo || "-"}</span>
                  </span>
                </button>
              </li>
            ))}
            {visible.length > LIST_LIMIT ? (
              <li className="px-2 py-2 text-xs text-muted-foreground">
                Showing the first {LIST_LIMIT}. Search or filter to narrow down.
              </li>
            ) : null}
          </ul>
        </aside>
      ) : null}

      <div className="relative isolate min-w-0 flex-1">
        {isLoading ? (
          <Skeleton className="h-full w-full rounded-none" />
        ) : (
          <CustomerMapCanvas
            points={visible}
            baseLayer={baseLayer}
            fitKey={fitKey}
            selected={selected}
            onSelect={setSelectedId}
            resizeKey={`${fullScreen}-${panelOpen}`}
            stageKey={stageKey}
          />
        )}

        {/* Map tools, top left (zoom +/− is Leaflet's, top right). */}
        <div className="absolute top-3 left-3 z-[500] flex flex-col gap-1.5">
          <MapTool label={panelOpen ? "Hide panel" : "Show panel"} onClick={() => setPanelOpen((open) => !open)}>
            <SidebarSimpleIcon size={16} />
          </MapTool>
          <MapTool label="Fit all pins" onClick={refit}>
            <CornersOutIcon size={16} />
          </MapTool>
          <MapTool label={fullScreen ? "Exit full screen" : "Full screen"} onClick={() => setFullScreen((value) => !value)}>
            {fullScreen ? <ArrowsInIcon size={16} /> : <ArrowsOutIcon size={16} />}
          </MapTool>
        </div>

        {/* Map style, bottom right. */}
        <div className="absolute right-3 bottom-6 z-[500] flex rounded-lg border border-border bg-card p-0.5 shadow-card">
          {BASE_LAYERS.map((layer) => (
            <button
              key={layer.id}
              type="button"
              onClick={() => setBaseLayer(layer.id)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                baseLayer === layer.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {layer.label}
            </button>
          ))}
        </div>

        {!isLoading && (isError || points.length === 0) ? (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] flex justify-center px-16">
            <div className="pointer-events-auto rounded-lg border border-border bg-card/95 px-3 py-2 text-center text-[13px] text-muted-foreground shadow-card">
              {isError ? (
                <>
                  Couldn&apos;t load locations.{" "}
                  <button type="button" className="font-medium text-primary hover:underline" onClick={() => void refetch()}>
                    Retry
                  </button>
                </>
              ) : (
                "No customer has a location yet. Pins appear once a survey saves GPS (Capture GPS in the app)."
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <PageShell title="Map" description="Customers with a saved location, coloured by stage." hideTitle fillHeight>
      {fullScreen ? <div className="min-h-[520px] md:flex-1" /> : null}
      {mapArea}
    </PageShell>
  );
}

function MapTool({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button
      type="button"
      size="icon-sm"
      variant="outline"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="bg-card shadow-card hover:bg-muted"
    >
      {children}
    </Button>
  );
}

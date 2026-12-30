"use client";

import { useFoldedSidebar } from "@/components/layout/useFoldedSidebar";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  DownloadSimpleIcon,
  PencilSimpleIcon,
  StopCircleIcon,
  PlusIcon,
  PrinterIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { useBreadcrumbLabel } from "@/components/layout/BreadcrumbLabelContext";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageLoading } from "@/components/shared/PageLoading";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useFillMaterialFromDrawing, useSaveIsometricDrawing } from "../queries/useCustomerMutations";
import { useCustomerQuery } from "../queries/useCustomersQuery";
import type { Customer } from "../types/customer.types";
import {
  DEFAULT_DRAWN,
  PIPE_SIZES,
  blockedDirections,
  drawnLength,
  newStepId,
  overlapsDrawnPipe,
  type NippleLength,
  type IsometricDirection,
  type IsometricDrawing,
  type IsometricItem,
  type IsometricPipeSize,
  type IsometricStep,
} from "./isometric";
import { DrawingMaterials, blankFieldsFromDrawing } from "./DrawingMaterials";
import { StockFromDrawing, type StockFromDrawingHandle } from "./StockFromDrawing";
import { IsometricCanvas, type CanvasTool } from "./IsometricCanvas";
import { downloadSheetPng, printSheet } from "@/features/drawing/sheet-export";
import { ToolMark } from "./ToolMark";
import { IsometricSheet, type IsometricSheetInfo } from "./IsometricSheet";
import { IsometricStepsPanel } from "./IsometricStepsPanel";
import { IsoSelect } from "./IsoSelect";
import { SheetZoom } from "@/features/drawing/SheetZoom";
import { useDraftHistory } from "@/features/drawing/useDraftHistory";
import { useDrawingRegistry } from "./drawing-registry-hooks";

/** Sum of the customer's fittings whose name matches (e.g. every clamp), "" when none are filled. */
function fittingCount(materials: Record<string, string>, match: RegExp, except?: RegExp) {
  const numbers = Object.entries(materials)
    .filter(([name]) => match.test(name.toUpperCase()) && !except?.test(name.toUpperCase()))
    .map(([, value]) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0);
  return numbers.length ? String(numbers.reduce((sum, value) => sum + value, 0)) : "";
}

export function isometricSheetInfo(customer: Customer): IsometricSheetInfo {
  const connection = customer.customerConnection;
  const meter = customer.commissioningConversion;
  const fittings = customer.fittingsAccessories;
  const audit = customer.completionAudit;
  return {
    customerName: connection.customerName,
    bpNo: connection.trBpNo,
    mobile: connection.mobileNo,
    address: connection.fullAddress,
    projectName: customer.projectName,
    plumberName: connection.plumberName,
    meterNo: meter.meterNo,
    regulatorNo: meter.regulatorNo,
    installationDate: meter.installationDate,
    commissioningDate: meter.commissioningDate,
    conversionDate: meter.conversionDate,
    supervisorName: audit?.giCompletedBy || audit?.fittingsCompletedBy || "",
    clampCount: fittingCount(fittings?.materials ?? {}, /CLAMP/, /METER CLAMP/),
    nippleCount: fittingCount(fittings?.materials ?? {}, /NIPPLE/),
    elbowCount: fittingCount(fittings?.materials ?? {}, /ELBOW/),
  };
}

/** `/customers/[id]/isometric`: the sheet, and for admins the editor (steps left, sheet right). */
export function IsometricPage({ customerId }: { customerId: string }) {
  // The drawing needs the width: the sidebar folds here and comes back on leaving.
  useFoldedSidebar();
  // The stock materials' drawing settings (symbols, picker): the sheet re-draws when they arrive.
  useDrawingRegistry();
  const { data: customer, isLoading, isError } = useCustomerQuery(customerId);
  useBreadcrumbLabel(customerId, customer?.customerConnection.customerName);
  const { user } = useAuth();
  const canEdit = user?.role === "admin" || user?.role === "super_admin";
  // Out here, not in the workspace: a save re-keys the workspace, and the question comes right after it.
  const stock = useRef<StockFromDrawingHandle>(null);

  if (isLoading) return <PageLoading />;
  if (isError || !customer) return <p className="p-4 text-sm text-destructive">Unable to load this customer.</p>;

  // Keyed by the saved drawing, so a fresh save resets the editor state.
  return (
    <>
      <IsometricWorkspace key={customer.isometricDrawing?.updatedAt ?? "new"} customer={customer} canEdit={canEdit} onSaved={(steps) => stock.current?.start(true, steps)} />
      {canEdit ? <StockFromDrawing hideButton handle={stock} steps={customer.isometricDrawing?.steps ?? []} customer={customer} /> : null}
    </>
  );
}

const KEY_DIRECTIONS: Record<string, IsometricDirection> = { u: "up", d: "down", r: "right", l: "left", f: "front", b: "back" };

/** `onSaved`: after a save (and the material put in the customer), the page asks about the stock, for the drawing as saved. */
function IsometricWorkspace({ customer, canEdit, onSaved }: { customer: Customer; canEdit: boolean; onSaved: (steps: IsometricStep[]) => void }) {
  const saved = customer.isometricDrawing;
  const hasDrawing = Boolean(saved?.steps.length);
  const [editing, setEditing] = useState(canEdit && !hasDrawing);
  const { draft, setDraft, undo: undoDraft, redo, reset, canUndo, canRedo } = useDraftHistory<IsometricDrawing>(() => saved ?? { steps: [] });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** The step under the mouse in the list, lit up on the grid. */
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [tool, setTool] = useState<CanvasTool>("pipe");
  const [newSize, setNewSize] = useState<IsometricPipeSize>(() => {
    const last = [...(saved?.steps ?? [])].reverse().find((step) => step.kind === "pipe");
    return last?.kind === "pipe" ? last.size : "3/4";
  });
  const [lengthEditId, setLengthEditId] = useState<string | null>(null);
  /** Full stop: the line ends here; the next click picks the joint a new line starts from. */
  const [stopped, setStopped] = useState(false);
  const [view, setView] = useState<"draw" | "sheet">("draw");
  const save = useSaveIsometricDrawing(customer.id);
  const fill = useFillMaterialFromDrawing(customer.id);
  const sheetRef = useRef<SVGSVGElement>(null);
  const info = isometricSheetInfo(customer);
  const fileName = `Isometric-${info.bpNo || info.customerName || customer.id}`.replace(/[^\w.-]+/g, "_");

  const undo = () => {
    if (undoDraft()) setLengthEditId(null);
  };

  const steps = draft.steps;
  const selectedIndex = selectedId ? steps.findIndex((step) => step.id === selectedId) : -1;
  /** New steps go in after the selected one, or at the end. */
  const insertIndex = selectedIndex >= 0 ? selectedIndex + 1 : steps.length;

  const insert = (step: IsometricStep, at = insertIndex) => {
    setDraft((current) => ({ ...current, steps: [...current.steps.slice(0, at), step, ...current.steps.slice(at)] }));
    setSelectedId(step.id);
  };

  const lastLength = () => {
    const last = [...steps.slice(0, insertIndex)].reverse().find((step) => step.kind === "pipe");
    return last?.kind === "pipe" ? last.length : 1;
  };

  /** `drawn`: how long it is drawn (grid units, where the mouse ended it); the metres are typed. */
  const addPipe = (dir: IsometricDirection, drawn = DEFAULT_DRAWN) => {
    if (blockedDirections(steps, insertIndex).has(dir)) {
      toast.error("A pipe can't run back over the pipe it joins - pick another direction");
      return;
    }
    if (overlapsDrawnPipe(steps, insertIndex, dir, drawn)) {
      toast.error("That would draw the pipe over another pipe - pick another direction or a shorter run");
      return;
    }
    const id = newStepId();
    insert({ id, kind: "pipe", dir, length: lastLength(), size: newSize, drawn });
    setLengthEditId(id);
    setStopped(false);
  };

  /** `code`: the material's catalogue code (what the picker chose). */
  const addItem = (kind: IsometricItem, afterIndex: number, code: string) => {
    // An appliance valve or a plug is the end of a line: stop, so the next click picks where the next one starts.
    if (kind === "appliance" || kind === "plug") setStopped(true);
    insert(
      {
        id: newStepId(),
        kind,
        label: kind === "meter" ? info.meterNo : kind === "regulator" ? info.regulatorNo : "",
        variant: code,
      },
      afterIndex + 1,
    );
  };

  /** A tee: added at the end; the next pipes start from the end of step `from` (null: the start). */
  const addBranch = (from: string | null) => {
    const point = from ? steps.find((step) => step.id === from) : null;
    const id = newStepId();
    setDraft((current) => ({ ...current, steps: [...current.steps, { id, kind: "branch", from: point?.kind === "branch" ? point.from : from }] }));
    setSelectedId(id);
    setLengthEditId(null);
    setTool("pipe");
    setStopped(false);
  };

  const removeSelected = () => {
    if (selectedIndex < 0) return;
    setDraft((current) => ({ ...current, steps: current.steps.filter((step) => step.id !== selectedId) }));
    setSelectedId(steps[selectedIndex - 1]?.id ?? null);
    setLengthEditId(null);
  };

  /** The typed length (a nipple: its own length, and it counts as a nipple too). Drawn length stays. */
  const finishLength = (stepId: string, metres: number | null, nipple?: NippleLength) => {
    setLengthEditId(null);
    if (metres === null) return;
    setDraft((current) => ({
      ...current,
      steps: current.steps.map((step) => {
        if (step.id !== stepId || step.kind !== "pipe") return step;
        // Older drawings were drawn from the metres: keep how they look when the length changes.
        const drawn = step.drawn ?? drawnLength(Number(step.length) || 0);
        // A typed length is a plain pipe; a nipple button makes it a nipple.
        return { ...step, length: metres, drawn, nipple };
      }),
    }));
  };

  // Keyboard: U D R L F B add a pipe, Delete removes, Esc deselects, Ctrl+Z / Ctrl+Y.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName)) return;
    if (target?.closest("[role=dialog], [role=listbox], [role=combobox], [data-slot=select-trigger]")) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === "z") {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    } else if ((event.ctrlKey || event.metaKey) && key === "y") {
      event.preventDefault();
      redo();
    } else if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    } else if (KEY_DIRECTIONS[key]) {
      event.preventDefault();
      setTool("pipe");
      addPipe(KEY_DIRECTIONS[key]);
    } else if (key === "." || key === "s") {
      // Full stop: end the line here (again to carry on).
      event.preventDefault();
      setTool("pipe");
      setStopped((value) => !value);
    } else if (key === "v") {
      event.preventDefault();
      setTool("select");
    } else if (key === "delete" || key === "backspace") {
      event.preventDefault();
      removeSelected();
    } else if (key === "escape") {
      setSelectedId(null);
      setLengthEditId(null);
      setTool("pipe");
    }
  });
  useEffect(() => {
    if (!editing) return;
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [editing]);

  const handleSave = async () => {
    try {
      // Not into stock yet: once saved, the page asks whether to add the material to inventory.
      await save.mutateAsync({ drawing: draft, stock: false });
      setEditing(false);
      // The drawing's material goes into the customer's blank fields straight away (GI pipe,
      // valves, fittings); what is already typed stays, the card below shows any difference.
      const blank = blankFieldsFromDrawing(draft.steps, customer);
      if (blank) await fill.mutateAsync({ ...blank, replace: [], stock: false }).catch(() => undefined);
      onSaved(draft.steps);
    } catch {
      // The mutation shows the error; the changes stay in the editor.
    }
  };

  const cancel = () => {
    reset(saved ?? { steps: [] });
    setSelectedId(null);
    setLengthEditId(null);
    setEditing(false);
  };

  const download = async () => {
    if (!sheetRef.current) return;
    try {
      await downloadSheetPng(sheetRef.current, `${fileName}.png`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't download the sheet");
    }
  };

  const actions = editing ? (
    <>
      {hasDrawing ? (
        <Button type="button" variant="outline" onClick={cancel} disabled={save.isPending}>
          Cancel
        </Button>
      ) : null}
      <Button type="button" onClick={() => void handleSave()} disabled={save.isPending || steps.length === 0}>
        {save.isPending ? "Saving..." : "Save drawing"}
      </Button>
    </>
  ) : (
    <>
      {hasDrawing ? (
        <>
          <Button type="button" variant="outline" onClick={() => void download()}>
            <DownloadSimpleIcon /> Download
          </Button>
          <Button type="button" variant="outline" onClick={() => sheetRef.current && printSheet(sheetRef.current, fileName)}>
            <PrinterIcon /> Print / PDF
          </Button>
        </>
      ) : null}
      {canEdit ? (
        <Button type="button" onClick={() => setEditing(true)}>
          {hasDrawing ? <PencilSimpleIcon /> : <PlusIcon />}
          {hasDrawing ? "Edit drawing" : "Create drawing"}
        </Button>
      ) : null}
    </>
  );

  const toolButton = (value: CanvasTool, label: string) => (
    <Button
      key={value}
      type="button"
      size="sm"
      variant={tool === value ? "default" : "outline"}
      onClick={() => setTool(value)}
    >
      <ToolMark kind={value} />
      {label}
    </Button>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Isometric Drawing"
        eyebrow={[info.customerName, info.bpNo].filter(Boolean).join(" · ")}
        backHref={`/customers/${customer.id}`}
        actions={actions}
      />

      {editing ? (
        <div className="grid h-[calc(100vh-190px)] min-h-[560px] grid-cols-[440px_minmax(0,1fr)] overflow-hidden rounded-card border border-border bg-card shadow-card">
          <div className="min-h-0 border-r border-border">
            <IsometricStepsPanel
              draft={draft}
              setDraft={setDraft}
              selectedId={selectedId}
              onSelect={(id) => {
                setSelectedId(id);
                setLengthEditId(null);
              }}
              onAddPipe={(dir) => addPipe(dir)}
              onAddItem={(kind, code) => addItem(kind, insertIndex - 1, code)}
              onAddBranch={() => addBranch(selectedId)}
              footer={<DrawingMaterials steps={steps} customer={customer} className="pt-4" />}
              onHover={setHoveredId}
            />
          </div>
          <div className="flex min-h-0 min-w-0 flex-col">
            <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
              <div className="mr-2 flex rounded-lg border border-border p-0.5">
                {(["draw", "sheet"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setView(value)}
                    className={`rounded-md px-3 py-1 text-xs font-semibold ${view === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {value === "draw" ? "Draw" : "Sheet"}
                  </button>
                ))}
              </div>
              {view === "draw" ? (
                <>
                  {toolButton("select", "Select")}
                  {toolButton("pipe", "Pipe")}
                  <Button
                    type="button"
                    size="sm"
                    variant={stopped ? "default" : "outline"}
                    title="End the line here; then click a joint to start the next line from there (key: . or S)"
                    onClick={() => {
                      setTool("pipe");
                      setStopped((value) => !value);
                    }}
                  >
                    <StopCircleIcon />
                    {stopped ? "Line stopped" : "Stop line"}
                  </Button>
                  {toolButton("item", "Material")}
                  <IsoSelect<IsometricPipeSize>
                    ariaLabel="Size of new pipes"
                    size="xs"
                    className="ml-1"
                    value={newSize}
                    options={PIPE_SIZES.map((size) => ({ value: size.value, label: `New pipe ${size.label}` }))}
                    onChange={setNewSize}
                  />
                </>
              ) : null}
              <div className="ml-auto flex items-center gap-1">
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
                  <ArrowCounterClockwiseIcon />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo}>
                  <ArrowClockwiseIcon />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Delete selected" title="Delete selected (Del)" disabled={selectedIndex < 0} onClick={removeSelected}>
                  <TrashIcon />
                </Button>
              </div>
            </div>
            <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
              {view === "draw" ? (
                <IsometricCanvas
                  steps={steps}
                  selectedId={selectedId}
                  hoveredId={hoveredId}
                  activeIndex={insertIndex}
                  tool={tool}
                  lengthEditId={lengthEditId}
                  onPick={(id) => {
                    setSelectedId(id);
                    setLengthEditId(null);
                  }}
                  onClearSelection={() => setSelectedId(null)}
                  onPlacePipe={(dir, units) => addPipe(dir, units)}
                  onPlaceItem={(kind, afterIndex, code) => addItem(kind, afterIndex, code)}
                  onBranch={addBranch}
                  stopped={stopped}
                  onResume={() => setStopped(false)}
                  onLengthDone={finishLength}
                  onStepChange={(id, patch) => {
                    const index = steps.findIndex((step) => step.id === id);
                    if (patch.dir && index >= 0) {
                      const rest = steps.filter((step) => step.id !== id);
                      if (blockedDirections(rest, index).has(patch.dir)) {
                        toast.error("That direction would run back over the next or previous pipe");
                        return;
                      }
                    }
                    setDraft((current) => ({
                      ...current,
                      steps: current.steps.map((step) => (step.id === id && step.kind === "pipe" ? { ...step, ...patch } : step)),
                    }));
                  }}
                  blocked={blockedDirections(steps, insertIndex)}
                  onStepRemove={(id) => {
                    const at = steps.findIndex((step) => step.id === id);
                    setDraft((current) => ({ ...current, steps: current.steps.filter((step) => step.id !== id) }));
                    setSelectedId(steps[at - 1]?.id ?? null);
                    setLengthEditId(null);
                  }}
                  onLengthEdit={(id) => {
                    setSelectedId(id);
                    setLengthEditId(id);
                  }}
                />
              ) : (
                <SheetZoom className="h-full bg-muted/40">
                  <IsometricSheet drawing={draft} info={info} className="block h-auto w-full rounded-md bg-white shadow-card" />
                </SheetZoom>
              )}
            </div>
            {view === "draw" ? (
              <p className="shrink-0 border-t border-border px-3 py-1.5 text-xs text-muted-foreground">
                {tool === "select"
                  ? "Click a pipe or item to select it (right-click for its menu), or empty grid to let go. Nothing is added in this mode. Keys: V select · Del removes · Esc deselects."
                  : tool === "pipe" && stopped
                  ? "Line stopped: click any joint to start a new line from there (or the end point to carry on). Nothing follows the mouse now. Key . or S toggles."
                  : tool === "pipe"
                  ? "Move from the orange point and click to add a pipe, then type its length. Click a joint on the line to start a second line (tee) from there. Keys: U D R L F B add a pipe · V select mode · Del removes · Esc deselects."
                  : "Click a joint on the line (or anywhere for the orange point) and pick the material: valves, regulator, meter, fittings, nipples, gutka, RCC guard... with their sizes."}
                {selectedIndex >= 0 ? " New steps go in after the selected one." : ""}
              </p>
            ) : null}
          </div>
        </div>
      ) : hasDrawing && saved ? (
        <SheetZoom fit="width" maxWidth={820} className="h-[calc(100vh-190px)] min-h-[560px] rounded-card border border-border bg-muted/40">
          <IsometricSheet drawing={saved} info={info} svgRef={sheetRef} className="block h-auto w-full rounded-md bg-white shadow-card" />
        </SheetZoom>
      ) : (
        <p className="rounded-card border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
          No isometric drawing for this customer yet.
        </p>
      )}
    </div>
  );
}

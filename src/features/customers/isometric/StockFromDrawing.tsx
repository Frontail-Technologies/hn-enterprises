"use client";

import { round2 } from "@/lib/format";
import { FormField } from "@/components/shared/FormField";
import { useImperativeHandle, useState, type Ref } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PackageIcon, WarningIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { materialsApi } from "@/features/commercial/services/materials.service";
import { apiRequest } from "@/lib/api-client";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { customerKey } from "../queries/customer.query-keys";
import { useRosterQuery } from "@/features/management/hooks/useAttendance";
import { usePlumbersQuery } from "@/features/plumbers/hooks/usePlumbers";
import { onlyPlumbers } from "@/features/plumbers/utils/plumber-label";
import type { Customer } from "../types/customer.types";
import { stockCategoryOf, stockUnitOf } from "./catalogue";
import { valvesAsMaterials } from "../fittings/valves";
import { stockMaterials, type IsometricStep } from "./isometric";
import { includePipeFlag, pipeTicked } from "./stock-choice";

type StockRow = { name: string; unit: string; qty: number; materialId: string | null; held: number; short: number; gc?: boolean; plumberName?: string };
/** The 20 mm MDPE pipe of the GC (Under + Above GC), apart: `included` is the server's default tick. */
type PipeRow = { name: string; unit: string; qty: number; materialId: string | null; held: number; short: number; entered: boolean; included: boolean; byHand: boolean };
type StockResult = { gcPlumberName?: string | null; noPlumberFor?: string[]; plumberName: string; supervisorName: string | null; earlierEntries: number; posted: number; rows: StockRow[]; pipe?: PipeRow | null; byHand?: string[] };
/** The plumber who took the material (their balance), and the supervisor's name on the entry (optional). */
type Target = {
  plumberId: string;
  supervisorId: string;
  /** Who did the GC (its pipe and fittings are theirs; "" = the plumber above), and the supervisor of it. Null: no GC material, not asked. */
  gc: { plumberId: string; supervisorId: string } | null;
};

/** `includePipe`: the admin's tick for the 20 mm pipe; left out, the server goes by whether it was entered before. */
const post = (customerId: string, items: { name: string; qty: number; unit: string }[], confirm: boolean, target: Target, includePipe?: boolean) =>
  apiRequest<StockResult>(`/customers/${customerId}/stock-from-drawing`, {
    method: "POST",
    body: JSON.stringify({ items, confirm, plumberId: target.plumberId, ...(target.supervisorId ? { supervisorId: target.supervisorId } : {}), ...(target.gc ? { gcPlumberId: target.gc.plumberId, gcSupervisorId: target.gc.supervisorId } : {}), ...(includePipe === undefined ? {} : { includePipe }) }),
  });


/**
 * The customer's material (drawing, GI and GC lists, each once) in the stock sheet as their
 * plumber's consumption. Saving the customer or drawing does this by itself; the button is for
 * older customers and for another plumber: a preview (item, qty, what the plumber holds, how much is
 * short), then one click. What was entered before is replaced, not added to.
 */
/** Opens the dialog from outside: the drawing page does, right after the drawing is saved. */
export type StockFromDrawingHandle = {
  /** `steps`: the drawing as just saved (the page's props may not have it yet); preview and confirm both use it. */
  start: (afterSave?: boolean, steps?: IsometricStep[]) => void;
};

/** The customer has GC material: the 20 mm pipe (Under + Above GC) or GC fittings. */
export const hasGcMaterial = (customer: Customer) =>
  (Number(customer.lmcPipelineWork?.fourMetresUnderGc) || 0) + (Number(customer.lmcPipelineWork?.fourMetresAboveGc) || 0) > 0 || Object.keys(customer.mdpeFittings.materials ?? {}).length > 0;

export function StockFromDrawing({
  steps,
  customer,
  hideButton = false,
  handle,
}: {
  steps: IsometricStep[];
  customer: Customer;
  /** Only the dialog (opened through `handle`), no button. */
  hideButton?: boolean;
  handle?: Ref<StockFromDrawingHandle>;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  /** Opened by saving the drawing: asks whether to enter it ("Not now" leaves the stock as it was). */
  const [afterSave, setAfterSave] = useState(false);
  /** The admin's tick for the 20 mm pipe (null: as the server suggests, i.e. yes once it was entered). */
  const [pipeTick, setPipeTick] = useState<boolean | null>(null);
  const [result, setResult] = useState<StockResult | null>(null);
  const [busy, setBusy] = useState(false);
  const gcWork = customer.lmcPipelineWork;
  const hasGc = hasGcMaterial(customer);
  /** As saved on the customer; read again each time the dialog opens. */
  const savedTarget = (): Target => ({
    plumberId: customer.customerConnection.plumberId ?? "",
    supervisorId: "",
    gc: hasGc ? { plumberId: gcWork?.gcPlumberId ?? "", supervisorId: gcWork?.gcSupervisorId ?? "" } : null,
  });
  const [target, setTarget] = useState<Target>(savedTarget);
  const { data: plumberRows = [] } = usePlumbersQuery();
  const { data: supervisors = [] } = useRosterQuery("supervisor");
  const plumberOptions = onlyPlumbers(plumberRows).map((plumber) => ({
    value: plumber.id,
    label: plumber.name,
    secondary: plumber.id === customer.customerConnection.plumberId ? "This customer's plumber" : undefined,
  }));
  /** The items this dialog was opened with: preview and confirm send the same ones (null: from the props). */
  const [openedItems, setOpenedItems] = useState<ReturnType<typeof stockMaterials> | null>(null);
  const items = openedItems ?? stockMaterials(steps);
  const listed =
    [customer.fittingsAccessories.materials, customer.mdpeFittings.materials].some((materials) => Object.keys(materials ?? {}).length) ||
    Object.keys(valvesAsMaterials(customer.valvesRegulators, [])).length > 0 ||
    hasGc;

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't do that");
    } finally {
      setBusy(false);
    }
  };

  /** The preview for a plumber (none until one is picked). */
  const preview = (next: Target, list = items, tick = pipeTick) => {
    setTarget(next);
    setResult(null);
    if (!next.plumberId && !next.gc?.plumberId) return;
    void run(async () => setResult(await post(customer.id, list, false, next, tick ?? undefined)));
  };
  const pipe = result?.pipe ?? null;
  /** Whether the pipe goes in: the admin's tick, else the server's default. */
  const pipeOn = pipeTicked(pipe, pipeTick);
  const missing = result?.rows.filter((row) => !row.materialId) ?? [];
  const short = result?.rows.filter((row) => row.materialId && row.short > 0) ?? [];

  const addMissing = () =>
    run(async () => {
      for (const row of missing) {
        await materialsApi.create({ name: row.name, category: stockCategoryOf(row.name), unit: stockUnitOf(row.name, row.unit), reorderLevel: "0" });
      }
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
      toast.success(`${missing.length} item${missing.length === 1 ? "" : "s"} added to the stock master`);
      setResult(await post(customer.id, items, false, target, pipeTick ?? undefined));
    });

  const confirm = () =>
    run(async () => {
      const done = await post(customer.id, items, true, target, includePipeFlag(pipe, pipeTick));
      setResult(done);
      // The GC plumber picked here is kept on the customer.
      if (target.gc) void queryClient.invalidateQueries({ queryKey: customerKey(customer.id) });
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
      void queryClient.invalidateQueries({ queryKey: ["inventory", "overview"] });
      toast.success(done.posted ? `${done.posted} item${done.posted === 1 ? "" : "s"} entered as ${done.plumberName}'s consumption${done.gcPlumberName && done.gcPlumberName !== done.plumberName ? `, the GC as ${done.gcPlumberName}'s` : ""}` : "Already in stock: nothing changed");
      if (!done.posted) {
        setOpen(false);
        setOpenedItems(null);
      }
    });

  const start = (fromSave = false, freshSteps?: IsometricStep[]) => {
    const list = stockMaterials(freshSteps ?? steps);
    if (!list.length && !listed) return;
    setAfterSave(fromSave);
    setPipeTick(null);
    setOpenedItems(list);
    setOpen(true);
    preview(savedTarget(), list, null);
  };
  useImperativeHandle(handle, () => ({ start }));

  if (!items.length && !listed) return null;
  return (
    <>
      {hideButton ? null : <Button
        type="button"
        size="sm"
        variant="outline"
        className="mt-2 w-full"
        disabled={busy}
        onClick={() => start()}
      >
        <PackageIcon />
        Enter in the stock sheet
      </Button>}

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (busy || next) return;
          setOpen(false);
          setResult(null);
          setOpenedItems(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{result?.posted ? "Entered in the stock sheet" : afterSave ? "Drawing saved. Add the material to inventory?" : "Enter this customer's material in stock?"}</DialogTitle>
            <DialogDescription>
              {result?.posted
                ? `${result.posted} item${result.posted === 1 ? " is" : "s are"} now ${result.plumberName}'s consumption for this customer (Inventory › Consumption). Where the plumber held too little, the short quantity still has to be issued to them.`
                : `Entered as the plumber's consumption for this customer (their plumber balance).${result?.earlierEntries ? ` The ${result.earlierEntries === 1 ? "entry" : `${result.earlierEntries} entries`} made for this customer before ${result.earlierEntries === 1 ? "is" : "are"} replaced.` : ""}`}
            </DialogDescription>
          </DialogHeader>
          {!result?.posted ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label={target.gc ? "GI: plumber who took the material" : "Plumber who took the material"}>
                <SearchableSelect
                  options={plumberOptions}
                  value={target.plumberId}
                  disabled={busy}
                  onValueChange={(plumberId) => preview({ ...target, plumberId })}
                  placeholder="Pick the plumber"
                  searchPlaceholder="Search plumber..."
                  emptyMessage="No plumbers."
                />
              </FormField>
              <FormField label={target.gc ? "GI: supervisor (optional)" : "Supervisor (optional, name on the entry)"}>
                <SearchableSelect
                  options={[{ value: "", label: "None" }, ...supervisors.map((user) => ({ value: user.id, label: user.name }))]}
                  value={target.supervisorId}
                  disabled={busy}
                  onValueChange={(supervisorId) => preview({ ...target, supervisorId })}
                  placeholder="None"
                  searchPlaceholder="Search supervisor..."
                  emptyMessage="No active supervisors."
                />
              </FormField>
              {target.gc ? (
                <>
                  <FormField label="GC: plumber who did it">
                    <SearchableSelect
                      options={[{ value: "", label: "Same as GI" }, ...plumberOptions]}
                      value={target.gc.plumberId}
                      disabled={busy}
                      onValueChange={(plumberId) => target.gc && preview({ ...target, gc: { ...target.gc, plumberId: plumberId ?? "" } })}
                      placeholder="Same as GI"
                      searchPlaceholder="Search plumber..."
                      emptyMessage="No plumbers."
                    />
                  </FormField>
                  <FormField label="GC: supervisor (optional)">
                    <SearchableSelect
                      options={[{ value: "", label: "None" }, ...supervisors.map((user) => ({ value: user.id, label: user.name }))]}
                      value={target.gc.supervisorId}
                      disabled={busy}
                      onValueChange={(supervisorId) => target.gc && preview({ ...target, gc: { ...target.gc, supervisorId: supervisorId ?? "" } })}
                      placeholder="None"
                      searchPlaceholder="Search supervisor..."
                      emptyMessage="No active supervisors."
                    />
                  </FormField>
                </>
              ) : null}
            </div>
          ) : null}
          {!result ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{busy ? "Working out the stock..." : "Pick the plumber to see what they hold."}</p>
          ) : null}
          {result?.rows.length ? (
          <div className="max-h-[55vh] overflow-y-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-1.5 text-left font-medium">Item</th>
                  <th className="px-3 py-1.5 text-right font-medium">Qty</th>
                  <th className="px-3 py-1.5 text-right font-medium">With plumber</th>
                  <th className="px-3 py-1.5 text-right font-medium">Short (to issue)</th>
                </tr>
              </thead>
              <tbody>
                {result?.rows.map((row) => (
                  <tr key={row.name} className="border-t border-border">
                    <td className="px-3 py-1.5">
                      {row.name}
                      {row.gc && row.plumberName ? <span className="ml-2 text-xs text-muted-foreground">GC · {row.plumberName}</span> : null}
                      {!row.materialId ? <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">not in stock master</span> : null}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">
                      {round2(row.qty)} {row.unit}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{row.materialId ? round2(row.held) : "-"}</td>
                    <td className={`px-3 py-1.5 text-right font-semibold tabular-nums ${row.short > 0 ? "text-destructive" : "text-muted-foreground"}`}>{row.materialId ? (row.short > 0 ? round2(row.short) : "-") : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          ) : null}
          {pipe && !result?.posted ? (
            <div className="rounded-lg border border-border p-3 text-sm">
              <label className="flex items-start gap-2">
                <Checkbox
                  checked={pipeOn}
                  disabled={busy || pipe.byHand || pipe.qty <= 0}
                  onCheckedChange={(checked) => setPipeTick(Boolean(checked))}
                  className="mt-0.5"
                />
                <span className="flex-1">
                  <span className="font-medium">{pipe.name}</span>
                  <span className="text-muted-foreground"> · GC Under + Above: {round2(pipe.qty)} {pipe.unit}</span>
                  <span className="block text-xs text-muted-foreground">
                    {pipe.byHand
                      ? "Already entered by hand for this customer: left out, so it isn't counted twice."
                      : pipe.qty <= 0
                        ? "Under / Above GC is 0: the pipe entry made before is taken back."
                        : `${pipe.entered ? "Entered before for this customer." : "Not entered yet: tick to add it (older customers are left to you)."} With plumber ${round2(pipe.held)}${pipe.short > 0 ? `, short ${round2(pipe.short)}` : ""}.`}
                  </span>
                </span>
              </label>
            </div>
          ) : null}
          {short.length ? (
            <p className="flex items-center gap-1.5 text-xs text-destructive">
              <WarningIcon /> {short.length} item{short.length === 1 ? "" : "s"} short with the plumber: the entry is still made; issue the short quantity to them from the Store Issue Book.
            </p>
          ) : null}
          {result?.byHand?.length && !result.posted ? (
            <p className="flex items-center gap-1.5 text-xs text-destructive">
              <WarningIcon /> Already entered by hand for this customer: {result.byHand.join(", ")}. Entering here counts {result.byHand.length === 1 ? "it" : "them"} twice; delete the hand entry in Inventory first.
            </p>
          ) : null}
          {missing.length && !result?.posted ? (
            <p className="text-xs text-muted-foreground">{missing.length} item{missing.length === 1 ? " is" : "s are"} not in the stock master, so {missing.length === 1 ? "it is" : "they are"} left out. Add them to the master to include them.</p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setResult(null);
                setOpenedItems(null);
              }}
            >
              {result?.posted ? "Close" : afterSave ? "Not now" : "Cancel"}
            </Button>
            {!result?.posted && missing.length ? (
              <Button type="button" variant="outline" disabled={busy} onClick={() => void addMissing()}>
                Add {missing.length} to the stock master
              </Button>
            ) : null}
            {!result?.posted ? (
              <Button type="button" disabled={busy || !(result?.rows.some((row) => row.materialId) || pipeOn || pipe?.entered)} onClick={() => void confirm()}>
                {busy ? "Entering..." : "Enter in stock"}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

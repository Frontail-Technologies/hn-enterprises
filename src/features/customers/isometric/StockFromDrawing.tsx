"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PackageIcon, WarningIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { materialsApi } from "@/features/commercial/services/materials.service";
import { apiRequest } from "@/lib/api-client";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { useRosterQuery } from "@/features/management/hooks/useAttendance";
import { usePlumbersQuery } from "@/features/plumbers/hooks/usePlumbers";
import { onlyPlumbers } from "@/features/plumbers/utils/plumber-label";
import type { Customer } from "../types/customer.types";
import { stockCategoryOf, stockUnitOf } from "./catalogue";
import { drawingMaterials, type IsometricStep } from "./isometric";

type StockRow = { name: string; unit: string; qty: number; materialId: string | null; held: number; short: number };
type StockResult = { plumberName: string; supervisorName: string | null; earlierEntries: number; posted: number; rows: StockRow[] };
/** The plumber who took the material (their balance), and the supervisor's name on the entry (optional). */
type Target = { plumberId: string; supervisorId: string };

const post = (customerId: string, items: { name: string; qty: number; unit: string }[], confirm: boolean, target: Target) =>
  apiRequest<StockResult>(`/customers/${customerId}/stock-from-drawing`, {
    method: "POST",
    body: JSON.stringify({ items, confirm, plumberId: target.plumberId, ...(target.supervisorId ? { supervisorId: target.supervisorId } : {}) }),
  });


/**
 * The drawing's material into the stock sheet as the customer's plumber's consumption: a preview
 * (item, qty, what the plumber holds, how much is short), then one click enters it. Posting again
 * after the drawing changes replaces the earlier entries.
 */
export function StockFromDrawing({ steps, customer }: { steps: IsometricStep[]; customer: Customer }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<StockResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState<Target>({ plumberId: customer.customerConnection.plumberId ?? "", supervisorId: "" });
  const { data: plumberRows = [] } = usePlumbersQuery();
  const { data: supervisors = [] } = useRosterQuery("supervisor");
  const plumberOptions = onlyPlumbers(plumberRows).map((plumber) => ({
    value: plumber.id,
    label: plumber.name,
    secondary: plumber.id === customer.customerConnection.plumberId ? "This customer's plumber" : undefined,
  }));
  const items = drawingMaterials(steps)
    .filter((material) => material.stock !== false && material.qty > 0)
    .map((material) => ({ name: material.label, qty: material.qty, unit: material.unit }));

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
  const preview = (next: Target) => {
    setTarget(next);
    setResult(null);
    if (!next.plumberId) return;
    void run(async () => setResult(await post(customer.id, items, false, next)));
  };
  const missing = result?.rows.filter((row) => !row.materialId) ?? [];
  const short = result?.rows.filter((row) => row.materialId && row.short > 0) ?? [];

  const addMissing = () =>
    run(async () => {
      for (const row of missing) {
        await materialsApi.create({ name: row.name, category: stockCategoryOf(row.name), unit: stockUnitOf(row.name, row.unit), reorderLevel: "0" });
      }
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
      toast.success(`${missing.length} item${missing.length === 1 ? "" : "s"} added to the stock master`);
      setResult(await post(customer.id, items, false, target));
    });

  const confirm = () =>
    run(async () => {
      const done = await post(customer.id, items, true, target);
      setResult(done);
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
      toast.success(`${done.posted} item${done.posted === 1 ? "" : "s"} entered as ${done.plumberName}'s consumption`);
    });

  if (!items.length) return null;
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="mt-2 w-full"
        disabled={busy}
        onClick={() => {
          setOpen(true);
          preview(target);
        }}
      >
        <PackageIcon />
        Enter in the stock sheet
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (busy || next) return;
          setOpen(false);
          setResult(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{result?.posted ? "Entered in the stock sheet" : "Enter the drawing's material in stock?"}</DialogTitle>
            <DialogDescription>
              {result?.posted
                ? `${result.posted} items are now ${result.plumberName}'s consumption for this customer (Inventory › Consumption). Where the plumber held too little, the short quantity still has to be issued to them.`
                : `Entered as the plumber's consumption for this customer (their plumber balance).${result?.earlierEntries ? ` The ${result.earlierEntries} entries made from this drawing before are taken back first.` : ""}`}
            </DialogDescription>
          </DialogHeader>
          {!result?.posted ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Plumber who took the material</p>
                <SearchableSelect
                  options={plumberOptions}
                  value={target.plumberId}
                  disabled={busy}
                  onValueChange={(plumberId) => preview({ ...target, plumberId })}
                  placeholder="Pick the plumber"
                  searchPlaceholder="Search plumber..."
                  emptyMessage="No plumbers."
                />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Supervisor (optional, name on the entry)</p>
                <SearchableSelect
                  options={[{ value: "", label: "None" }, ...supervisors.map((user) => ({ value: user.id, label: user.name }))]}
                  value={target.supervisorId}
                  disabled={busy}
                  onValueChange={(supervisorId) => preview({ ...target, supervisorId })}
                  placeholder="None"
                  searchPlaceholder="Search supervisor..."
                  emptyMessage="No active supervisors."
                />
              </div>
            </div>
          ) : null}
          {!result ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{busy ? "Working out the stock..." : "Pick the plumber to see what they hold."}</p>
          ) : null}
          {result ? (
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
                      {!row.materialId ? <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">not in stock master</span> : null}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">
                      {row.qty} {row.unit}
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{row.materialId ? row.held : "-"}</td>
                    <td className={`px-3 py-1.5 text-right font-semibold tabular-nums ${row.short > 0 ? "text-destructive" : "text-muted-foreground"}`}>{row.materialId ? (row.short > 0 ? row.short : "-") : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          ) : null}
          {short.length ? (
            <p className="flex items-center gap-1.5 text-xs text-destructive">
              <WarningIcon /> {short.length} item{short.length === 1 ? "" : "s"} short with the plumber: the entry is still made; issue the short quantity to them from the Store Issue Book.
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
              }}
            >
              {result?.posted ? "Close" : "Cancel"}
            </Button>
            {!result?.posted && missing.length ? (
              <Button type="button" variant="outline" disabled={busy} onClick={() => void addMissing()}>
                Add {missing.length} to the stock master
              </Button>
            ) : null}
            {!result?.posted ? (
              <Button type="button" disabled={busy || !result?.rows.some((row) => row.materialId)} onClick={() => void confirm()}>
                {busy ? "Entering..." : "Enter in stock"}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

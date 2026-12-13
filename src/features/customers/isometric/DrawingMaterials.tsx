"use client";

import { useState } from "react";
import { ArrowSquareInIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useFillMaterialFromDrawing } from "../queries/useCustomerMutations";
import type { Customer } from "../types/customer.types";
import { materialQty } from "../fittings/fittings";
import { drawingMaterials, formatMetres, type DrawingMaterial, type IsometricStep } from "./isometric";

/** "section.field" -> [section, field] (a fitting's field is its material name, which can hold dots). */
export const splitField = (field: string) => {
  const at = field.indexOf(".");
  return [field.slice(0, at), field.slice(at + 1)] as const;
};

/** What the customer's record already has for a material field ("section.field"), "" if blank. */
function typedValue(customer: Customer, field: string | undefined) {
  if (!field) return "";
  const [section, key] = splitField(field);
  if (section === "fittingsAccessories") {
    const materials = customer.fittingsAccessories.materials;
    // GI elbows typed as M/F elbows count as typed (as the server fills them).
    const twin = key.replace(/GI\s*ELBOW/i, "M/F ELBOW");
    return [materialQty(materials, key), twin !== key ? materialQty(materials, twin) : ""].filter(Boolean).join(" + ");
  }
  const data = (customer as unknown as Record<string, Record<string, unknown> | undefined>)[section];
  return String(data?.[key] ?? "").trim();
}

const qtyText = (material: DrawingMaterial) => String(Math.round(material.qty * 100) / 100);

/**
 * What the drawing would put into the customer's blank fields (typed ones are kept), as the body
 * of the fill call; null when nothing is blank. Used when a drawing is saved.
 */
export function blankFieldsFromDrawing(steps: IsometricStep[], customer: Customer) {
  const body: Record<string, Record<string, string>> = {};
  for (const material of drawingMaterials(steps)) {
    if (!material.field || material.qty <= 0 || typedValue(customer, material.field)) continue;
    const [section, key] = splitField(material.field);
    body[section] = { ...(body[section] ?? {}), [key]: qtyText(material) };
  }
  return Object.keys(body).length ? body : null;
}

/**
 * The material counted from the drawing, next to what is typed in the customer's record. The job
 * card prints the typed value; a blank one is filled from the drawing. `canFill`: a button puts the
 * drawing's numbers into the customer's blank fields (typed ones are kept).
 */
export function DrawingMaterials({ steps, customer, className, canFill = false }: { steps: IsometricStep[]; customer: Customer; className?: string; canFill?: boolean }) {
  const materials = drawingMaterials(steps);
  const [confirming, setConfirming] = useState(false);
  /** Typed fields the user ticked to replace with the drawing's number. */
  const [replace, setReplace] = useState<Set<string>>(new Set());
  const fill = useFillMaterialFromDrawing(customer.id);
  if (!materials.length) return null;
  const fillable = materials.filter((material) => material.field && material.qty > 0 && !typedValue(customer, material.field));
  // Typed, but not what the drawing counts: replaced only when ticked.
  const differing = materials.filter((material) => {
    const typed = typedValue(customer, material.field);
    return material.field && material.qty > 0 && typed && typed !== qtyText(material);
  });
  const chosen = [...fillable, ...differing.filter((material) => replace.has(material.field ?? ""))];

  const submit = async () => {
    const body: Record<string, Record<string, string>> & { replace?: string[] } = {};
    for (const material of chosen) {
      const [section, key] = splitField(material.field ?? "");
      body[section] = { ...(body[section] ?? {}), [key]: qtyText(material) };
    }
    body.replace = [...replace];
    await fill.mutateAsync(body);
    setReplace(new Set());
    setConfirming(false);
  };
  const toggle = (field: string) =>
    setReplace((current) => {
      const next = new Set(current);
      if (next.has(field)) next.delete(field);
      else next.add(field);
      return next;
    });

  return (
    <div className={className}>
      <p className="mb-1 text-xs font-semibold text-muted-foreground">Material from the drawing</p>
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            <th className="py-1 font-medium">Item</th>
            <th className="py-1 text-right font-medium">Drawing</th>
            <th className="py-1 text-right font-medium">Typed</th>
            <th className="py-1 text-right font-medium">Job card</th>
          </tr>
        </thead>
        <tbody>
          {materials.map((material) => {
            const drawn = material.unit === "MTR" ? `${formatMetres(material.qty)} m` : String(material.qty);
            const typed = typedValue(customer, material.field);
            return (
              <tr key={material.label} className="border-b border-border/60 last:border-0">
                <td className="py-1">{material.label}</td>
                <td className="py-1 text-right tabular-nums">{drawn}</td>
                <td className="py-1 text-right tabular-nums">{typed || "-"}</td>
                <td className="py-1 text-right tabular-nums font-semibold">
                  {!material.field ? <span className="font-normal text-muted-foreground">not on card</span> : typed || drawn}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Typed values win; blank ones print from the drawing. Each meter also counts its adapter set, meter clamp and warning plate.
      </p>
      {canFill ? (
        <Button type="button" size="sm" variant="outline" className="mt-2 w-full" disabled={(!fillable.length && !differing.length) || fill.isPending} onClick={() => setConfirming(true)}>
          <ArrowSquareInIcon />
          {fillable.length || differing.length ? "Put the drawing's material into the customer" : "Customer already matches the drawing"}
        </Button>
      ) : null}

      <Dialog open={confirming} onOpenChange={(open) => !fill.isPending && setConfirming(open)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Fill the customer from the drawing?</DialogTitle>
            <DialogDescription>
              Blank fields of {customer.customerConnection.customerName || "the customer"} get the drawing&apos;s numbers. A typed field changes only if you tick it.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[55vh] space-y-3 overflow-y-auto text-sm">
            {fillable.length ? (
              <div>
                <p className="mb-1 text-xs font-semibold text-muted-foreground">Blank now: will be filled</p>
                <div className="divide-y divide-border rounded-lg border border-border">
                  {fillable.map((material) => (
                    <div key={material.label} className="flex items-center justify-between px-3 py-1.5">
                      <span>{material.label}</span>
                      <span className="font-semibold tabular-nums">
                        {qtyText(material)} {material.unit === "MTR" ? "m" : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            {differing.length ? (
              <div>
                <p className="mb-1 text-xs font-semibold text-muted-foreground">Typed, but the drawing counts something else: tick to replace</p>
                <div className="divide-y divide-border rounded-lg border border-border">
                  {differing.map((material) => (
                    <label key={material.label} className="flex cursor-pointer items-center gap-2 px-3 py-1.5 hover:bg-muted/50">
                      <Checkbox checked={replace.has(material.field ?? "")} onCheckedChange={() => toggle(material.field ?? "")} />
                      <span className="min-w-0 flex-1">{material.label}</span>
                      <span className="tabular-nums text-muted-foreground line-through">{typedValue(customer, material.field)}</span>
                      <span className="font-semibold tabular-nums">→ {qtyText(material)}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={fill.isPending} onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={fill.isPending || !chosen.length} onClick={() => void submit().catch(() => undefined)}>
              {fill.isPending ? "Saving..." : `Save ${chosen.length} field${chosen.length === 1 ? "" : "s"}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import type { Customer } from "../types/customer.types";
import { drawingMaterials, formatMetres, type IsometricStep } from "./isometric";

/** What the customer's record already has for a material field ("section.field"), "" if blank. */
function typedValue(customer: Customer, field: string | undefined) {
  if (!field) return "";
  const [section, key] = field.split(".");
  const data = (customer as unknown as Record<string, Record<string, unknown> | undefined>)[section];
  const values = [data?.[key], ...(key === "elbowHalfInch" ? [data?.mfElbowHalfInch] : [])];
  return values.map((value) => String(value ?? "").trim()).filter(Boolean).join(" + ");
}

/**
 * The material counted from the drawing, next to what is typed in the customer's record. The job
 * card prints the typed value; a blank one is filled from the drawing.
 */
export function DrawingMaterials({ steps, customer, className }: { steps: IsometricStep[]; customer: Customer; className?: string }) {
  const materials = drawingMaterials(steps);
  if (!materials.length) return null;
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
        Typed values win; blank ones print from the drawing. Clamps, nipples, plugs and the regulator are typed in Fittings / Valves.
      </p>
    </div>
  );
}

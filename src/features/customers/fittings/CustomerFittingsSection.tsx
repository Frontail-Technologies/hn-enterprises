"use client";

import type { ReactNode } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { SectionCard } from "@/components/shared/SectionCard";
import { SectionFields } from "../components/shared-fields/SectionFields";
import type { FieldDefinition } from "../config/customer-fields";
import type { CustomerFormValues, FittingsAccessories } from "../types/customer.types";
import { Button } from "@/components/ui/button";
import { drawingMaterials } from "../isometric/isometric";
import { materialQty } from "./fittings";
import { FittingsMaterialsEditor } from "./FittingsMaterialsEditor";

type Extras = Omit<FittingsAccessories, "materials">;

/** Fittings & Accessories in the customer form: the stock-material list, then the section's own fields. */
export function CustomerFittingsSection({ fields }: { fields: FieldDefinition<Extras>[] }) {
  const { control } = useFormContext<CustomerFormValues>();
  // The fittings the customer's isometric drawing counts (by material name); the button adds the
  // ones the list doesn't have yet (what is typed stays).
  const drawing = useWatch({ control, name: "isometricDrawing" });
  const drawingFittings = drawingMaterials(drawing?.steps ?? [])
    .filter((material) => material.field?.startsWith("fittingsAccessories.") && material.qty > 0)
    .map((material) => [material.field!.slice("fittingsAccessories.".length), String(Math.round(material.qty * 100) / 100)] as const);
  const missing = (materials: Record<string, string>) => drawingFittings.filter(([name]) => !materialQty(materials, name));
  return (
    <SectionCard title="Fittings & Accessories">
      <Controller
        control={control}
        name="fittingsAccessories"
        render={({ field }) => (
          <div className="space-y-6">
            <FittingsMaterialsEditor value={field.value.materials ?? {}} onChange={(materials) => field.onChange({ ...field.value, materials })} />
            {drawingFittings.length ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-border p-2 text-xs text-muted-foreground">
                <span className="flex-1">The isometric drawing counts {drawingFittings.length} fitting{drawingFittings.length === 1 ? "" : "s"}{missing(field.value.materials ?? {}).length ? `; ${missing(field.value.materials ?? {}).length} not in this list yet` : ", all in this list"}.</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!missing(field.value.materials ?? {}).length}
                  onClick={() => field.onChange({ ...field.value, materials: { ...(field.value.materials ?? {}), ...Object.fromEntries(missing(field.value.materials ?? {})) } })}
                >
                  Add from the drawing
                </Button>
              </div>
            ) : null}
            <SectionFields fields={fields} values={field.value as unknown as Extras} onChange={(next) => field.onChange({ ...field.value, ...next, materials: field.value.materials })} />
          </div>
        )}
      />
    </SectionCard>
  );
}

/** MDPE Fittings in the customer form: the stock-material list (saddles, tees, couplers... in mm). */
export function CustomerMdpeFittingsSection({ footer }: { footer?: ReactNode }) {
  const { control } = useFormContext<CustomerFormValues>();
  return (
    <SectionCard title="GC Fittings">
      <Controller
        control={control}
        name="mdpeFittings"
        render={({ field }) => <FittingsMaterialsEditor kind="mdpe" value={field.value.materials ?? {}} onChange={(materials) => field.onChange({ ...field.value, materials })} />}
      />
      {footer ? <div className="mt-3 max-w-xl">{footer}</div> : null}
    </SectionCard>
  );
}

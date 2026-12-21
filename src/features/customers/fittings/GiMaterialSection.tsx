"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { SectionFields } from "../components/shared-fields/SectionFields";
import type { FieldDefinition } from "../config/customer-fields";
import { drawingMaterials } from "../isometric/isometric";
import type { CustomerFormValues, FittingsAccessories } from "../types/customer.types";
import { materialKey, materialQty } from "./fittings";
import { FittingsMaterialsEditor } from "./FittingsMaterialsEditor";
import { useGiMaterials } from "./useFittingMaterials";
import { splitValves, valveFieldOf, valvesAsMaterials } from "./valves";

type Extras = Omit<FittingsAccessories, "materials">;

/**
 * GI material in one list: valves, regulators, warning plate and the fittings, picked from the stock
 * master with a qty. Stored as before: a valve's qty in its `valvesRegulators` field (job card, GI
 * summary sheet), the rest in `fittingsAccessories.materials`.
 */
export function GiMaterialSection({ fields }: { fields: FieldDefinition<Extras>[] }) {
  const { control, setValue } = useFormContext<CustomerFormValues>();
  const valves = useWatch({ control, name: "valvesRegulators" });
  const fittings = useWatch({ control, name: "fittingsAccessories" });
  const drawing = useWatch({ control, name: "isometricDrawing" });
  const { data: stock = [] } = useGiMaterials();
  const stockNames = stock.map((item) => item.name);

  const value = { ...(fittings?.materials ?? {}), ...valvesAsMaterials(valves, stockNames) };
  const write = (next: Record<string, string>) => {
    const split = splitValves(next);
    setValue("valvesRegulators", { ...valves, ...split.valves }, { shouldDirty: true });
    setValue("fittingsAccessories", { ...fittings, materials: split.rest }, { shouldDirty: true });
  };

  // What the isometric drawing counts (fittings by name, valves by their field); the button adds what the list doesn't have.
  const fromDrawing = drawingMaterials(drawing?.steps ?? [])
    .filter((material) => material.qty > 0 && (material.field?.startsWith("fittingsAccessories.") || material.field?.startsWith("valvesRegulators.")))
    .map((material) => [material.label, String(Math.round(material.qty * 100) / 100)] as const);
  const has = (name: string) => {
    const field = valveFieldOf(name);
    return field ? Object.keys(value).some((item) => valveFieldOf(item) === field) : Boolean(materialQty(value, name) || Object.keys(value).some((item) => materialKey(item) === materialKey(name)));
  };
  const missing = fromDrawing.filter(([name]) => !has(name));

  return (
    <SectionCard title="GI Material">
      <div className="space-y-6">
        <p className="-mt-1 text-xs text-muted-foreground">Valves, regulators, warning plate and fittings, from the stock list. The job card and GI summary sheet read them from here.</p>
        <FittingsMaterialsEditor kind="gimaterial" value={value} onChange={write} />
        {fromDrawing.length ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-border p-2 text-xs text-muted-foreground">
            <span className="flex-1">
              The isometric drawing counts {fromDrawing.length} material{fromDrawing.length === 1 ? "" : "s"}
              {missing.length ? `; ${missing.length} not in this list yet` : ", all in this list"}.
            </span>
            <Button type="button" size="sm" variant="outline" disabled={!missing.length} onClick={() => write({ ...value, ...Object.fromEntries(missing) })}>
              Add from the drawing
            </Button>
          </div>
        ) : null}
        <SectionFields
          fields={fields}
          values={fittings as unknown as Extras}
          onChange={(next) => setValue("fittingsAccessories", { ...fittings, ...next, materials: fittings.materials }, { shouldDirty: true })}
        />
      </div>
    </SectionCard>
  );
}

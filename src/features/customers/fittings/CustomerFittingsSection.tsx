"use client";

import { Controller, useFormContext } from "react-hook-form";
import { SectionCard } from "@/components/shared/SectionCard";
import { SectionFields } from "../components/shared-fields/SectionFields";
import type { FieldDefinition } from "../config/customer-fields";
import type { CustomerFormValues, FittingsAccessories } from "../types/customer.types";
import { FittingsMaterialsEditor } from "./FittingsMaterialsEditor";

type Extras = Omit<FittingsAccessories, "materials">;

/** Fittings & Accessories in the customer form: the stock-material list, then the section's own fields. */
export function CustomerFittingsSection({ fields }: { fields: FieldDefinition<Extras>[] }) {
  const { control } = useFormContext<CustomerFormValues>();
  return (
    <SectionCard title="Fittings & Accessories">
      <Controller
        control={control}
        name="fittingsAccessories"
        render={({ field }) => (
          <div className="space-y-6">
            <FittingsMaterialsEditor value={field.value.materials ?? {}} onChange={(materials) => field.onChange({ ...field.value, materials })} />
            <SectionFields fields={fields} values={field.value as unknown as Extras} onChange={(next) => field.onChange({ ...field.value, ...next, materials: field.value.materials })} />
          </div>
        )}
      />
    </SectionCard>
  );
}

/** MDPE Fittings in the customer form: the stock-material list (saddles, tees, couplers... in mm). */
export function CustomerMdpeFittingsSection() {
  const { control } = useFormContext<CustomerFormValues>();
  return (
    <SectionCard title="MDPE Fittings">
      <Controller
        control={control}
        name="mdpeFittings"
        render={({ field }) => <FittingsMaterialsEditor kind="mdpe" value={field.value.materials ?? {}} onChange={(materials) => field.onChange({ ...field.value, materials })} />}
      />
    </SectionCard>
  );
}

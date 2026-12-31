"use client";

import type { ReactNode } from "react";
import { Controller, useFormContext, type FieldPath, type FieldPathValue } from "react-hook-form";
import { SectionCard } from "@/components/shared/SectionCard";
import { SectionFields } from "../shared-fields/SectionFields";
import type { FieldDefinition } from "../../config/customer-fields";
import type { CustomerFormValues } from "../../types/customer.types";

/**
 * Generic form-section wrapper (§2 of the Checkpoint B brief). GI
 * Measurements, Isolation & Regulators, Fittings & Accessories, MDPE
 * Fittings, Billing & Remarks, Civil Work, and the dynamic custom-field
 * groups are all the exact same shape - a `SectionCard` around one RHF
 * `Controller` feeding the shared `SectionFields` renderer - so rather than
 * creating six-plus near-identical one-off files, this single reusable
 * component parameterizes the difference (title/name/fields) and reads
 * form state through `useFormContext` instead of prop-drilled `control`.
 *
 * `pick`/`merge` cover the one case (Civil Work) where the section only
 * edits a subset of a larger field (`lmcPipelineWork`).
 */
export function CustomerFieldGroupSection<
  TName extends FieldPath<CustomerFormValues>,
  TValue extends Record<string, string | boolean>,
>({
  title,
  name,
  fields,
  requiredFields,
  pick,
  merge,
  description,
  gridClassName,
  footer,
}: {
  title: string;
  name: TName;
  fields: FieldDefinition<TValue>[];
  requiredFields?: string[];
  pick?: (value: FieldPathValue<CustomerFormValues, TName>) => TValue;
  merge?: (value: FieldPathValue<CustomerFormValues, TName>, next: TValue) => FieldPathValue<CustomerFormValues, TName>;
  /** A line under the title. */
  description?: string;
  /** The fields' grid (default 3 across). */
  gridClassName?: string;
  /** Under the fields, from their values (a check, a warning). */
  footer?: (value: FieldPathValue<CustomerFormValues, TName>, onChange: (next: FieldPathValue<CustomerFormValues, TName>) => void) => ReactNode;
}) {
  const { control } = useFormContext<CustomerFormValues>();

  return (
    <SectionCard title={title}>
      {description ? <p className="-mt-1 mb-3 text-xs text-muted-foreground">{description}</p> : null}
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <>
            <SectionFields
              fields={fields}
              values={pick ? pick(field.value) : (field.value as unknown as TValue)}
              requiredFields={requiredFields}
              {...(gridClassName ? { gridClassName } : {})}
              onChange={(next) => field.onChange(merge ? merge(field.value, next) : next)}
            />
            {footer?.(field.value, field.onChange)}
          </>
        )}
      />
    </SectionCard>
  );
}

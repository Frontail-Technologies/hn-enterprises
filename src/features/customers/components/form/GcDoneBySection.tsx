"use client";

import { useEffect, useRef } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { FormField } from "@/components/shared/FormField";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { SectionCard } from "@/components/shared/SectionCard";
import { useRosterQuery } from "@/features/management/hooks/useAttendance";
import type { CustomerFormValues, LmcPipelineWork } from "../../types/customer.types";

/**
 * GC tab: who did the GC. Several people edit one customer, so it is picked, not taken from who
 * saved. The GC pipe and fittings come from this plumber's stock; left blank, the customer's own.
 */
export function GcDoneBySection({ plumbers, saved }: { plumbers: { id: string; name: string }[]; /** As saved on the customer (the stock dialog can change it too). */ saved?: LmcPipelineWork }) {
  const { control, getValues, setValue } = useFormContext<CustomerFormValues>();
  const own = useWatch({ control, name: "customerConnection.plumberName" });
  // Picked in the stock dialog meanwhile: take it over, so saving the form doesn't undo it.
  const { gcPlumberId = "", gcPlumberName = "", gcSupervisorId = "", gcSupervisorName = "" } = saved ?? {};
  const last = useRef(`${gcPlumberId}|${gcSupervisorId}`);
  useEffect(() => {
    const now = `${gcPlumberId}|${gcSupervisorId}`;
    if (last.current === now) return;
    last.current = now;
    setValue("lmcPipelineWork", { ...getValues("lmcPipelineWork"), gcPlumberId, gcPlumberName, gcSupervisorId, gcSupervisorName });
  }, [gcPlumberId, gcPlumberName, gcSupervisorId, gcSupervisorName, getValues, setValue]);
  const { data: supervisors = [] } = useRosterQuery("supervisor");
  /** The list, with the saved one when they aren't active any more. */
  const withSaved = (list: { id: string; name: string }[], id?: string, name?: string) => (id && !list.some((item) => item.id === id) ? [{ id, name: name || "Saved earlier" }, ...list] : list);

  return (
    <SectionCard title="GC Done By">
      <p className="-mt-1 mb-3 text-xs text-muted-foreground">
        The GC pipe and fittings come from this plumber&apos;s stock. Left blank: the customer&apos;s plumber{own ? ` (${own})` : ""}, as for the GI.
      </p>
      <Controller
        control={control}
        name="lmcPipelineWork"
        render={({ field }) => {
          const gc = field.value;
          return (
            <div className="grid gap-4 md:grid-cols-2">
              <FormField label="GC PLUMBER">
                <SearchableSelect
                  options={[{ value: "", label: own ? `Same as GI (${own})` : "Not said" }, ...withSaved(plumbers, gc.gcPlumberId, gc.gcPlumberName).map((item) => ({ value: item.id, label: item.name }))]}
                  value={gc.gcPlumberId ?? ""}
                  onValueChange={(id) => field.onChange({ ...gc, gcPlumberId: id ?? "", gcPlumberName: id ? (plumbers.find((item) => item.id === id)?.name ?? gc.gcPlumberName ?? "") : "" })}
                  placeholder="Same as GI"
                  searchPlaceholder="Search plumber..."
                  emptyMessage="No plumbers."
                />
              </FormField>
              <FormField label="GC SUPERVISOR">
                <SearchableSelect
                  options={[{ value: "", label: "None" }, ...withSaved(supervisors, gc.gcSupervisorId, gc.gcSupervisorName).map((item) => ({ value: item.id, label: item.name }))]}
                  value={gc.gcSupervisorId ?? ""}
                  onValueChange={(id) => field.onChange({ ...gc, gcSupervisorId: id ?? "", gcSupervisorName: id ? (supervisors.find((item) => item.id === id)?.name ?? gc.gcSupervisorName ?? "") : "" })}
                  placeholder="None"
                  searchPlaceholder="Search supervisor..."
                  emptyMessage="No active supervisors."
                />
              </FormField>
            </div>
          );
        }}
      />
    </SectionCard>
  );
}

import { useState, type ReactNode } from "react";
import { format } from "date-fns";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { PlusIcon } from "@phosphor-icons/react";
import { ActionTooltip } from "@/components/shared/ActionTooltip";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/shared/DatePicker";
import { FormField } from "@/components/shared/FormField";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useCustomerSelectorOptions } from "@/features/customers/hooks/useCustomerSelectorOptions";
import { usePlumbersQuery } from "@/features/plumbers/hooks/usePlumbers";
import { plumberLabel } from "@/features/plumbers/utils/plumber-label";
import { useRosterQuery } from "@/features/management/hooks/useAttendance";
import { useProjectsQuery } from "@/features/projects/hooks/useProjects";
import { useCreateMaterialTransaction, useMaterialsQuery } from "../../hooks/useMaterials";
import { buildMaterialTransactionSchema } from "../../schemas/material-transaction.schema";
import type {
  AdjustmentDirection,
  MaterialSource,
  MaterialTransactionFormValues,
  MaterialTransactionType,
} from "../../types/material.types";
import { ImageProofField } from "../shared/ImageProofField";
import { projectOption } from "@/features/projects/utils/project-option";

const TYPE_LABELS: Record<MaterialTransactionType, string> = {
  purchase: "Add Purchase",
  pbg_issue: "Add PBG Issue",
  pbg_consumption: "Add PBG Consumption",
  issue: "Issue Material",
  return: "Return Material",
  adjustment: "Adjust Balance",
  consumption: "Add Consumption",
};

const TYPE_DESCRIPTIONS: Record<MaterialTransactionType, string> = {
  purchase: "Record vendor invoice, material quantity, rate and bill proof.",
  pbg_issue: "Record free-issue material received from client/vendor.",
  pbg_consumption: "Record PBG material consumption against RA bill/reference.",
  issue: "Issue material to plumber, team or site with handover proof.",
  return: "Record material returned by plumber or site team.",
  adjustment: "Correct plumber balance after physical verification.",
  consumption: "Record customer/site material consumption for reconciliation.",
};

function emptyValues(defaultMaterialId = "", defaultProjectId = ""): MaterialTransactionFormValues {
  return {
    materialId: defaultMaterialId,
    quantity: "",
    transactionDate: format(new Date(), "yyyy-MM-dd"),
    source: "",
    direction: "",
    projectId: defaultProjectId,
    referenceNo: "",
    vendorName: "",
    rate: "",
    billAmount: "",
    plumberId: "",
    supervisorId: "",
    paymentId: "",
    siteId: "",
    address: "",
    storeLabel: "",
    customerId: "",
    reportNo: "",
    condition: "Reusable",
    adjustmentType: "Correction",
    vehicleNo: "",
    vehicleQty: "",
    evidence: [],
    remarks: "",
  };
}

export function MaterialDrawer({
  type,
  triggerLabel,
  icon,
  iconOnly = false,
  variant = "default",
  hideTrigger = false,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  defaultMaterialId = "",
  defaultProjectId = "",
}: {
  /** Opened from a project: that project is picked already. */
  defaultProjectId?: string;
  /** Opened from a material's own page: that material is picked already. */
  defaultMaterialId?: string;
  type: MaterialTransactionType;
  triggerLabel?: string;
  icon?: ReactNode;
  iconOnly?: boolean;
  variant?: "default" | "outline";
  hideTrigger?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const [submitError, setSubmitError] = useState("");
  // Set when the server says stock (or the plumber's balance) is short: the
  // admin can still save it with a reason (e.g. the purchase isn't entered yet).
  const [shortage, setShortage] = useState<{ message: string; confirmed: boolean; reason: string } | null>(null);
  const { data: materials = [] } = useMaterialsQuery();
  const { data: plumbers = [] } = usePlumbersQuery();
  const { data: supervisors = [] } = useRosterQuery("supervisor");
  const { options: customerOptions, isLoading: customersLoading, onSearchChange: onCustomerSearchChange } =
    useCustomerSelectorOptions();
  const { data: projects = [] } = useProjectsQuery();
  const createTransaction = useCreateMaterialTransaction(type);
  const label = triggerLabel ?? TYPE_LABELS[type];

  const form = useForm<MaterialTransactionFormValues>({
    resolver: zodResolver(buildMaterialTransactionSchema(type)),
    defaultValues: emptyValues(defaultMaterialId, defaultProjectId),
  });
  const { control, register, handleSubmit, reset, formState } = form;
  const validationMessage = Object.values(formState.errors)[0]?.message as string | undefined;

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      reset(emptyValues(defaultMaterialId, defaultProjectId));
      setSubmitError("");
      setShortage(null);
    }
    if (controlledOnOpenChange) controlledOnOpenChange(nextOpen);
    else setUncontrolledOpen(nextOpen);
  }

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError("");
    const override = shortage?.confirmed && shortage.reason.trim() ? { reason: shortage.reason.trim() } : undefined;
    try {
      await createTransaction.mutateAsync({ values, shortage: override });
      handleOpenChange(false);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to save transaction";
      if (/^Not enough stock/i.test(message)) {
        setShortage((current) => ({ message, confirmed: current?.confirmed ?? false, reason: current?.reason ?? "" }));
      } else {
        setSubmitError(message);
      }
    }
  });

  const materialField = (
    <FormField label="Material" required className="sm:col-span-2">
      <Controller
        control={control}
        name="materialId"
        render={({ field }) => (
          <SearchableSelect
            value={field.value || undefined}
            onValueChange={(materialId) => field.onChange(materialId ?? "")}
            placeholder="Select material"
            options={materials.map((material) => ({ value: material.id, label: material.name }))}
            className="w-full"
          />
        )}
      />
    </FormField>
  );

  const plumberField = (
    <FormField label="Plumber / Team">
      <Controller
        control={control}
        name="plumberId"
        render={({ field }) => (
          <SearchableSelect
            value={field.value || undefined}
            onValueChange={(plumberId) => field.onChange(plumberId ?? "")}
            placeholder="Select plumber / team"
            options={plumbers.map((plumber) => ({ value: plumber.id, label: plumberLabel(plumber) }))}
            className="w-full"
          />
        )}
      />
    </FormField>
  );

  const supervisorField = (
    <FormField label="Supervisor">
      <Controller
        control={control}
        name="supervisorId"
        render={({ field }) => (
          <SearchableSelect
            value={field.value || undefined}
            onValueChange={(supervisorId) => field.onChange(supervisorId ?? "")}
            placeholder="Select supervisor"
            options={supervisors.map((supervisor) => ({ value: supervisor.id, label: supervisor.name }))}
            className="w-full"
          />
        )}
      />
    </FormField>
  );

  const addressField = (
    <FormField label="Address">
      <Input {...register("address")} placeholder="Delivery address" />
    </FormField>
  );

  const customerField = (
    <FormField label="Customer / BP No.">
      <Controller
        control={control}
        name="customerId"
        render={({ field }) => (
          <SearchableSelect
            value={field.value || undefined}
            onValueChange={(customerId) => field.onChange(customerId ?? "")}
            placeholder="Select customer"
            searchPlaceholder="Search by name, BR/TR or mobile..."
            options={customerOptions}
            isLoading={customersLoading}
            onSearchChange={onCustomerSearchChange}
            className="w-full"
          />
        )}
      />
    </FormField>
  );

  const sourceField = (
    <FormField label="Material Source" required>
      <Controller
        control={control}
        name="source"
        render={({ field }) => (
          <Select value={field.value || undefined} onValueChange={(source) => field.onChange((source as MaterialSource) ?? "")}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select source" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="purchase">Purchase</SelectItem>
              <SelectItem value="pbg">PBG</SelectItem>
            </SelectContent>
          </Select>
        )}
      />
    </FormField>
  );

  /** Optional for consumption: left on automatic, the server takes the source the plumber holds most of. */
  const usedSourceField = (
    <FormField label="Material Source">
      <Controller
        control={control}
        name="source"
        render={({ field }) => (
          <Select value={field.value || "auto"} onValueChange={(source) => field.onChange(source === "auto" ? "" : ((source as MaterialSource) ?? ""))}>
            <SelectTrigger className="w-full">
              <SelectValue>{(value: string) => (value === "purchase" ? "Purchase" : value === "pbg" ? "PBG" : "What the plumber holds")}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">What the plumber holds</SelectItem>
              <SelectItem value="purchase">Purchase</SelectItem>
              <SelectItem value="pbg">PBG</SelectItem>
            </SelectContent>
          </Select>
        )}
      />
    </FormField>
  );

  const directionField = (
    <FormField label="Direction" required>
      <Controller
        control={control}
        name="direction"
        render={({ field }) => (
          <Select value={field.value || undefined} onValueChange={(direction) => field.onChange((direction as AdjustmentDirection) ?? "")}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select direction" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="in">In (adds to balance)</SelectItem>
              <SelectItem value="out">Out (reduces balance)</SelectItem>
            </SelectContent>
          </Select>
        )}
      />
    </FormField>
  );

  const projectField = (
    <FormField
      label="Project (optional)"
      helper={type === "pbg_issue" ? "Pick the project: this SIV then shows by itself in its Client Billing (SIV sheet and FIM)." : undefined}
    >
      <Controller
        control={control}
        name="projectId"
        render={({ field }) => (
          <SearchableSelect
            value={field.value || undefined}
            onValueChange={(projectId) => field.onChange(projectId ?? "")}
            placeholder="Select project"
            options={projects.map(projectOption)}
            className="w-full"
          />
        )}
      />
    </FormField>
  );

  // Return / adjustment: blank = the project the plumber got this material for
  // (filled in by the server), so the balance nets off on the same line.
  const plumberProjectField = (
    <FormField label="Project" helper="Leave empty to use the project this plumber got the material for.">
      <Controller
        control={control}
        name="projectId"
        render={({ field }) => (
          <SearchableSelect
            value={field.value || undefined}
            onValueChange={(projectId) => field.onChange(projectId ?? "")}
            placeholder="Automatic"
            options={projects.map(projectOption)}
            className="w-full"
          />
        )}
      />
    </FormField>
  );

  const quantityField = (labelText: string) => (
    <FormField label={labelText} required>
      <Input type="number" {...register("quantity")} />
    </FormField>
  );

  const dateField = (labelText: string) => (
    <FormField label={labelText} required>
      <Controller
        control={control}
        name="transactionDate"
        render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} />}
      />
    </FormField>
  );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {hideTrigger ? null : iconOnly ? (
        <ActionTooltip label={label}>
          <DialogTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={label}
              />
            }
          >
            {icon ?? <PlusIcon size={15} />}
          </DialogTrigger>
        </ActionTooltip>
      ) : (
        <DialogTrigger render={<Button type="button" variant={variant} size="compact" />}>
          {icon ?? <PlusIcon size={13} />}
          {label}
        </DialogTrigger>
      )}
      <DialogContent className="flex max-h-[88vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="shrink-0 px-6 pt-6 pb-3">
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>{TYPE_DESCRIPTIONS[type]}</DialogDescription>
        </DialogHeader>

        <div className="grid flex-1 content-start gap-4 overflow-y-auto px-6 py-4 sm:grid-cols-2">
          {materialField}

          {type === "purchase" ? (
            <>
              <FormField label="Invoice / Reference No.">
                <Input {...register("referenceNo")} />
              </FormField>
              <FormField label="Vendor Name">
                <Input {...register("vendorName")} />
              </FormField>
              {projectField}
              {dateField("Purchase Date")}
              {quantityField("Quantity")}
                <FormField label="Rate">
                  <Input type="number" {...register("rate")} />
                </FormField>
                <FormField label="Bill Amount">
                  <Input type="number" {...register("billAmount")} />
                </FormField>
            </>
          ) : null}

          {type === "pbg_issue" ? (
            <>
              <FormField label="SIV No.">
                <Input {...register("referenceNo")} />
              </FormField>
              {supervisorField}
              {projectField}
              {dateField("Issue Date")}
              {quantityField("Quantity")}
              <FormField label="Vendor Name">
                <Input {...register("vendorName")} />
              </FormField>
                <FormField label="Vehicle No.">
                  <Input {...register("vehicleNo")} />
                </FormField>
                <FormField label="Vehicle Quantity">
                  <Input type="number" {...register("vehicleQty")} />
                </FormField>
            </>
          ) : null}

          {type === "pbg_consumption" ? (
            <>
              <FormField label="RA Bill No.">
                <Input {...register("referenceNo")} />
              </FormField>
              {customerField}
              {plumberField}
              {dateField("Consumption Date")}
              {quantityField("Total Consumption")}
              <FormField label="Vendor Name">
                <Input {...register("vendorName")} />
              </FormField>
            </>
          ) : null}

          {type === "issue" ? (
            <>
              <FormField label="Slip No.">
                <Input {...register("referenceNo")} />
              </FormField>
              {sourceField}
              {dateField("Issue Date")}
              {plumberField}
              {supervisorField}
              {projectField}
              {addressField}
              {quantityField("Issued Quantity")}
            </>
          ) : null}

          {type === "return" ? (
            <>
              <FormField label="Return No.">
                <Input {...register("referenceNo")} />
              </FormField>
              {sourceField}
              {dateField("Return Date")}
              {plumberField}
              {plumberProjectField}
              {addressField}
              {quantityField("Return Quantity")}
              <FormField label="Condition">
                <Controller
                  control={control}
                  name="condition"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={(condition) => field.onChange(condition ?? "Reusable")}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {["Reusable", "Damaged", "Scrap", "Review"].map((option) => (
                          <SelectItem key={option} value={option}>
                            {option}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
            </>
          ) : null}

          {type === "adjustment" ? (
            <>
              {plumberField}
              {plumberProjectField}
              {sourceField}
              {directionField}
              {quantityField("Adjustment Quantity")}
              <FormField label="Adjustment Type">
                <Controller
                  control={control}
                  name="adjustmentType"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={(adjustmentType) => field.onChange(adjustmentType ?? "Correction")}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {["Correction", "Damaged", "Lost", "Found", "Manual Adjustment"].map((option) => (
                          <SelectItem key={option} value={option}>
                            {option}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
            </>
          ) : null}

          {type === "consumption" ? (
            <>
              {customerField}
              {addressField}
              {plumberField}
              {supervisorField}
              {usedSourceField}
              <FormField label="Report No.">
                <Input {...register("reportNo")} />
              </FormField>
              {dateField("Consumption Date")}
              {quantityField("Used Quantity")}
            </>
          ) : null}

          <Controller
            control={control}
            name="evidence"
            render={({ field }) => (
              <ImageProofField
                label="Proof / Receipt Photo"
                description="Upload bill, slip, handover proof or site photo."
                images={field.value}
                onChange={field.onChange}
                module="inventory"
                className="sm:col-span-2"
              />
            )}
          />

          <FormField label="Remarks" className="sm:col-span-2">
            <Textarea {...register("remarks")} className="min-h-20" />
          </FormField>

          {shortage ? (
            <div className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning-soft px-3 py-2.5 sm:col-span-2">
              <p className="text-sm font-medium text-warning-foreground">{shortage.message}</p>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={shortage.confirmed}
                  onCheckedChange={(checked) => setShortage((current) => (current ? { ...current, confirmed: Boolean(checked) } : current))}
                />
                Save anyway
              </label>
              {shortage.confirmed ? (
                <FormField label="Reason">
                  <Input
                    value={shortage.reason}
                    onChange={(event) => setShortage((current) => (current ? { ...current, reason: event.target.value } : current))}
                    placeholder="Why? e.g. purchase not entered yet"
                    autoFocus
                  />
                </FormField>
              ) : null}
            </div>
          ) : null}

          {validationMessage || submitError ? (
            <p className="text-xs text-destructive sm:col-span-2">{validationMessage || submitError}</p>
          ) : null}
        </div>

        <DialogFooter className="shrink-0 border-t border-border px-6 py-4">
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="button" onClick={() => void onSubmit()} disabled={createTransaction.isPending}>
            {createTransaction.isPending ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

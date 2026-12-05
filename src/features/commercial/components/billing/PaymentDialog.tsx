import { useState, type ReactNode } from "react";
import { format } from "date-fns";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { PencilSimpleIcon, ReceiptIcon } from "@phosphor-icons/react";
import { ActionTooltip } from "@/components/shared/ActionTooltip";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/shared/DatePicker";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FormField } from "@/components/shared/FormField";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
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
import { useCreateBillPayment, useUpdateBillPayment } from "../../hooks/useBills";
import { billPaymentFormSchema } from "../../schemas/bill-payment.schema";
import type { BillPayment, BillPaymentFormValues, BillPaymentStatus, PaymentMode } from "../../types/bill.types";
import { useActiveMasterValuesQuery } from "@/features/management/hooks/useMasters";

const paymentStatuses: BillPaymentStatus[] = ["Cleared", "Pending", "Bounced"];

function emptyValues(payment?: BillPayment): BillPaymentFormValues {
  if (payment) {
    return {
      amount: String(payment.amount),
      paymentDate: payment.paymentDate.slice(0, 10),
      mode: payment.mode,
      referenceNumber: payment.referenceNumber ?? "",
      status: payment.status,
      remarks: payment.remarks ?? "",
    };
  }
  return {
    amount: "",
    paymentDate: format(new Date(), "yyyy-MM-dd"),
    mode: "Cash",
    referenceNumber: "",
    status: "Cleared",
    remarks: "",
  };
}

/** Record a payment against the bill, or (with `payment`) change one. */
export function PaymentDialog({
  billId,
  payment,
  triggerLabel = payment ? "Edit payment" : "Record Payment",
  icon,
  iconOnly = Boolean(payment),
}: {
  billId: string;
  payment?: BillPayment;
  triggerLabel?: string;
  icon?: ReactNode;
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const createPayment = useCreateBillPayment(billId);
  const updatePayment = useUpdateBillPayment(billId);
  const isSaving = createPayment.isPending || updatePayment.isPending;
  const { data: paymentModes = [] } = useActiveMasterValuesQuery("Payment Types");

  const form = useForm<BillPaymentFormValues>({
    resolver: zodResolver(billPaymentFormSchema),
    defaultValues: emptyValues(),
  });
  const { control, register, handleSubmit, reset, formState } = form;
  const validationMessage = Object.values(formState.errors)[0]?.message as string | undefined;

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      reset(emptyValues(payment));
      setSubmitError("");
    }
    setOpen(nextOpen);
  }

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError("");
    try {
      if (payment) await updatePayment.mutateAsync({ paymentId: payment.id, values });
      else await createPayment.mutateAsync(values);
      setOpen(false);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Unable to record payment");
    }
  });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {iconOnly ? (
        <ActionTooltip label={triggerLabel}>
          <DialogTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={triggerLabel}
              />
            }
          >
            {icon ?? (payment ? <PencilSimpleIcon size={15} /> : <ReceiptIcon size={15} />)}
          </DialogTrigger>
        </ActionTooltip>
      ) : (
        <DialogTrigger render={<Button type="button" variant="outline" size="sm" />}>
          {icon ?? <ReceiptIcon size={15} />}
          {triggerLabel}
        </DialogTrigger>
      )}
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="shrink-0 px-6 pt-6 pb-3">
          <DialogTitle>{payment ? "Edit Payment" : "Record Payment"}</DialogTitle>
          <DialogDescription>
            {payment ? "Change this payment. Received and pending on the bill follow it." : "Log a payment received against this bill."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          <FormField label="Amount">
            <Input type="number" step="0.01" min="0.01" inputMode="decimal" {...register("amount")} />
          </FormField>

          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Payment Date">
              <Controller
                control={control}
                name="paymentDate"
                render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} />}
              />
            </FormField>
            <FormField label="Payment Method" className="min-w-0">
              <Controller
                control={control}
                name="mode"
                render={({ field }) => (
                  <SearchableSelect
                    value={field.value}
                    onValueChange={(mode) => field.onChange(mode as PaymentMode)}
                    options={paymentModes.map((mode) => ({ value: mode.value, label: mode.value }))}
                    placeholder="Select payment method"
                  />
                )}
              />
            </FormField>
          </div>

          <FormField label="Payment Reference / UTR / Cheque No.">
            <Input
              {...register("referenceNumber")}
              placeholder="Optional reference provided by the client"
              maxLength={200}
            />
          </FormField>

          <FormField label="Status">
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(status) => {
                    if (status) field.onChange(status as BillPaymentStatus);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {paymentStatuses.map((status) => (
                      <SelectItem key={status} value={status}>
                        {status}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <FormField label="Remarks">
            <Textarea {...register("remarks")} className="min-h-20" />
          </FormField>

          {validationMessage || submitError ? (
            <p className="text-xs text-destructive">{validationMessage || submitError}</p>
          ) : null}
        </div>

        <DialogFooter className="shrink-0 border-t border-border px-6 py-4">
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="button" onClick={() => void onSubmit()} disabled={isSaving}>
            {isSaving ? "Saving..." : payment ? "Save Changes" : "Record Payment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

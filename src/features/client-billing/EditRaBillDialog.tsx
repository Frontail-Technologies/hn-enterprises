"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { DatePicker } from "@/components/shared/DatePicker";
import { FormField } from "@/components/shared/FormField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { clientBillingApi } from "./client-billing.api";
import type { RaBill } from "./types";

/**
 * Edit an RA bill's details: its no., measurement period and invoice no. / date. On a submitted bill
 * the figures stay as they are (reopen it to change those); its Payments row and sheets take the new details.
 */
export function EditRaBillDialog({ bill, onClose }: { bill: Pick<RaBill, "id" | "raNo" | "periodFrom" | "periodTo" | "invoiceNo" | "invoiceDate" | "status">; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [raNo, setRaNo] = useState(bill.raNo);
  const [periodFrom, setFrom] = useState(bill.periodFrom.slice(0, 10));
  const [periodTo, setTo] = useState(bill.periodTo.slice(0, 10));
  const [invoiceNo, setInvoiceNo] = useState(bill.invoiceNo ?? "");
  const [invoiceDate, setInvoiceDate] = useState(bill.invoiceDate?.slice(0, 10) ?? "");
  const save = useMutation({
    mutationFn: () => clientBillingApi.updateBill(bill.id, { raNo: raNo.trim(), periodFrom, periodTo, invoiceNo: invoiceNo.trim(), invoiceDate }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["client-billing"] });
      void queryClient.invalidateQueries({ queryKey: ["bills"] });
      toast.success(`${raNo.trim()} saved`);
      onClose();
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't save the RA bill"),
  });
  const ready = raNo.trim() && periodFrom && periodTo && periodTo >= periodFrom;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit {bill.raNo}</DialogTitle>
          <DialogDescription>
            {bill.status === "draft" ? "The bill's details; its quantities are changed on the bill itself." : "Correct the bill's details. Its figures stay as submitted (reopen it to change those)."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="RA bill no." required className="sm:col-span-2">
            <Input className="h-9" value={raNo} onChange={(event) => setRaNo(event.target.value)} />
          </FormField>
          <FormField label="Period from" required>
            <DatePicker value={periodFrom} onChange={setFrom} />
          </FormField>
          <FormField label="Period to" required>
            <DatePicker value={periodTo} onChange={setTo} />
          </FormField>
          <FormField label="Invoice no.">
            <Input className="h-9" value={invoiceNo} onChange={(event) => setInvoiceNo(event.target.value)} />
          </FormField>
          <FormField label="Invoice date">
            <DatePicker value={invoiceDate} onChange={setInvoiceDate} />
          </FormField>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" disabled={!ready || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { round2 } from "@/lib/format";
import { FormField } from "@/components/shared/FormField";
import { useState } from "react";
import { EyeIcon, TrashIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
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
import { KeyValueGrid } from "@/components/shared/KeyValueGrid";
import { Textarea } from "@/components/ui/textarea";
import { useReverseMaterialTransaction } from "../../hooks/useMaterials";
import { sourceLabel, formatDate } from "../../utils/format";
import type { MaterialTransaction } from "../../types/material.types";
import { CorrectTransactionDialog } from "./CorrectTransactionDialog";

type Lookups = {
  materialName: string;
  plumberName?: string;
  supervisorName?: string;
  customerName?: string;
  projectName?: string;
};

export function TransactionRowActions({ transaction, lookups }: { transaction: MaterialTransaction; lookups: Lookups }) {
  // A reversal row only undoes another row; a correction row is the live record
  // and can itself be corrected or reversed.
  const isLinkRow = transaction.linkType === "reversal";
  const isSuperseded = transaction.isReversed || transaction.isCorrected;

  return (
    <div className="flex items-center justify-end gap-1">
      {/* Registers show live rows only; these badges matter in Transaction History. */}
      {isSuperseded ? (
        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          {transaction.isCorrected ? "Old values (edited)" : "Deleted"}
        </span>
      ) : transaction.linkType ? (
        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          {transaction.linkType === "correction" ? "Edited" : "Undo entry"}
        </span>
      ) : null}
      <ViewTransactionDialog transaction={transaction} lookups={lookups} />
      {!isSuperseded && !isLinkRow ? (
        <>
          <CorrectTransactionDialog transaction={transaction} materialName={lookups.materialName} />
          <ReverseTransactionDialog transaction={transaction} materialName={lookups.materialName} />
        </>
      ) : null}
    </div>
  );
}

function ViewTransactionDialog({ transaction, lookups }: { transaction: MaterialTransaction; lookups: Lookups }) {
  const items = [
    { label: "Material", value: lookups.materialName },
    { label: "Type", value: transaction.type },
    { label: "Quantity", value: round2(transaction.quantity) },
    { label: "Source", value: sourceLabel(transaction.source) },
    { label: "Project", value: lookups.projectName || "Central / Unassigned" },
    { label: "Date", value: formatDate(transaction.transactionDate) },
    { label: "Reference No.", value: transaction.referenceNo },
    { label: "Vendor", value: transaction.vendorName },
    { label: "Rate", value: transaction.rate ?? "-" },
    { label: "Bill Amount", value: transaction.billAmount ?? "-" },
    { label: "Plumber / Team", value: lookups.plumberName },
    { label: "Supervisor", value: lookups.supervisorName || transaction.supervisorName },
    { label: "Customer", value: lookups.customerName },
    { label: "Address", value: transaction.address },
    { label: "Report No.", value: transaction.reportNo },
    { label: "Condition", value: transaction.condition },
    { label: "Adjustment Type", value: transaction.adjustmentType },
    { label: "Vehicle No.", value: transaction.vehicleNo },
    { label: "Vehicle Qty", value: transaction.vehicleQty ?? "-" },
    { label: "Remarks", value: transaction.remarks },
    ...(transaction.linkType
      ? [
          { label: "Change", value: transaction.linkType === "correction" ? "Edited entry" : "Undo of a deleted / edited entry" },
          { label: "Reason", value: transaction.correctionReason },
        ]
      : []),
  ];

  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" variant="ghost" size="icon-xs" aria-label="View transaction" />}>
        <EyeIcon size={14} />
      </DialogTrigger>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="shrink-0 px-6 pt-6 pb-3">
          <DialogTitle>Transaction Details</DialogTitle>
          <DialogDescription>Use Edit or Delete in the row to change it.</DialogDescription>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto px-6 py-4">
          <KeyValueGrid columns={2} items={items} />
        </div>
        <DialogFooter className="shrink-0 border-t border-border px-6 py-4">
          <DialogClose render={<Button type="button" variant="outline" />}>Close</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReverseTransactionDialog({ transaction, materialName }: { transaction: MaterialTransaction; materialName: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const reverseTransaction = useReverseMaterialTransaction();

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setReason("");
      setError("");
    }
    setOpen(nextOpen);
  }

  async function handleConfirm() {
    setError("");
    try {
      // The reason is optional for the user; the record still needs one.
      await reverseTransaction.mutateAsync({ id: transaction.id, reason: reason.trim() || "Deleted" });
      setOpen(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to delete the entry");
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger render={<Button type="button" variant="ghost" size="icon-xs" aria-label="Delete entry" />}>
        <TrashIcon size={14} />
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Delete this entry?</DialogTitle>
          <DialogDescription>
            {materialName} - {round2(transaction.quantity)} on {formatDate(transaction.transactionDate)}. It goes off the registers and the
            stock goes back as before. A copy stays in Transaction History.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <FormField label="Reason (optional)">
            <Textarea value={reason} onChange={(event) => setReason(event.target.value)} className="min-h-16" placeholder="Why is this being deleted?" />
          </FormField>
          {error ? <p className="text-xs text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="button" variant="destructive" onClick={handleConfirm} disabled={reverseTransaction.isPending}>
            {reverseTransaction.isPending ? "Deleting..." : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

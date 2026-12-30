import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { customersBulkApi } from "../services/customers-bulk.service";
import type { CustomerBulkChanges, DrawingAction, DrawingKind } from "../types/customer-bulk.types";
import { showUndoToast, undoDelete } from "@/lib/undo-toast";

const customersKey = ["customers"] as const;

export function useBulkUpdateCustomers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, changes }: { ids: string[]; changes: CustomerBulkChanges; successMessage?: string }) =>
      customersBulkApi.update(ids, changes),
    onSuccess: (result, variables) => {
      queryClient.invalidateQueries({ queryKey: customersKey });
      toast.success(variables.successMessage ?? `${result.count} customer record${result.count === 1 ? "" : "s"} updated.`);
    },
    onError: (error: Error) => toast.error(error?.message || "Failed to update customers"),
  });
}

export function useBulkRemarkCustomers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, note }: { ids: string[]; note: string }) => customersBulkApi.remark(ids, note),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: customersKey });
      toast.success(`Remark added to ${result.count} customer${result.count === 1 ? "" : "s"}`);
    },
    onError: (error: Error) => toast.error(error?.message || "Failed to add remark"),
  });
}

export function useBulkDrawing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, ids, action }: { kind: DrawingKind; ids: string[]; action: DrawingAction }) => customersBulkApi.drawing(kind, ids, action),
    onSuccess: ({ count }, { kind, action }) => {
      // GI drawings are kept on the customer, GC drawings with the project's reports.
      queryClient.invalidateQueries({ queryKey: kind === "gi" ? customersKey : ["report-batches"] });
      const drawings = `${count} ${kind.toUpperCase()} drawing${count === 1 ? "" : "s"}`;
      if (!count) toast.info("Nothing to change on the selected customers");
      else toast.success(action === "remove" ? `${drawings} removed` : action === "restore" ? `${drawings} brought back` : `${drawings} back to automatic`);
    },
    onError: (error: Error) => toast.error(error?.message || "Couldn't change the drawings"),
  });
}

export function useBulkDeleteCustomers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, choices }: { ids: string[]; choices?: { deletePayments?: boolean; deleteMaterial?: boolean } }) =>
      customersBulkApi.remove(ids, choices),
    onSuccess: (result, { ids }) => {
      queryClient.invalidateQueries({ queryKey: customersKey });
      showUndoToast({
        message: `${result.count} customer${result.count === 1 ? "" : "s"} deleted`,
        undo: () => undoDelete(ids),
        onUndone: () => queryClient.invalidateQueries({ queryKey: customersKey }),
      });
    },
    onError: (error: Error) => toast.error(error?.message || "Failed to delete customers"),
  });
}

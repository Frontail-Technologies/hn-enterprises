import { REVIEW_SECTIONS, type ReviewSectionKey } from "../review/section-review";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { customersApi } from "../api/customers.api";
import type { IsometricDrawing } from "../isometric/isometric";
import { showStockEntry } from "../fittings/stock-entry";
import { customerKey, customersKey } from "./customer.query-keys";
import type { CompletionSectionKey, Customer, CustomerFormValues, LmcPipeSizeRecord } from "../types/customer.types";
import { showUndoToast, undoDelete } from "@/lib/undo-toast";

export function useCreateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: CustomerFormValues) => customersApi.create(values),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: customersKey });
      queryClient.invalidateQueries({ queryKey: ["activity"] });
      toast.success("Customer created successfully");
      showStockEntry(created.stockEntry, queryClient);
    },
    onError: (error: Error) => toast.error(error.message || "Failed to create customer"),
  });
}

export function useUpdateCustomer(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: CustomerFormValues) => customersApi.update(id, values),
    onSuccess: (updated: Customer) => {
      queryClient.invalidateQueries({ queryKey: customersKey });
      queryClient.invalidateQueries({ queryKey: ["activity"] });
      queryClient.setQueryData(customerKey(id), updated);
      toast.success("Customer updated successfully");
      showStockEntry(updated.stockEntry, queryClient);
    },
    onError: (error: Error) => toast.error(error.message || "Failed to update customer"),
  });
}

/**
 * Atomic customer + LMC pipe-records save (see `customersApi.saveWithPipeRecords`).
 * Replaces the old create/update-then-loop-upsert sequence in `CustomerForm`'s
 * save handler with a single mutation call.
 */
export function useSaveCustomerWithPipeRecords(mode: "create" | "edit", id: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ values, pipeRecords }: { values: CustomerFormValues; pipeRecords: LmcPipeSizeRecord[] }) =>
      customersApi.saveWithPipeRecords(mode, id, values, pipeRecords),
    onSuccess: (saved: Customer) => {
      queryClient.invalidateQueries({ queryKey: customersKey });
      queryClient.invalidateQueries({ queryKey: ["activity"] });
      queryClient.setQueryData(customerKey(saved.id), saved);
      toast.success(mode === "edit" ? "Customer updated successfully" : "Customer created successfully");
      showStockEntry(saved.stockEntry, queryClient);
    },
    onError: (error: Error) => toast.error(error.message || "Unable to save customer"),
  });
}

export function useSaveIsometricDrawing(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ drawing, stock }: { drawing: IsometricDrawing; stock?: boolean }) => customersApi.saveIsometricDrawing(id, drawing, { stock }),
    onSuccess: ({ stockEntry, ...saved }) => {
      queryClient.setQueryData<Customer>(customerKey(id), (current) => (current ? { ...current, isometricDrawing: saved } : current));
      queryClient.invalidateQueries({ queryKey: ["activity"] });
      toast.success("Isometric drawing saved");
      showStockEntry(stockEntry, queryClient);
    },
    onError: (error: Error) => toast.error(error.message || "Unable to save the drawing"),
  });
}

export function useFillMaterialFromDrawing(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Parameters<typeof customersApi.fillMaterialFromDrawing>[1]) => customersApi.fillMaterialFromDrawing(id, body),
    onSuccess: ({ filled, stockEntry }) => {
      queryClient.invalidateQueries({ queryKey: customerKey(id) });
      queryClient.invalidateQueries({ queryKey: customersKey });
      queryClient.invalidateQueries({ queryKey: ["activity"] });
      toast.success(filled.length ? `Put ${filled.length} field${filled.length === 1 ? "" : "s"} from the drawing into the customer` : "Nothing changed: those fields already match");
      // Straight after a drawing's save this is the same material: its message was shown then.
      if (stockEntry?.state !== "unchanged") showStockEntry(stockEntry, queryClient);
    },
    onError: (error: Error) => toast.error(error.message || "Unable to fill the material"),
  });
}

export function useReviewSection(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ sectionKey, decision, comment }: { sectionKey: ReviewSectionKey; decision: "approve" | "send_back"; comment?: string }) =>
      customersApi.reviewSection(id, sectionKey, decision, comment),
    onSuccess: (updated: Customer, { sectionKey, decision }) => {
      queryClient.setQueryData(customerKey(id), updated);
      queryClient.invalidateQueries({ queryKey: customersKey });
      queryClient.invalidateQueries({ queryKey: ["activity"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard", "overview"] });
      toast.success(`${REVIEW_SECTIONS[sectionKey]} ${decision === "approve" ? "approved" : "sent back"}`);
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't update the approval"),
  });
}

export function useSetSectionCompletion(id: string, sectionLabel: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ sectionKey, completed }: { sectionKey: CompletionSectionKey; completed: boolean }) =>
      customersApi.setSectionCompletion(id, sectionKey, completed),
    onSuccess: (updated: Customer, { completed }) => {
      queryClient.setQueryData(customerKey(id), updated);
      queryClient.invalidateQueries({ queryKey: customersKey });
      queryClient.invalidateQueries({ queryKey: ["activity"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
      // Admin dashboard "workflow metric" cards (e.g. GC Done) are computed
      // from the same progressMilestones/billing state via
      // dashboardStatsService.getAdminCounts - a separate cache namespace
      // from ["dashboard-stats"] above, so it needs its own invalidation.
      queryClient.invalidateQueries({ queryKey: ["dashboard", "overview"] });
      toast.success(completed ? `${sectionLabel} marked complete.` : `${sectionLabel} reopened.`);
    },
    onError: (error: Error) => toast.error(error.message || "Failed to update section completion"),
  });
}

export function useDeleteCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, choices }: { id: string; choices?: { deletePayments?: boolean; deleteMaterial?: boolean } }) =>
      customersApi.delete(id, choices),
    onSuccess: (_result, { id }) => {
      queryClient.invalidateQueries({ queryKey: customersKey });
      queryClient.invalidateQueries({ queryKey: ["activity"] });
      showUndoToast({ message: "Customer deleted", undo: () => undoDelete([id]), onUndone: () => queryClient.invalidateQueries({ queryKey: customersKey }) });
    },
    onError: (error: Error) => toast.error(error.message || "Failed to delete customer"),
  });
}

export function useUpsertLmcPipeRecord(customerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (record: LmcPipeSizeRecord) => customersApi.upsertLmcPipeRecord(customerId, record),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: customerKey(customerId) });
      toast.success("LMC record saved");
    },
    onError: (error: Error) => toast.error(error.message || "Failed to save LMC record"),
  });
}

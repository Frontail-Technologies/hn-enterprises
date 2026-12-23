import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { billsApi, type BillListParams } from "../services/bills.service";
import type { BillFormValues, BillPaymentFormValues, BillPaymentStatus, BillType } from "../types/bill.types";
import { showUndoToast, undoDelete } from "@/lib/undo-toast";

const billsKey = ["bills"] as const;
const billKey = (id: string, billingType: BillType = "standard") => ["bills", billingType, id] as const;
const paymentsKey = (billId: string) => ["bills", billId, "payments"] as const;

export function useBillsQuery(params: BillListParams = {}) {
  return useQuery({
    queryKey: [...billsKey, params],
    queryFn: () => billsApi.list(params),
  });
}

/** Paginated main Billing list - keeps the previous page while the next loads. */
export function useBillsPageQuery(params: BillListParams & { page?: number; limit?: number }) {
  return useQuery({
    queryKey: [...billsKey, "list", params],
    queryFn: () => billsApi.listPage(params),
    placeholderData: keepPreviousData,
  });
}

/** Dataset-wide billing totals for the stat cards. */
export function useBillsSummaryQuery(params: BillListParams = {}) {
  return useQuery({
    queryKey: [...billsKey, "summary", params],
    queryFn: () => billsApi.summary(params),
  });
}

export function useBillQuery(id: string, billingType: BillType = "standard") {
  return useQuery({
    queryKey: billKey(id, billingType),
    queryFn: () => billsApi.get(id, billingType),
    enabled: Boolean(id),
  });
}

export function useCreateBill(billingType: BillType = "standard") {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: BillFormValues) => billsApi.create(values, billingType),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: billsKey });
      queryClient.invalidateQueries({ queryKey: ["client-billing", "bills"] });
      toast.success("Bill created successfully");
    },
    onError: (error: Error) => toast.error(error?.message || "Failed to create bill"),
  });
}

export function useUpdateBill(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: Partial<BillFormValues>) => billsApi.update(id, values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: billsKey });
      queryClient.invalidateQueries({ queryKey: ["client-billing", "bills"] });
      queryClient.invalidateQueries({ queryKey: ["bills", "standard", id] });
      queryClient.invalidateQueries({ queryKey: ["bills", "hn", id] });
      toast.success("Bill updated successfully");
    },
    onError: (error: Error) => toast.error(error?.message || "Failed to update bill"),
  });
}

export function useDeleteBill() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => billsApi.delete(id),
    onSuccess: (_result, id) => {
      queryClient.invalidateQueries({ queryKey: billsKey });
      queryClient.invalidateQueries({ queryKey: ["client-billing", "bills"] });
      showUndoToast({ message: "Bill deleted", undo: () => undoDelete([id]), onUndone: () => queryClient.invalidateQueries({ queryKey: billsKey }) });
    },
    onError: (error: Error) => toast.error(error.message || "Failed to delete bill"),
  });
}

export function useBillPaymentsQuery(billId: string) {
  return useQuery({
    queryKey: paymentsKey(billId),
    queryFn: () => billsApi.listPayments(billId),
    enabled: Boolean(billId),
  });
}

export function useCreateBillPayment(billId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: BillPaymentFormValues) => billsApi.createPayment(billId, values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: paymentsKey(billId) });
      queryClient.invalidateQueries({ queryKey: ["bills", "standard", billId] });
      queryClient.invalidateQueries({ queryKey: ["bills", "hn", billId] });
      queryClient.invalidateQueries({ queryKey: billsKey });
      queryClient.invalidateQueries({ queryKey: ["client-billing", "bills"] });
      toast.success("Payment recorded successfully");
    },
    onError: (error: Error) => toast.error(error?.message || "Failed to record payment"),
  });
}

/** A changed or removed payment moves received / pending and the bill's status. */
function useBillPaymentChange<T>(mutationFn: (input: T) => Promise<unknown>, done: string, failed: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: billsKey });
      queryClient.invalidateQueries({ queryKey: ["client-billing", "bills"] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success(done);
    },
    onError: (error: Error) => toast.error(error.message || failed),
  });
}

export function useUpdateBillPayment(billId: string) {
  return useBillPaymentChange(
    ({ paymentId, values }: { paymentId: string; values: BillPaymentFormValues }) => billsApi.updatePayment(billId, paymentId, values),
    "Payment updated",
    "Failed to update the payment",
  );
}

export function useDeleteBillPayment(billId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (paymentId: string) => billsApi.deletePayment(billId, paymentId),
    onSuccess: (_result, paymentId) => {
      const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: billsKey });
      queryClient.invalidateQueries({ queryKey: ["client-billing", "bills"] });
        void queryClient.invalidateQueries({ queryKey: ["projects"] });
      };
      refresh();
      showUndoToast({ message: "Payment deleted", undo: () => undoDelete([paymentId]), onUndone: refresh });
    },
    onError: (error: Error) => toast.error(error.message || "Failed to delete the payment"),
  });
}

export function useUpdateBillPaymentStatus(billId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ paymentId, status }: { paymentId: string; status: BillPaymentStatus }) =>
      billsApi.updatePaymentStatus(billId, paymentId, status),
    onSuccess: () => {
      // Received, pending and the status follow the payment's status.
      queryClient.invalidateQueries({ queryKey: billsKey });
      queryClient.invalidateQueries({ queryKey: ["client-billing", "bills"] });
      toast.success("Payment status updated");
    },
    onError: (error: Error) => toast.error(error.message || "Failed to update payment status"),
  });
}

export function useReleaseBillAmount(billId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { kind: "bg" | "hold"; amount: number; paymentDate: string; mode: string; remarks?: string }) =>
      billsApi.releaseAmount(billId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["bills"] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success("Released amount recorded");
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't record the release"),
  });
}

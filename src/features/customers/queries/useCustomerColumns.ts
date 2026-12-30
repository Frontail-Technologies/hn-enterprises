import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { customersApi } from "../api/customers.api";
import { customerColumnsKey } from "./customer.query-keys";
import type { ColumnPreferenceEntry } from "../config/customer-columns";

const HIDDEN_COLUMNS = new Set(["jmrDone", "giBillDone", "gcBillDone", "conversionBillDone"]);

export function useCustomerColumnsQuery() {
  return useQuery({
    queryKey: customerColumnsKey,
    queryFn: () => customersApi.getColumns(),
    // JMR / bill-done columns are hidden for now (the customer page no longer has Billing & Remarks).
    select: (columns) => columns.filter((column) => !HIDDEN_COLUMNS.has(column.key)),
    staleTime: 0,
  });
}

export function useSaveCustomerColumns() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (columns: ColumnPreferenceEntry[]) => customersApi.saveColumns(columns),
    onSuccess: (resolved) => {
      queryClient.setQueryData(customerColumnsKey, resolved);
      toast.success("Column preferences saved");
    },
    onError: (error: Error) => toast.error(error.message || "Failed to save column preferences"),
  });
}

export function useResetCustomerColumns() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => customersApi.resetColumns(),
    onSuccess: (resolved) => {
      queryClient.setQueryData(customerColumnsKey, resolved);
      toast.success("Columns are in the client's sheet order");
    },
    onError: (error: Error) => toast.error(error.message || "Failed to reset columns"),
  });
}

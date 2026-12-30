import { apiRequest } from "@/lib/api-client";
import type { CustomerBulkChanges, CustomerBulkResult, DrawingAction, DrawingKind } from "../types/customer-bulk.types";

export const customersBulkApi = {
  async update(ids: string[], changes: CustomerBulkChanges): Promise<CustomerBulkResult> {
    return apiRequest<CustomerBulkResult>("/customers/bulk/update", {
      method: "POST",
      body: JSON.stringify({ selection: { mode: "ids", ids }, changes }),
    });
  },

  async remark(ids: string[], note: string): Promise<CustomerBulkResult> {
    return apiRequest<CustomerBulkResult>("/customers/bulk/remark", {
      method: "POST",
      body: JSON.stringify({ selection: { mode: "ids", ids }, note }),
    });
  },

  async drawing(kind: DrawingKind, ids: string[], action: DrawingAction): Promise<CustomerBulkResult> {
    return apiRequest<CustomerBulkResult>(`/customers/bulk/${kind}-drawing`, {
      method: "POST",
      body: JSON.stringify({ selection: { mode: "ids", ids }, action }),
    });
  },

  async remove(ids: string[], choices: { deletePayments?: boolean; deleteMaterial?: boolean } = {}): Promise<CustomerBulkResult> {
    return apiRequest<CustomerBulkResult>("/customers/bulk/delete", {
      method: "POST",
      body: JSON.stringify({ selection: { mode: "ids", ids }, ...choices }),
    });
  },
};

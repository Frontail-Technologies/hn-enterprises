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

  /** Approves every section of these customers that waits for approval, 50 customers a request. */
  async approve(ids: string[]) {
    const total = { customers: 0, sections: 0, locked: 0 };
    for (let start = 0; start < ids.length; start += 50) {
      const done = await apiRequest<typeof total>("/customers/bulk/approve", { method: "POST", body: JSON.stringify({ ids: ids.slice(start, start + 50) }) });
      total.customers += done.customers;
      total.sections += done.sections;
      total.locked += done.locked;
    }
    return total;
  },

  async remove(ids: string[], choices: { deletePayments?: boolean; deleteMaterial?: boolean } = {}): Promise<CustomerBulkResult> {
    return apiRequest<CustomerBulkResult>("/customers/bulk/delete", {
      method: "POST",
      body: JSON.stringify({ selection: { mode: "ids", ids }, ...choices }),
    });
  },
};

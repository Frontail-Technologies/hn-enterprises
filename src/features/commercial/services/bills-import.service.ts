import { apiRequest } from "@/lib/api-client";

export type BillImportType = "standard" | "hn";

export type BillImportRowData = {
  billNumber: string;
  project: string;
  billDate: string;
  dueDate: string;
  amount: string;
  tax: string;
  tdsIncome: string;
  tdsGst: string;
  prs: string;
  bankGuarantee: string;
  holdAmount: string;
  status: string;
  remarks: string;
  received: string;
  receivedDate: string;
  mode: string;
};

export type BillImportRow = BillImportRowData & { rowNumber: number; error?: string };

/** Billing → Import: preview the sheet, check one row, then import (into the Bill or HN Billing list). */
export const billsImportApi = {
  preview(file: File, billType: BillImportType) {
    const formData = new FormData();
    formData.append("file", file);
    return apiRequest<{ fileName: string; validRows: BillImportRow[]; invalidRows: BillImportRow[] }>(`/bills/import/preview?billingType=${billType}`, { method: "POST", body: formData });
  },
  validateRow(data: BillImportRowData, billType: BillImportType) {
    return apiRequest<{ error?: string }>(`/bills/import/validate-row?billingType=${billType}`, {
      method: "POST",
      body: JSON.stringify({ data }),
      headers: { "Content-Type": "application/json" },
    });
  },
  confirm(validRows: (BillImportRowData & { rowNumber: number })[], billType: BillImportType) {
    return apiRequest<{ imported: number; failed: { tempId: string; message: string }[] }>(`/bills/import/confirm?billingType=${billType}`, {
      method: "POST",
      body: JSON.stringify({ validRows }),
      headers: { "Content-Type": "application/json" },
    });
  },
};

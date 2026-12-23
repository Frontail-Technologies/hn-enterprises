import { apiRequest } from "@/lib/api-client";
import type { BillData, BillSnapshot, CompanyDetails, MarkerInput, ProjectContract, ProjectMarker, ProjectSiv, RaBill, RaBillOverrides, SivInput, SorItem } from "./types";

const base = "/client-billing";
const json = (method: string, body: unknown) => ({ method, body: JSON.stringify(body) });

export type RaBillInput = { sequence?: number; raNo: string; periodFrom: string; periodTo: string; invoiceNo?: string; invoiceDate?: string; overrides?: RaBillOverrides };
/** A bill's totals; the deductions (this bill's TDS, GST TDS, retention less release) go to its Payments row. */
export type BillTotals = { totalExclGst: number; gst: number; totalInclGst: number; netPayable: number; incomeTaxTds?: number; gstTds?: number; retention?: number };

export const clientBillingApi = {
  company: () => apiRequest<CompanyDetails>(`${base}/company`),
  saveCompany: (body: CompanyDetails) => apiRequest<CompanyDetails>(`${base}/company`, json("PUT", body)),
  saveContract: (projectId: string, contract: ProjectContract) => apiRequest<unknown>(`/projects/${projectId}`, json("PATCH", { contract })),

  markers: (projectId: string) => apiRequest<ProjectMarker[]>(`${base}/projects/${projectId}/markers`),
  createMarker: (projectId: string, body: MarkerInput) => apiRequest<ProjectMarker>(`${base}/projects/${projectId}/markers`, json("POST", body)),
  updateMarker: (id: string, body: Partial<MarkerInput>) => apiRequest<ProjectMarker>(`${base}/markers/${id}`, json("PATCH", body)),
  removeMarker: (id: string) => apiRequest<{ id: string }>(`${base}/markers/${id}`, { method: "DELETE" }),

  sivs: (projectId: string) => apiRequest<ProjectSiv[]>(`${base}/projects/${projectId}/sivs`),
  createSiv: (projectId: string, body: SivInput) => apiRequest<ProjectSiv>(`${base}/projects/${projectId}/sivs`, json("POST", body)),
  updateSiv: (id: string, body: Partial<SivInput>) => apiRequest<ProjectSiv>(`${base}/sivs/${id}`, json("PATCH", body)),
  removeSiv: (id: string) => apiRequest<{ id: string }>(`${base}/sivs/${id}`, { method: "DELETE" }),

  sor: (projectId: string) => apiRequest<(SorItem & { id: string })[]>(`${base}/projects/${projectId}/sor`),
  saveSor: (projectId: string, items: SorItem[]) => apiRequest<(SorItem & { id: string })[]>(`${base}/projects/${projectId}/sor`, json("PUT", { items })),

  bills: (projectId: string) => apiRequest<RaBill[]>(`${base}/projects/${projectId}/bills`),
  createBill: (projectId: string, body: RaBillInput) => apiRequest<RaBill>(`${base}/projects/${projectId}/bills`, json("POST", body)),
  saveOpening: (projectId: string, body: RaBillInput & { sequence: number; snapshot: BillSnapshot; totals: BillTotals }) =>
    apiRequest<RaBill>(`${base}/projects/${projectId}/bills/opening`, json("POST", body)),
  /** The schedule of rates and the opening bill together (one transaction). */
  importBill: (projectId: string, body: { items: SorItem[]; sivs?: SivInput[]; opening: RaBillInput & { sequence: number; snapshot: BillSnapshot; totals: BillTotals } }) =>
    apiRequest<RaBill>(`${base}/projects/${projectId}/bills/import`, json("POST", body)),
  billData: (id: string) => apiRequest<BillData>(`${base}/bills/${id}/data`),
  updateBill: (id: string, body: Partial<RaBillInput>) => apiRequest<RaBill>(`${base}/bills/${id}`, json("PATCH", body)),
  removeBill: (id: string) => apiRequest<{ id: string }>(`${base}/bills/${id}`, { method: "DELETE" }),
  submitBill: (id: string, body: { snapshot: BillSnapshot; totals: BillTotals }) => apiRequest<RaBill>(`${base}/bills/${id}/submit`, json("POST", body)),
  reopenBill: (id: string) => apiRequest<RaBill>(`${base}/bills/${id}/reopen`, { method: "POST" }),
};

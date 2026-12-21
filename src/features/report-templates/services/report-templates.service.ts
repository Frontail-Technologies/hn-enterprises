import { customersApi } from "@/features/customers/api/customers.api";
import type { Customer } from "@/features/customers/types/customer.types";
import { projectsApi } from "@/features/projects/services/projects.service";
import type { Project } from "@/features/projects/types/project.types";
import { apiRequest } from "@/lib/api-client";
import { BUILTIN_REPORT_TEMPLATES } from "../layout/builtin";
import { blankReportData, resolveBatchReportData, resolveCustomerReportData, type ReportBatchRecord } from "../layout/resolve";
import type { ReportKind } from "../layout/types";
import type { LaneSketch } from "../lane-sketch/lane-sketch";
import type { ReportTemplateData, ReportTemplateDefinition, ReportTemplateId } from "../types/report-template.types";

/** All templates (today: the built-in set laid out like the client's paper forms). */
export const reportTemplates = BUILTIN_REPORT_TEMPLATES as ReportTemplateDefinition[];
export const customerReportTemplates = reportTemplates.filter((template) => template.level === "customer");
export const batchReportTemplates = reportTemplates.filter((template) => template.level === "batch");

export function getReportTemplateById(id: string) {
  return reportTemplates.find((template) => template.id === id);
}

/** The template a project uses for a kind of report (Project → Reports), else the built-in one. */
export function templateForProject(kind: ReportKind, project?: Project) {
  const chosen = project?.reportSettings?.templates?.[kind];
  return (chosen && reportTemplates.find((template) => template.id === chosen && template.kind === kind)) || reportTemplates.find((template) => template.kind === kind)!;
}

export async function resolveReportTemplateData(_templateId: ReportTemplateId, customerId: string): Promise<ReportTemplateData> {
  const customer = await customersApi.get(customerId);
  // Client / consultant / contractor, logos and standard values come from the customer's project.
  const project = customer.projectId ? await projectsApi.get(customer.projectId).catch(() => undefined) : undefined;
  return resolveCustomerReportData(customer, project);
}

export function resolveReportTemplateDataFromCustomer(_templateId: ReportTemplateId, customer: Customer, project?: Project, extras?: { gcDrawing?: LaneSketch }): ReportTemplateData {
  return resolveCustomerReportData(customer, project, extras);
}

/** Blank paper form (no customer): same layout, values left empty. */
export function blankReportTemplateData(_templateId: ReportTemplateId, project?: Project): ReportTemplateData {
  return blankReportData(project);
}

// ---------------------------------------------------------------- batch reports (lane / section / area)

export const reportBatchesApi = {
  list: (projectId: string) => apiRequest<ReportBatchRecord[]>(`/reports/batches?projectId=${encodeURIComponent(projectId)}`),
  get: (id: string) => apiRequest<ReportBatchRecord>(`/reports/batches/${id}`),
  create: (body: { projectId: string; templateId: string; kind: string; name: string; customerIds: string[]; inputs: Record<string, unknown> }) =>
    apiRequest<ReportBatchRecord>("/reports/batches", { method: "POST", body: JSON.stringify(body) }),
  update: (id: string, body: Partial<{ templateId: string; name: string; customerIds: string[]; inputs: Record<string, unknown> }>) =>
    apiRequest<ReportBatchRecord>(`/reports/batches/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  remove: (id: string) => apiRequest<{ id: string }>(`/reports/batches/${id}`, { method: "DELETE" }),
};

const FETCH_CHUNK = 200;

/** A batch report's customers, fetched in chunks. */
export async function fetchBatchCustomers(ids: string[]) {
  const customers: Customer[] = [];
  for (let index = 0; index < ids.length; index += FETCH_CHUNK) {
    customers.push(...(await customersApi.getByIds(ids.slice(index, index + FETCH_CHUNK))));
  }
  return customers;
}

/** A customer's GC drawing is kept as a hidden one-customer "batch" of this kind (inputs.laneSketch). */
export const GC_DRAWING_KIND = "gc_drawing";
export const gcDrawingOf = (batches: ReportBatchRecord[] | undefined, customerId: string) =>
  batches?.find((batch) => batch.kind === GC_DRAWING_KIND && batch.customerIds[0] === customerId);

/** A saved batch report's data: its customers and project fetched, totals worked out. */
export async function resolveBatchData(batch: ReportBatchRecord): Promise<ReportTemplateData> {
  const customers = await fetchBatchCustomers(batch.customerIds);
  const project = await projectsApi.get(batch.projectId).catch(() => undefined);
  return resolveBatchReportData(batch, customers, project);
}

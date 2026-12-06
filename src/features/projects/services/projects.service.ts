import { apiRequest } from "@/lib/api-client";
import type {
  Project,
  ProjectReportSettings,
  ProjectDocument,
  ProjectFormValues,
  ProjectSummary,
  ProjectTeam,
} from "../types/project.types";
import type { DeleteImpactResult } from "@/components/shared/delete-impact.types";

export const projectStatusOptions = [
  "Draft",
  "Active",
  "In Progress",
  "On Hold",
  "Completed",
  "Archived",
] as const;

type BackendProjectStatus = "draft" | "active" | "in_progress" | "on_hold" | "completed" | "archived";

const STATUS_TO_FRONTEND: Record<BackendProjectStatus, Project["status"]> = {
  draft: "Draft",
  active: "Active",
  in_progress: "In Progress",
  on_hold: "On Hold",
  completed: "Completed",
  archived: "Archived",
};

const STATUS_TO_BACKEND: Record<Project["status"], BackendProjectStatus> = {
  Draft: "draft",
  Active: "active",
  "In Progress": "in_progress",
  "On Hold": "on_hold",
  Completed: "completed",
  Archived: "archived",
};


function toDateOnly(value: string | null | undefined) {
  return value ? value.slice(0, 10) : "";
}

function formatCurrency(value: string | number | null | undefined) {
  if (value == null || value === "") return "";
  const amount = Number(value);
  if (Number.isNaN(amount)) return String(value);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function parseCurrency(value: string) {
  const digits = value.replace(/[^0-9.]/g, "");
  return digits ? Number(digits) : undefined;
}

type BackendProject = {
  id: string;
  name: string;
  code: string | null;
  city: string | null;
  client: string | null;
  consultant: string | null;
  contractor: string | null;
  projectType: string | null;
  areaLocation: string | null;
  description: string | null;
  startDate: string | null;
  plannedEndDate: string | null;
  status: BackendProjectStatus;
  contractValue: string | null;
  projectManager: string | null;
  lockedAt?: string | null;
  lockedByName?: string | null;
  reportSettings?: ProjectReportSettings | null;
};


type BackendProjectDocument = {
  id: string;
  siteId: string | null;
  documentType: string;
  referenceNumber: string | null;
  documentDate: string | null;
  expiryDate: string | null;
  amount: string | null;
  fileUrl: string;
  fileName: string;
  status: string;
  remarks: string | null;
  uploadedAt: string;
};

function mapProject(raw: BackendProject): Project {
  return {
    id: raw.id,
    name: raw.name,
    code: raw.code ?? "",
    client: raw.client ?? "",
    consultant: raw.consultant ?? "",
    contractor: raw.contractor ?? "",
    projectType: raw.projectType ?? "",
    city: raw.city ?? "",
    area: raw.areaLocation ?? "",
    description: raw.description ?? "",
    startDate: toDateOnly(raw.startDate),
    plannedEndDate: toDateOnly(raw.plannedEndDate),
    status: STATUS_TO_FRONTEND[raw.status] ?? "Draft",
    contractValue: formatCurrency(raw.contractValue),
    assignedManager: raw.projectManager ?? "",
    isLocked: Boolean(raw.lockedAt),
    lockedByName: raw.lockedByName ?? "",
    reportSettings: raw.reportSettings ?? {},
  };
}

function mapProjectFormToBody(values: ProjectFormValues) {
  return {
    name: values.name,
    code: values.code || undefined,
    city: values.city || undefined,
    client: values.client || undefined,
    consultant: values.consultant || undefined,
    contractor: values.contractor || undefined,
    projectType: values.projectType || undefined,
    areaLocation: values.area || undefined,
    description: values.description || undefined,
    startDate: values.startDate || undefined,
    plannedEndDate: values.plannedEndDate || undefined,
    status: STATUS_TO_BACKEND[values.status],
    contractValue: parseCurrency(values.contractValue),
    projectManager: values.assignedManager || undefined,
  };
}

function mapProjectDocument(raw: BackendProjectDocument): ProjectDocument {
  return {
    id: raw.id,
    type: raw.documentType,
    number: raw.referenceNumber ?? "",
    documentName: raw.documentType,
    documentDate: toDateOnly(raw.documentDate),
    contractDate: toDateOnly(raw.documentDate),
    issueDate: toDateOnly(raw.documentDate),
    expiryDate: toDateOnly(raw.expiryDate),
    amount: formatCurrency(raw.amount),
    category: raw.documentType,
    fileName: raw.fileName,
    fileUrl: raw.fileUrl,
    remarks: raw.remarks ?? "",
    uploadedOn: toDateOnly(raw.uploadedAt),
    uploadedBy: "",
  };
}

function mapProjectDocumentToBody(doc: ProjectDocument) {
  return {
    documentType: doc.type || doc.category,
    referenceNumber: doc.number || undefined,
    documentDate: doc.documentDate || undefined,
    expiryDate: doc.expiryDate || undefined,
    amount: parseCurrency(doc.amount),
    fileUrl: doc.fileUrl || (doc.fileName ? `uploads/${doc.fileName}` : "uploads/document.pdf"),
    fileName: doc.fileName || "document.pdf",
    remarks: doc.remarks || undefined,
  };
}

export const projectsApi = {
  async list(search?: string): Promise<Project[]> {
    const query = new URLSearchParams({ limit: "200" });
    if (search) query.set("search", search);
    const rows = await apiRequest<BackendProject[]>(`/projects?${query.toString()}`);
    return rows.map(mapProject);
  },

  async get(id: string): Promise<Project> {
    const raw = await apiRequest<BackendProject>(`/projects/${id}`);
    return mapProject(raw);
  },

  async create(values: ProjectFormValues): Promise<Project> {
    const raw = await apiRequest<BackendProject>("/projects", {
      method: "POST",
      body: JSON.stringify(mapProjectFormToBody(values)),
    });
    return mapProject(raw);
  },

  async update(id: string, values: ProjectFormValues): Promise<Project> {
    const raw = await apiRequest<BackendProject>(`/projects/${id}`, {
      method: "PATCH",
      body: JSON.stringify(mapProjectFormToBody(values)),
    });
    return mapProject(raw);
  },

  async delete(id: string): Promise<void> {
    await apiRequest(`/projects/${id}`, { method: "DELETE" });
  },

  async getDeleteImpact(id: string): Promise<DeleteImpactResult> {
    return apiRequest<DeleteImpactResult>(`/projects/${id}/delete-impact`);
  },

  async bulkDelete(ids: string[]): Promise<{ count: number }> {
    return apiRequest<{ count: number }>("/projects/bulk/delete", {
      method: "POST",
      body: JSON.stringify({ ids }),
    });
  },

  async listDocuments(projectId: string): Promise<ProjectDocument[]> {
    const rows = await apiRequest<BackendProjectDocument[]>(`/projects/${projectId}/documents`);
    return rows.map(mapProjectDocument);
  },

  async createDocument(projectId: string, doc: ProjectDocument): Promise<ProjectDocument> {
    const raw = await apiRequest<BackendProjectDocument>(`/projects/${projectId}/documents`, {
      method: "POST",
      body: JSON.stringify(mapProjectDocumentToBody(doc)),
    });
    return mapProjectDocument(raw);
  },

  async deleteDocument(projectId: string, documentId: string): Promise<void> {
    await apiRequest<null>(`/projects/${projectId}/documents/${documentId}`, {
      method: "DELETE",
    });
  },

  async getSummary(projectId: string): Promise<ProjectSummary> {
    return apiRequest<ProjectSummary>(`/projects/${projectId}/summary`);
  },

  async getTeam(projectId: string): Promise<ProjectTeam> {
    return apiRequest<ProjectTeam>(`/projects/${projectId}/team`);
  },
};

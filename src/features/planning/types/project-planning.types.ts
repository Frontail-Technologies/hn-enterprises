/** Project-wise planning: one plan and one DPR per supervisor, project and day. */
export type ProjectPlanStatus = "submitted" | "approved" | "sent_back";

/** Plumber / labour on a task (same shape as DPR manpower). */
export type ProjectTaskWorker = { plumberId?: string; name: string; category?: "plumber" | "labour" };
export type ProjectPlanTask = { id: string; qty?: string; workers?: ProjectTaskWorker[] };

export type ProjectPlan = {
  id: string;
  projectId: string;
  projectName: string | null;
  supervisorId: string | null;
  supervisorName: string | null;
  date: string;
  tasks: ProjectPlanTask[];
  remarks: string | null;
  status: ProjectPlanStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
  updatedAt: string;
};

export type ProjectDprTask = { id: string; plannedQty?: string; doneQty?: string; delayReason?: string; workers?: ProjectTaskWorker[] };
export type ProjectDprManpower = { plumberId?: string; name: string; category?: "plumber" | "labour" };
export type ProjectEvidenceFile = { id: string; fileName: string; fileUrl: string; mimeType?: string; capturedAt?: string };

export type ProjectDpr = {
  id: string;
  projectId: string;
  projectName: string | null;
  supervisorId: string | null;
  supervisorName: string | null;
  date: string;
  tasks: ProjectDprTask[];
  manpower: ProjectDprManpower[];
  remarks: string | null;
  evidence: ProjectEvidenceFile[];
  status: "draft" | "submitted" | "approved";
  submittedAt: string | null;
  updatedAt: string;
};

export type ProjectPlanningFilters = {
  projectId?: string;
  supervisorId?: string;
  date?: string;
  from?: string;
  to?: string;
  status?: ProjectPlanStatus;
};

/** Same project, supervisor and day: links a plan and its DPR. */
export const planningKey = (row: { projectId: string; supervisorId: string | null; date: string }) =>
  `${row.projectId}|${row.supervisorId ?? ""}|${row.date.slice(0, 10)}`;

/** Detail-page address for a plan or DPR (same project / supervisor / day opens its pair). */
export const planningHref = (kind: "plan" | "dpr", row: { projectId: string; supervisorId: string | null; date: string }) =>
  `/planning/${kind}?projectId=${encodeURIComponent(row.projectId)}&supervisorId=${encodeURIComponent(row.supervisorId ?? "")}&date=${row.date.slice(0, 10)}`;

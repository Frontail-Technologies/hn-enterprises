export type PlanningTaskId =
  | "survey"
  | "gi"
  | "gc"
  | "laying"
  | "valve"
  | "pre"
  | "conversion"
  | "jmr"
  | "testing"
  | "route"
  | "commissioning";

export type PlanningTaskTemplate = {
  id: PlanningTaskId;
  label: string;
};

export type EvidenceFile = {
  id: string;
  fileName: string;
  fileUrl: string;
  mimeType?: string;
  capturedAt?: string;
};

export type DprTask = {
  id: PlanningTaskId;
  label: string;
  plannedQty: string;
  completedQty: string;
  worker: string;
  plumberId?: string;
  delayReason: string;
};

export type DprRecord = {
  id: string;
  date: string;
  customerId: string;
  customerName: string;
  customerTrBpNo: string;
  projectId: string;
  /** Server-joined from projects - no need to load the full projects list to resolve this. */
  projectName: string;
  siteId: string;
  siteLabel: string;
  supervisorId: string;
  supervisorName: string;
  status: "Draft" | "Submitted" | "Approved";
  evidence: EvidenceFile[];
  remarks: string;
  tasks: DprTask[];
};

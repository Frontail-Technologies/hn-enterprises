import type { StatusValue } from "@/components/shared/StatusBadge";

export type ProjectStatus =
  | "Draft"
  | "Active"
  | "In Progress"
  | "On Hold"
  | "Completed"
  | "Archived";

export type Project = {
  id: string;
  name: string;
  code: string;
  client: string;
  consultant: string;
  contractor: string;
  projectType: string;
  city: string;
  area: string;
  description: string;
  startDate: string;
  plannedEndDate: string;
  status: ProjectStatus;
  contractValue: string;
  assignedManager: string;
  /** Admin lock (with a PIN for the mobile app): nobody edits it until unlocked. */
  isLocked?: boolean;
  lockedByName?: string;
  /** Report paperwork: logos, RO, standard values, chosen templates (Project → Reports). */
  reportSettings?: ProjectReportSettings;
};

export type ProjectDocument = {
  id: string;
  type: string;
  number: string;
  documentName: string;
  documentDate: string;
  contractDate: string;
  issueDate: string;
  expiryDate: string;
  amount: string;
  category: string;
  fileName: string;
  fileUrl?: string;
  file?: File;
  remarks: string;
  uploadedOn: string;
  uploadedBy: string;
};

export type AssignedUser = {
  id: string;
  name: string;
  role: string;
  siteArea: string;
  assignmentDate: string;
  status: StatusValue;
};

export type ActivityItem = {
  id: string;
  title: string;
  description: string;
  actor: string;
  dateTime: string;
  relatedRecord: string;
};

export type ProjectFormValues = Omit<Project, "id">;

export type ProjectSummary = {
  customers: {
    total: number;
    surveyDone: number;
    giDone: number;
    gcDone: number;
    conversionDone: number;
    jmrDone: number;
    jmrSubmittedInPbg: number;
    giBillDone: number;
    gcBillDone: number;
    conversionBillDone: number;
    connectionRemark: number;
    /** Every field stage count by dashboard stat key (newer backends). */
    stages?: Record<string, number>;
  };
  sites: {
    total: number;
    active: number;
    list: {
      id: string;
      name: string;
      status: string;
      supervisorName: string | null;
      plannedConnections: number | null;
      customerCount: number;
    }[];
  };
  dpr: {
    pending: number;
    submittedThisMonth: number;
    /** Newer servers: submitted and waiting for an admin, approved, not yet submitted, sent back. */
    awaitingApproval?: number;
    approved?: number;
    drafts?: number;
    sentBack?: number;
    /** Plan review counts (newer servers). */
    plans?: { awaitingApproval: number; approved: number; sentBack: number };
  };
  expenses: { total: number };
  materials: { lowStockAlerts: number };
  team: { supervisors: number; plumbers: number; staff: number };
  /** Work done and billed (missing from older backends). */
  work?: {
    lmc: { bySize: { pipeSize: string; metres: number; customers: number }[]; totalMetres: number };
    gi: {
      halfInch: number;
      threeQuarterInch: number;
      oneInch: number;
      oneAndHalfInch: number;
      twoInch: number;
      totalMetres: number;
    };
    billing: { bills: number; billed: number; paid: number; outstanding: number; tds?: number; bgHeld?: number; holdHeld?: number };
    bySite?: {
      id: string;
      name: string;
      customers: number;
      surveyDone: number;
      giDone: number;
      gcDone: number;
      conversionDone: number;
      lmcMetres: number;
      giMetres: number;
    }[];
  };
};

export type ProjectTeamSiteRef = { id: string; name: string };

export type ProjectTeamSupervisor = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  role: "Supervisor";
  /** false: only a name typed in an imported sheet, not a saved user. */
  linked?: boolean;
  sites: ProjectTeamSiteRef[];
  customerCount: number;
  lastActivityAt: string | null;
};

export type ProjectTeamPlumber = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  role: "Plumber";
  /** false: only a name typed in an imported sheet, not a saved plumber. */
  linked?: boolean;
  sites: ProjectTeamSiteRef[];
  customerCount: number;
  lastActivityAt: string | null;
};

export type ProjectTeamStaffMember = {
  id: string;
  name: string;
  designation: string;
  status: string;
};

export type ProjectTeam = {
  supervisors: ProjectTeamSupervisor[];
  plumbers: ProjectTeamPlumber[];
  staff: ProjectTeamStaffMember[];
};

export type ProjectReportSettings = {
  values?: Record<string, string>;
  logos?: { consultant?: string; client?: string; contractor?: string };
  templates?: Record<string, string>;
};

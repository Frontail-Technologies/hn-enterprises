export type CustomerBulkChanges = {
  plumberId?: string | null;
  projectId?: string;
  siteId?: string | null;
  scheme?: string;
  connectionType?: string;
  houseType?: string;
  status?: string;
  paymentStatus?: string;
  paymentMode?: string;
  initialAmount?: string;
  jmrDone?: boolean;
  jmrSubmittedInPbg?: boolean;
  giBillDone?: boolean;
  gcBillDone?: boolean;
  conversionBillDone?: boolean;
};

export type CustomerBulkResult = { count: number };

export type CustomerBulkFieldKey =
  | "plumberId"
  | "projectId"
  | "scheme"
  | "connectionType"
  | "houseType"
  | "status"
  | "paymentStatus"
  | "paymentMode"
  | "initialAmount"
  | "jmrDone"
  | "jmrSubmittedInPbg"
  | "giBillDone"
  | "gcBillDone"
  | "conversionBillDone";

export type CustomerBulkQuickField = CustomerBulkFieldKey;

export type DrawingKind = "gi" | "gc";
/** The selected customers' drawings: taken off the reports, brought back, or (GC) drawn from the data again. */
export type DrawingAction = "remove" | "restore" | "auto";

import type { StockEntry } from "../fittings/stock-entry";
import type { ReviewSectionKey, SectionReview } from "../review/section-review";
import type { IsometricDrawing } from "../isometric/isometric";
import type { StatusValue } from "@/components/shared/StatusBadge";

export type ConnectionType = "Domestic" | "Commercial" | "Industrial";
export type CustomerStatus =
  | "Draft"
  | "Pending"
  | "Active"
  | "Inactive"
  | "On Hold"
  | "Completed"
  | "Archived";
export type CustomerSurveyWorkableStatus = "Workable" | "Partially Workable" | "Not Workable";
export type CustomerSurveyApprovalStatus =
  | "Draft"
  | "Submitted"
  | "In Review"
  | "Approved"
  | "Sent Back"
  | "Rejected";

export type UploadedImage = {
  id: string;
  label: string;
  fileName: string;
  previewUrl: string;
  uploadedOn: string;
  file?: File;
};

export type CustomerSurveyPhoto = {
  id: string;
  label: string;
  caption: string;
  fileName: string;
  fileUrl?: string;
  previewUrl?: string;
  status?: "staged" | "uploading" | "uploaded" | "error";
  file?: File;
};

export type CustomerSurveyRevision = {
  id: string;
  revisionNumber: string;
  status: CustomerSurveyApprovalStatus;
  submittedBy: string;
  date: string;
  notes: string;
};

export type CustomerSurvey = {
  id: string;
  surveyId: string;
  surveyDate: string;
  assignedSurveyor: string;
  submittedBy: string;
  submissionDate: string;
  latitude: number;
  longitude: number;
  captureAccuracy: string;
  workableStatus: CustomerSurveyWorkableStatus;
  approvalStatus: CustomerSurveyApprovalStatus;
  initialMeasurements: string;
  siteAccessibility: string;
  meterPlacement: string;
  pipelineRoute: string;
  civilWorkRequired: string;
  obstaclesRemarks: string;
  notes: string;
  reason: string;
  recommendedAction: string;
  expectedResolutionDate: string;
  approvalComments: string;
  evidence: CustomerSurveyPhoto[];
  revisions: CustomerSurveyRevision[];
};

export type CustomerConnectionDetails = {
  reportNoGi: string;
  reportNoGc: string;
  reportNoConversion: string;
  trBpNo: string;
  mobileNo: string;
  customerName: string;
  fullAddress: string;
  scheme: string;
  plumberId: string;
  plumberName: string;
  jobCardDone: string;
  connectionType: ConnectionType;
  houseType: string;
};

export type GiMeasurements = {
  tfToRegulator: string;
  inlet: string;
  outlet: string;
  totalGiPipeHalfInch: string;
  giPipeThreeQuarterInch: string;
  giPipeOneInch: string;
  giPipeOneAndHalfInch: string;
  giPipeTwoInch: string;
  giTestingDate: string;
  giTestTime1: string;
  giTestPressure1: string;
  giTestTime2: string;
  giTestPressure2: string;
  giTestTime3: string;
  giTestPressure3: string;
  giTestTime4: string;
  giTestPressure4: string;
  commonRiserLength: string;
  commonRiserHouses: string;
  commonRiserPerHouse: string;
  approvalStatus?: string;
  approvalComments?: string;
};

export type ValvesRegulators = {
  isolationValveHalfInch: string;
  isolationValveThreeQuarterInch: string;
  isolationValveOneInch: string;
  isolationValveOneAndHalfInch: string;
  isolationValveTwoInch: string;
  applianceValveHalfInch: string;
  regulator6BarTo100Mbar: string;
  regulator6BarTo21Mbar: string;
  regulator100MbarTo21Mbar: string;
  warningPlate: string;
};

export type FittingsAccessories = {
  /** Stock-master material name -> qty: the section's real data (see fittings/fittings.ts). The fixed fields below are worked out from it. */
  materials: Record<string, string>;
  clampHalfInch: string;
  clamp3InchToHalfInch: string;
  elbowHalfInch: string;
  mfElbowHalfInch: string;
  socketHalfInch: string;
  teeHalfInch: string;
  nipple2Inch: string;
  nipple3Inch: string;
  nipple4Inch: string;
  reducerElbowThreeQuarterToHalfInch: string;
  threeQuarterInchTo3Inch: string;
  unionHalfInch: string;
  plugHalfInch: string;
  elbowThreeQuarterInch: string;
  elbowOneInch: string;
  teeThreeQuarterInch: string;
  teeOneInch: string;
  socketThreeQuarterInch: string;
  socketOneInch: string;
  plugThreeQuarterInch: string;
  plugOneInch: string;
  clampThreeQuarterInch: string;
  clampOneInch: string;
  heightClampHalfBy4Inch: string;
  heightClampHalfBy6Inch: string;
  meterAdapterSet: string;
  unionThreeQuarterInch: string;
  unionOneInch: string;
  nippleThreeQuarterBy2Inch: string;
  nippleThreeQuarterBy3Inch: string;
  nippleThreeQuarterBy4Inch: string;
  nippleOneBy2Inch: string;
  nippleOneBy3Inch: string;
  nippleOneBy4Inch: string;
  reducerElbowOneToHalfInch: string;
  reducerTeeThreeQuarterToOneInch: string;
  reducerTeeThreeQuarterToHalfInch: string;
  reducerSocketOneToThreeQuarterInch: string;
  reducerSocketOneToHalfInch: string;
  meterClamp: string;
  nippleThreeQuarterBy6Inch: string;
  nippleOneBy5Inch: string;
  nippleOneHalfBy2Inch: string;
  mfElbowThreeQuarterInch: string;
  reducerCouplerThreeQuarterToHalfInch: string;
  redTeeOneByHalfInch: string;
  redTeeOneByThreeQuarterInch: string;
  reducerSocketOneHalfToThreeQuarterInch: string;
  gutkaHalfInch: string;
  gutkaThreeQuarterInch: string;
  gutkaOneInch: string;
  regulatorBushing: string;
  regulatorAdaptor: string;
  rccGuard: string;
  fittingsOneAndHalfInchQuantity: string;
  fittingsTwoInchQuantity: string;
  extraGiAbove10Metres: string;
};

export type LmcPipelineWork = {
  pipeRecords: LmcPipeSizeRecord[];
  fourMetresUnderGc: string;
  fourMetresAboveGc: string;
  tfHalfInch: string;
  tfOneInch: string;
  pcc: string;
  rccNalaCrossing: string;
  paverBlocks: string;
  malua: string;
  hardRock: string;
  /** GC drawing: the road / lane as printed in the road, the main pipe the connection is taken from (32 / 63 / 90 / 125), the house's side of the road. */
  gcRoadName?: string;
  gcMainPipeSize?: string;
  gcHouseSide?: string;
  /** Who did the GC (blank: the customer's plumber); its pipe and fittings come from their stock. */
  gcPlumberId?: string;
  gcPlumberName?: string;
  gcSupervisorId?: string;
  gcSupervisorName?: string;
  civilRemarks?: string;
  approvalStatus?: string;
  approvalComments?: string;
};

export type LmcPipeSize = "20 mm" | "32 mm" | "63 mm" | "90 mm" | "125 mm" | "Other";

export type LmcPipeStatus =
  | "Not Started"
  | "In Progress"
  | "Laying Completed"
  | "Testing Pending"
  | "Testing Passed"
  | "Testing Failed"
  | "Purging Completed"
  | "Not Required"
  | "On Hold";

export type LmcOverallStatus = "Not Started" | "In Progress" | "Completed" | "On Hold";

export type LmcEvidenceFile = {
  id: string;
  label: string;
  fileName: string;
  fileUrl?: string;
  previewUrl?: string;
  status?: "staged" | "uploading" | "uploaded" | "error";
  file?: File;
};

export type LmcPipeSizeRecord = {
  id: string;
  pipeSize: LmcPipeSize;
  lengthMetres: string;
  layingDate: string;
  testingDate: string;
  purgingDate: string;
  layingStatus: LmcPipeStatus;
  testingStatus: LmcPipeStatus;
  purgingStatus: LmcPipeStatus;
  jointFittingDetails: string;
  remarks: string;
  evidence: LmcEvidenceFile[];
};

export type MdpeFittings = {
  /** Stock-master material name -> qty: the section's real data (see fittings/fittings.ts). The fixed fields below are worked out from it. */
  materials: Record<string, string>;
  saddle90To32Mm: string;
  saddle90Mm: string;
  saddle63To32Mm: string;
  saddle32To20Mm: string;
  tee90Mm: string;
  tee32Mm: string;
  tee20Mm: string;
  reducerCoupler90To63Mm: string;
  reducerCoupler63To32Mm: string;
  reducerCoupler32To20Mm: string;
  coupler90Mm: string;
  coupler32Mm: string;
  coupler20Mm: string;
  endCap90Mm: string;
};

/**
 * Customer's signature, drawn in the mobile app: SVG paths on a width x height canvas.
 * Kept in commissioningConversion.customerSignature (not on CommissioningConversionDetails,
 * whose values the field helpers treat as text).
 */
export type CustomerSignature = {
  paths: string[];
  width: number;
  height: number;
  signerName: string;
  signedAt: string;
};

export type CommissioningConversionDetails = {
  meterNo: string;
  installationDate: string;
  commissioningDate: string;
  conversionDate: string;
  regulatorPressure: string;
  regulatorNo: string;
  meterType: string;
  meterReading: string;
  nonConversionRemark: string;
  rfcVisitDate: string;
  checkLeakTest: string;
  checkMeterFixed: string;
  checkApplianceHose: string;
  checkFlame: string;
  checkBriefed: string;
  checkEmergencyNo: string;
  checkWarningPlate: string;
  approvalStatus?: string;
  approvalComments?: string;
};

export type BillingCompletionStatus = {
  paymentStatus: StatusValue;
  paymentMode: string;
  initialAmount: string;
  jmrDone: boolean;
  jmrSubmittedInPbg: boolean;
  giBillDone: boolean;
  gcBillDone: boolean;
  conversionBillDone: boolean;
  remark: string;
};

export type CompletionStatus = "NOT_STARTED" | "IN_PROGRESS" | "DONE";

export type CompletionSectionKey =
  | "giMeasurements"
  | "valvesRegulators"
  | "fittingsAccessories"
  | "mdpeFittings"
  | "gc"
  | "valveChamber"
  | "preCommissioning"
  | "poleMarker"
  | "routeMarker"
  | "connection"
  | "siteExpenses";

export type SectionCompletionResult = {
  status: CompletionStatus;
  requiredFields: string[];
  missingRequiredFields: string[];
  /** Done from what is filled in (or billed): reopening it changes nothing, so there is no button. */
  byData?: boolean;
};

export type CustomerSectionCompletion = {
  survey: SectionCompletionResult;
  commissioning: SectionCompletionResult;
  giMeasurements: SectionCompletionResult;
  valvesRegulators: SectionCompletionResult;
  fittingsAccessories: SectionCompletionResult;
  mdpeFittings: SectionCompletionResult;
  lmc: SectionCompletionResult;
  gc: SectionCompletionResult;
  valveChamber: SectionCompletionResult;
  preCommissioning: SectionCompletionResult;
  poleMarker: SectionCompletionResult;
  routeMarker: SectionCompletionResult;
  connection: SectionCompletionResult;
  siteExpenses: SectionCompletionResult;
};

export type CustomerCompletionAudit = {
  giCompletedOn: string | null;
  giCompletedBy: string | null;
  valvesCompletedOn: string | null;
  valvesCompletedBy: string | null;
  fittingsCompletedOn: string | null;
  fittingsCompletedBy: string | null;
  lmcCompletedOn: string | null;
  lmcCompletedBy: string | null;
  mdpeCompletedOn: string | null;
  mdpeCompletedBy: string | null;
  gcCompletedOn: string | null;
  gcCompletedBy: string | null;
  valveChamberCompletedOn: string | null;
  valveChamberCompletedBy: string | null;
  preCommissioningCompletedOn: string | null;
  preCommissioningCompletedBy: string | null;
  poleMarkerCompletedOn: string | null;
  poleMarkerCompletedBy: string | null;
  routeMarkerCompletedOn: string | null;
  routeMarkerCompletedBy: string | null;
  connectionCompletedOn: string | null;
  connectionCompletedBy: string | null;
  siteExpensesCompletedOn: string | null;
  siteExpensesCompletedBy: string | null;
};

export type CustomerLatestComplaint = {
  status: string;
  createdAt: string;
  resolvedAt: string | null;
  supervisorRemark: string | null;
};

export type Customer = {
  id: string;
  status: CustomerStatus;
  projectId: string;
  siteId: string;
  projectName: string;
  siteArea: string;
  city: string;
  createdDate: string;
  updatedDate: string;
  /** Who added the customer (an admin, an import, or a supervisor from the app). */
  createdByName?: string | null;
  createdByRole?: string | null;
  /** Furthest work stage, from the server (list rows only). */
  stage?: string | null;
  customerConnection: CustomerConnectionDetails;
  giMeasurements: GiMeasurements;
  valvesRegulators: ValvesRegulators;
  fittingsAccessories: FittingsAccessories;
  lmcPipelineWork: LmcPipelineWork;
  mdpeFittings: MdpeFittings;
  commissioningConversion: CommissioningConversionDetails;
  billingCompletion: BillingCompletionStatus;
  survey?: CustomerSurvey;
  /** GI isometric drawing (admins draw it on the customer page). */
  isometricDrawing?: IsometricDrawing | null;
  /** Only on the answer to a save: what it entered in the stock. */
  stockEntry?: StockEntry | null;
  /** Admin lock (with a PIN for the mobile app): nobody edits it until unlocked. */
  isLocked?: boolean;
  /** Approval of each section a supervisor submits (review/section-review.ts). */
  reviews?: Record<ReviewSectionKey, SectionReview>;
  lockedByName?: string;
  media: UploadedImage[];
  documents: CustomerDocument[];
  customFields?: Record<string, string | boolean>;
  sectionCompletion?: CustomerSectionCompletion;
  completionAudit?: CustomerCompletionAudit;
  latestComplaint?: CustomerLatestComplaint | null;
};

export type CustomerFormValues = Omit<Customer, "id" | "createdDate" | "updatedDate">;

export type CustomerDocument = {
  id: string;
  type: string;
  referenceNumber: string;
  category: string;
  issueDate: string;
  expiryDate: string;
  amount: string;
  fileName: string;
  fileUrl?: string;
  file?: File;
  // Local blob preview for a staged-but-not-yet-uploaded file (see ImagePreviewItem.previewUrl) -
  // this document isn't persisted/uploaded until the customer form's "Save Changes" submits it,
  // so fileUrl is empty until then; previewUrl is the only thing available to display meanwhile.
  previewUrl?: string;
  remarks: string;
  uploadedOn: string;
  uploadedBy: string;
  status: StatusValue;
};

export type CustomerNote = {
  id: string;
  note: string;
  createdAt: string;
  authorName: string | null;
};

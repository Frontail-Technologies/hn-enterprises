import type { LmcPipeSize, LmcPipeStatus } from "../types/customer.types";
import type { FieldDefinition } from "./customer-fields";
import type { LmcCivilWork, LmcPipeEditableFields } from "../model/lmc-pipeline.types";

export const lmcPipeSizeOptions = [
  "20 mm",
  "32 mm",
  "63 mm",
  "90 mm",
  "125 mm",
  "Other",
] as const;

export const lmcPipeStatusOptions = [
  "Not Started",
  "In Progress",
  "Laying Completed",
  "Testing Pending",
  "Testing Passed",
  "Testing Failed",
  "Purging Completed",
  "Not Required",
  "On Hold",
] as const satisfies readonly LmcPipeStatus[];

/** Each stage's own statuses (laying -> testing -> purging). */
export const lmcLayingStatusOptions = ["Not Started", "In Progress", "Laying Completed", "Not Required", "On Hold"] as const satisfies readonly LmcPipeStatus[];
export const lmcTestingStatusOptions = ["Testing Pending", "In Progress", "Testing Passed", "Testing Failed", "Not Required", "On Hold"] as const satisfies readonly LmcPipeStatus[];
export const lmcPurgingStatusOptions = ["Not Started", "In Progress", "Purging Completed", "Not Required", "On Hold"] as const satisfies readonly LmcPipeStatus[];

/** GC drawing: the house's side of the road (stored as typed; "Below the road" draws it under the road). */
export const GC_HOUSE_SIDES = ["Above the road", "Below the road"] as const;

export const lmcPipelineFields: FieldDefinition<LmcCivilWork>[] = [
  // For the GC drawing (and the GC report's road name).
  { key: "gcRoadName", label: "ROAD / LANE NAME", input: "text" },
  { key: "gcMainPipeSize", label: "MAIN PIPE SIZE (MM)", input: "select", options: ["32", "63", "90", "125"], placeholder: "32 / 63 / 90 / 125" },
  { key: "gcHouseSide", label: "HOUSE SIDE (ON THE DRAWING)", input: "select", options: GC_HOUSE_SIDES, placeholder: "Above / below the road" },
  { key: "fourMetresUnderGc", label: "4 MTR UNDER GC", input: "number" },
  { key: "fourMetresAboveGc", label: "4 MTR ABOVE GC", input: "number" },
  { key: "tfHalfInch", label: 'TF 1/2"', input: "number" },
  { key: "tfOneInch", label: 'TF 1"', input: "number" },
  { key: "pcc", label: "PCC", input: "number" },
  { key: "rccNalaCrossing", label: "RCC / NALA CROSSING", input: "number" },
  { key: "paverBlocks", label: "PAVER BLOCKS", input: "number" },
  { key: "malua", label: "MALWA", input: "number" },
  { key: "hardRock", label: "HARD ROCK (Cu M)", input: "number" },
];

export const lmcPipeRecordFields: FieldDefinition<LmcPipeEditableFields>[] = [
  { key: "lengthMetres", label: "Length in Metres", input: "number" },
  { key: "layingDate", label: "Laying Date", input: "date" },
  { key: "testingDate", label: "Testing Date", input: "date" },
  { key: "purgingDate", label: "Purging Date", input: "date" },
  {
    key: "layingStatus",
    label: "Laying Status",
    input: "select",
    options: lmcLayingStatusOptions,
  },
  {
    key: "testingStatus",
    label: "Testing Status",
    input: "select",
    options: lmcTestingStatusOptions,
  },
  {
    key: "purgingStatus",
    label: "Purging Status",
    input: "select",
    options: lmcPurgingStatusOptions,
  },
  {
    key: "jointFittingDetails",
    label: "Joint / Fitting Details",
    input: "textarea",
  },
  { key: "remarks", label: "Remarks", input: "textarea" },
  { key: "evidence", label: "Evidence Files" },
];

export type { LmcPipeSize };

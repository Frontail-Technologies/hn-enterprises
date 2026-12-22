import type { LmcOverallStatus, LmcPipeSizeRecord, LmcPipeStatus, LmcPipelineWork } from "../types/customer.types";
import type { LmcCivilWork, LmcPipeEditableFields } from "./lmc-pipeline.types";

export function deriveLmcOverallStatus(records: LmcPipeSizeRecord[]): LmcOverallStatus {
  const applicableRecords = records.filter(
    (record) => deriveLmcPipeCurrentStage(record) !== "Not Required",
  );

  if (!applicableRecords.length) return "Not Started";
  if (
    applicableRecords.some(
      (record) => deriveLmcPipeCurrentStage(record) === "On Hold",
    )
  )
    return "On Hold";
  if (
    applicableRecords.every(
      (record) => deriveLmcPipeCurrentStage(record) === "Purging Completed",
    )
  )
    return "Completed";
  if (
    applicableRecords.every(
      (record) => deriveLmcPipeCurrentStage(record) === "Not Started",
    )
  )
    return "Not Started";

  return "In Progress";
}

export function deriveLmcPipeCurrentStage(record: LmcPipeSizeRecord): LmcPipeStatus {
  if (
    record.layingStatus === "Not Required" &&
    record.testingStatus === "Not Required" &&
    record.purgingStatus === "Not Required"
  ) {
    return "Not Required";
  }

  if (
    record.layingStatus === "On Hold" ||
    record.testingStatus === "On Hold" ||
    record.purgingStatus === "On Hold"
  ) {
    return "On Hold";
  }

  if (record.purgingStatus === "Purging Completed") return "Purging Completed";
  if (record.testingStatus === "Testing Passed") return "Testing Passed";
  if (record.testingStatus === "Testing Failed") return "Testing Failed";
  if (record.layingStatus === "Laying Completed") return "Laying Completed";
  if (
    record.layingStatus === "In Progress" ||
    record.testingStatus === "In Progress" ||
    record.purgingStatus === "In Progress"
  ) {
    return "In Progress";
  }

  return "Not Started";
}

export function pickCivilFields(values: LmcPipelineWork): LmcCivilWork {
  return {
    fourMetresUnderGc: values.fourMetresUnderGc,
    fourMetresAboveGc: values.fourMetresAboveGc,
    tfHalfInch: values.tfHalfInch,
    tfOneInch: values.tfOneInch,
    pcc: values.pcc,
    rccNalaCrossing: values.rccNalaCrossing,
    paverBlocks: values.paverBlocks,
    malua: values.malua,
    hardRock: values.hardRock,
    gcRoadName: values.gcRoadName ?? "",
    gcMainPipeSize: values.gcMainPipeSize ?? "",
    gcHouseSide: values.gcHouseSide ?? "",
  };
}

export function pickPipeEditableFields(record: LmcPipeSizeRecord): Omit<LmcPipeEditableFields, "evidence"> {
  return {
    lengthMetres: record.lengthMetres,
    layingDate: record.layingDate,
    testingDate: record.testingDate,
    purgingDate: record.purgingDate,
    layingStatus: record.layingStatus,
    testingStatus: record.testingStatus,
    purgingStatus: record.purgingStatus,
    jointFittingDetails: record.jointFittingDetails,
    remarks: record.remarks,
  };
}

const NOT_YET = new Set<LmcPipeStatus>(["Not Started", "Testing Pending", "In Progress"]);

/**
 * A date marks its stage done (the server does the same): laying date -> Laying Completed,
 * testing date -> Testing Passed (unless it failed), purging date -> Purging Completed.
 */
export function applyLmcStageDates<T extends Pick<LmcPipeSizeRecord, "layingDate" | "testingDate" | "purgingDate" | "layingStatus" | "testingStatus" | "purgingStatus">>(
  previous: T,
  next: T,
): T {
  const result = { ...next };
  if (next.layingDate && !previous.layingDate && NOT_YET.has(next.layingStatus)) result.layingStatus = "Laying Completed";
  if (next.testingDate && !previous.testingDate && NOT_YET.has(next.testingStatus)) result.testingStatus = "Testing Passed";
  if (next.purgingDate && !previous.purgingDate && NOT_YET.has(next.purgingStatus)) result.purgingStatus = "Purging Completed";
  return result;
}

/** What is out of order (laying -> testing -> purging); the server refuses to save it. */
export function lmcStageProblem(record: Pick<LmcPipeSizeRecord, "layingStatus" | "testingStatus" | "purgingStatus">) {
  const layingDone = record.layingStatus === "Laying Completed" || record.layingStatus === "Not Required";
  const testingDone = record.testingStatus === "Testing Passed" || record.testingStatus === "Not Required";
  if (["In Progress", "Testing Passed", "Testing Failed"].includes(record.testingStatus) && !layingDone) {
    return "Testing can start only after laying is completed.";
  }
  if (["In Progress", "Purging Completed"].includes(record.purgingStatus) && !testingDone) {
    return "Purging can start only after testing has passed.";
  }
  return null;
}

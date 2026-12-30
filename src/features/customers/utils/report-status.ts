import type { ReportTemplateId } from "@/features/report-templates/types/report-template.types";
import type { Customer } from "../types/customer.types";

const filled = (...values: unknown[]) => values.some((value) => Number(String(value ?? "").replace(/,/g, "").trim()) > 0);
const yes = (value: unknown) => /^(yes|true)$/i.test(String(value ?? "").trim());

/** Whether a customer's report has its work: the same rules as the dashboard's "done" counts (server: customer-completion.ts). */
export function customerReportStatus(templateId: ReportTemplateId, customer?: Customer): "Completed" | "Pending" {
  if (!customer) return "Pending";
  const billing = customer.billingCompletion;
  const gi = customer.giMeasurements;
  const lmc = customer.lmcPipelineWork;
  const done: Partial<Record<string, boolean>> = {
    "jmr-customer-consent": billing.jmrDone,
    "conversion-report": billing.conversionBillDone || Boolean(customer.commissioningConversion.conversionDate),
    "png-connection-job-card": yes(customer.customerConnection.jobCardDone) || Boolean(customer.isometricDrawing?.steps.length && !customer.isometricDrawing.hidden),
    "gc-report": billing.gcBillDone || customer.sectionCompletion?.gc?.status === "DONE" || filled(lmc.fourMetresUnderGc, lmc.fourMetresAboveGc),
    "gi-summary-sheet":
      billing.giBillDone ||
      customer.sectionCompletion?.giMeasurements?.status === "DONE" ||
      filled(gi.totalGiPipeHalfInch, gi.giPipeThreeQuarterInch, gi.giPipeOneInch, gi.giPipeOneAndHalfInch, gi.giPipeTwoInch),
  };
  return done[templateId] ? "Completed" : "Pending";
}

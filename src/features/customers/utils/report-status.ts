import type { ReportTemplateId } from "@/features/report-templates/types/report-template.types";
import { REVIEW_SECTIONS, type ReviewSectionKey, type SectionReview } from "../review/section-review";
import type { Customer } from "../types/customer.types";

const filled = (...values: unknown[]) => values.some((value) => Number(String(value ?? "").replace(/,/g, "").trim()) > 0);
const yes = (value: unknown) => /^(yes|true)$/i.test(String(value ?? "").trim());

export type CustomerReportStatus = {
  done: boolean;
  /** Not done: what is missing, and the edit page's tab where it is filled. */
  missing: string;
  tab: "customer" | "gi" | "gc";
  /** Sections this report prints that a supervisor submitted and nobody has approved yet. */
  waiting: string[];
};

/** What each report needs to count as done, and the sections its data comes from. */
const RULES: Partial<Record<string, { done: (customer: Customer) => unknown; missing: string; tab: CustomerReportStatus["tab"]; sections: ReviewSectionKey[] }>> = {
  "jmr-customer-consent": {
    done: (c) => c.billingCompletion.jmrDone,
    missing: "JMR Done is not marked Yes",
    tab: "customer",
    sections: ["billingCompletion"],
  },
  "conversion-report": {
    done: (c) => c.billingCompletion.conversionBillDone || c.commissioningConversion.conversionDate,
    missing: "Conversion date is blank",
    tab: "gi",
    sections: ["commissioningConversion"],
  },
  "png-connection-job-card": {
    done: (c) => yes(c.customerConnection.jobCardDone) || (c.isometricDrawing?.steps.length && !c.isometricDrawing.hidden),
    missing: "Job Card Done is not marked Yes, and there is no isometric drawing",
    tab: "customer",
    sections: ["billingCompletion"],
  },
  "gc-report": {
    done: (c) => c.billingCompletion.gcBillDone || c.sectionCompletion?.gc?.status === "DONE" || filled(c.lmcPipelineWork.fourMetresUnderGc, c.lmcPipelineWork.fourMetresAboveGc),
    missing: "4 m under GC and 4 m above GC are blank",
    tab: "gc",
    sections: ["lmcPipelineWork", "mdpeFittings"],
  },
  "gi-summary-sheet": {
    done: (c) =>
      c.billingCompletion.giBillDone ||
      c.sectionCompletion?.giMeasurements?.status === "DONE" ||
      filled(c.giMeasurements.totalGiPipeHalfInch, c.giMeasurements.giPipeThreeQuarterInch, c.giMeasurements.giPipeOneInch, c.giMeasurements.giPipeOneAndHalfInch, c.giMeasurements.giPipeTwoInch),
    missing: "GI pipe metres are blank",
    tab: "gi",
    sections: ["giMeasurements", "valvesRegulators", "fittingsAccessories"],
  },
};

/** Whether a customer's report has its work (the same rules as the dashboard's "done" counts, server: customer-completion.ts), and if not, why. */
export function customerReportStatus(templateId: ReportTemplateId, customer: Customer, reviews: Partial<Record<ReviewSectionKey, SectionReview>> | undefined = customer.reviews): CustomerReportStatus {
  const rule = RULES[templateId];
  if (!rule) return { done: false, missing: "", tab: "customer", waiting: [] };
  return {
    done: Boolean(rule.done(customer)),
    missing: rule.missing,
    tab: rule.tab,
    waiting: rule.sections.filter((key) => reviews?.[key]?.state === "submitted").map((key) => (key === "billingCompletion" ? "Job card / JMR" : REVIEW_SECTIONS[key])),
  };
}

import type { ReportData, ReportTemplateLayoutDefinition } from "../layout/types";

export type ReportTemplateId =
  | "jmr-customer-consent"
  | "png-connection-job-card"
  | "conversion-report"
  | "testing-report-mdpe-line"
  | "pre-commissioning-report"
  | "gc-report";

/** A report template: a stored layout (layout/builtin.ts) plus its kind and level. */
export type ReportTemplateDefinition = ReportTemplateLayoutDefinition & { id: ReportTemplateId };

/** What a template prints (layout/resolve.ts). */
export type ReportTemplateData = ReportData;

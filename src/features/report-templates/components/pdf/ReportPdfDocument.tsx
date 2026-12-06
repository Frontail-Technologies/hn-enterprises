"use client";

import { getReportTemplateById } from "../../services/report-templates.service";
import type { ReportTemplateData, ReportTemplateId } from "../../types/report-template.types";
import { LayoutPdfBundle, LayoutPdfDocument } from "./LayoutPdf";

/** One report (any template) as a PDF, from its stored layout. */
export function ReportPdfDocument({ templateId, data }: { templateId: ReportTemplateId; data: ReportTemplateData }) {
  const template = getReportTemplateById(templateId);
  if (!template) throw new Error(`Unknown report template: ${templateId}`);
  return <LayoutPdfDocument layout={template.layout} data={data} title={template.title} />;
}

/** One template for many customers in one PDF (each copy one after another). */
export function ReportPdfBundle({ templateId, items }: { templateId: ReportTemplateId; items: ReportTemplateData[] }) {
  const template = getReportTemplateById(templateId);
  if (!template) throw new Error(`Unknown report template: ${templateId}`);
  return <LayoutPdfBundle layout={template.layout} items={items} title={template.title} />;
}

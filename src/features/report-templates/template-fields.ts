import { BUILTIN_REPORT_TEMPLATES } from "./layout/builtin";
import { FIELD_INFO as KNOWN_FIELDS } from "./layout/fields";
import type { ReportTemplateId } from "./types/report-template.types";

/**
 * The labels an admin can reword on each template: a label cell followed by a value
 * cell in the same row ("METER NO" | meter no.). Keyed by the value's field ref; the
 * renderer prints the saved wording instead of the layout's (LayoutPdf.tsx).
 */
export type TemplateField = { key: string; defaultLabel: string };

function fieldsOf(templateId: string): TemplateField[] {
  const template = BUILTIN_REPORT_TEMPLATES.find((item) => item.id === templateId);
  const found = new Map<string, string>();
  for (const page of template?.layout.pages ?? []) {
    for (const block of page.blocks) {
      if (block.type !== "grid") continue;
      for (const row of block.rows) {
        row.cells.forEach((cell, index) => {
          const next = row.cells[index + 1];
          if (cell.text && !cell.field && next?.field && !found.has(next.field)) found.set(next.field, cell.text.replace(/[:\-\s]+$/, ""));
        });
      }
    }
  }
  return [...found].map(([key, defaultLabel]) => ({ key, defaultLabel }));
}

export const TEMPLATE_FIELDS = Object.fromEntries(BUILTIN_REPORT_TEMPLATES.map((template) => [template.id, fieldsOf(template.id)])) as Record<ReportTemplateId, TemplateField[]>;

/** Section and source shown next to each label (falls back to the field ref). */
export const FIELD_INFO = new Proxy(KNOWN_FIELDS, {
  get: (target, key: string) => target[key] ?? { section: key.split(".")[0] ?? "", source: key },
}) as Record<string, { section: string; source: string }>;

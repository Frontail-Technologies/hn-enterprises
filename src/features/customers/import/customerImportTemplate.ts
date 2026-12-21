import { exportColumnTemplate, type TemplateColumn } from "@/lib/export-excel";
import { masterValuesApi } from "@/features/management/services/masters.service";
import type { MasterValueCategory } from "@/features/management/types/masters.types";
import { plumbersApi } from "@/features/plumbers/services/plumbers.service";
import { projectsApi } from "@/features/projects/services/projects.service";
import type { CustomerMasterSheetColumn } from "../config/customer-columns";
import { paymentStatusOptions, surveyWorkableStatusOptions } from "../config/customer-options";

/** Columns picked from a list: fixed options, or a master-values category. */
const SELECT_COLUMNS: Record<string, readonly string[] | MasterValueCategory> = {
  scheme: "Schemes",
  paymentStatus: paymentStatusOptions,
  paymentMode: "Payment Types",
  workableStatus: surveyWorkableStatusOptions,
  connectionType: "Connection Types",
  houseType: "House Types",
  meterType: "Meter Types",
  regulatorPressure: "Regulator Pressures",
};

const YES_NO_COLUMNS = new Set(["jobCardDone", "jmrDone", "jmrSubmittedInPbg", "giBillDone", "gcBillDone", "conversionBillDone"]);
/** Quantity / length groups of the master sheet. */
const NUMBER_GROUPS = new Set(["GI", "Valves", "Regulators", "Fittings", "LMC", "Civil", "MDPE", "GC Fittings"]);

const safe = <T>(promise: Promise<T[]>) => promise.catch(() => [] as T[]);

/** Customer import template with dropdowns from the masters, projects and plumbers. */
export async function downloadCustomerImportTemplate(columns: CustomerMasterSheetColumn[], options: { projectFixed: boolean }) {
  const categories = [...new Set(Object.values(SELECT_COLUMNS).filter((value): value is MasterValueCategory => typeof value === "string"))];
  const [masterLists, projects, plumbers] = await Promise.all([
    Promise.all(categories.map((category) => masterValuesApi.activeValues(category))),
    options.projectFixed ? Promise.resolve([]) : safe(projectsApi.list()),
    safe(plumbersApi.list()),
  ]);
  const masters = new Map(categories.map((category, index) => [category, masterLists[index] ?? []]));

  const spec = (column: CustomerMasterSheetColumn): TemplateColumn => {
    const base = { label: column.label, required: column.key === "trBpNo" || column.required };
    const select = SELECT_COLUMNS[column.key];
    if (select) return { ...base, options: typeof select === "string" ? masters.get(select) : select };
    if (column.key === "plumberName") {
      return { ...base, options: plumbers.map((plumber) => plumber.name), strict: false, note: "A name not in the list is kept as typed." };
    }
    if (YES_NO_COLUMNS.has(column.key)) return { ...base, type: "yesno" };
    if (/date$/i.test(column.key)) return { ...base, type: "date" };
    if (column.key === "initialAmount" || NUMBER_GROUPS.has(column.group)) return { ...base, type: "number" };

    switch (column.valueType) {
      case "Dropdown":
        return { ...base, options: column.dropdownOptions ?? [] };
      case "Yes / No":
        return { ...base, type: "yesno" };
      case "Date":
        return { ...base, type: "date" };
      case "Number":
      case "Amount":
        return { ...base, type: "number" };
      default:
        return base;
    }
  };

  // "Project Code" first: it decides which project each row goes to.
  const projectCode: TemplateColumn = {
    label: "Project Code",
    required: !options.projectFixed,
    options: projects.map((project) => project.code).filter(Boolean),
    strict: false,
    note: options.projectFixed
      ? "Ignored here: every row goes to the project you are importing into."
      : "A code not in the list creates a new project (fill the Project column too).",
  };

  // Not on the master sheet grid, but read by the import.
  const extra: TemplateColumn[] = [
    { label: "Latitude", type: "number", note: "e.g. 26.9124. Customers with a location show on the map." },
    { label: "Longitude", type: "number", note: "e.g. 75.7873" },
    { label: "Site Accessibility" },
    { label: "Meter Placement" },
    { label: "Pipeline Route" },
    { label: "Civil Work Required" },
  ];

  await exportColumnTemplate("customer-import-template.xlsx", [projectCode, ...columns.map(spec), ...extra]);
}

import { exportColumnTemplate, type TemplateColumn } from "@/lib/export-excel";
import { masterValuesApi } from "@/features/management/services/masters.service";
import type { MasterValueCategory } from "@/features/management/types/masters.types";
import { plumbersApi } from "@/features/plumbers/services/plumbers.service";
import { projectsApi } from "@/features/projects/services/projects.service";
import { CLIENT_CUSTOMER_SHEET, type ClientSheetColumn } from "./client-customer-sheet";

const STATUSES = ["Active", "Draft", "Pending", "Inactive", "On Hold", "Completed"];

const safe = <T>(promise: Promise<T[]>) => promise.catch(() => [] as T[]);

/** The customer import template: the client's own sheet, empty, with dropdowns from the masters, projects and plumbers. */
export async function downloadCustomerImportTemplate(options: { projectName?: string }) {
  const masters = CLIENT_CUSTOMER_SHEET.flatMap(({ options: source }) => (source && source !== "projects" && source !== "plumbers" && source !== "statuses" ? [source as MasterValueCategory] : []));
  const [masterLists, projects, plumbers] = await Promise.all([
    Promise.all(masters.map((category) => masterValuesApi.activeValues(category))),
    options.projectName ? Promise.resolve([]) : safe(projectsApi.list()),
    safe(plumbersApi.list()),
  ]);
  const lists = new Map<ClientSheetColumn["options"], readonly string[]>(masters.map((category, index) => [category, masterLists[index] ?? []]));
  lists.set("statuses", STATUSES);
  lists.set("plumbers", plumbers.map((plumber) => plumber.name));
  lists.set("projects", options.projectName ? [options.projectName] : [...new Set(projects.map((project) => project.name))]);

  const notes: Partial<Record<string, string>> = {
    "TR / BP No.": "Required. One row per customer.",
    Project: options.projectName ? "Every row goes to the project you are importing into." : "Required. A name not in the list creates a new project.",
    "Plumber Name": "A name not in the list is kept as typed.",
  };
  await exportColumnTemplate(
    "customer-import-template.xlsx",
    CLIENT_CUSTOMER_SHEET.map(
      ({ label, width, type, options: source }): TemplateColumn => ({ label, width, type, options: source && lists.get(source), strict: source !== "projects" && source !== "plumbers", note: notes[label] }),
    ),
    { sheetName: "Customer Register", clientHeader: true },
  );
}

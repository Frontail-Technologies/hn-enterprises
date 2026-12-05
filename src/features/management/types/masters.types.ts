export type MasterValueCategory =
  | "Payment Types"
  | "Connection Types"
  | "House Types"
  | "Schemes"
  | "Document Categories"
  | "Material Categories"
  | "Meter Types"
  | "Project Types"
  | "Regulator Pressures"
  | "Meter Placements"
  | "Pipeline Routes"
  | "Survey Reasons";

export type MasterValueStatus = "Active" | "Inactive";

export type MasterValue = {
  id: string;
  category: MasterValueCategory;
  value: string;
  description: string;
  status: MasterValueStatus;
};

export type MasterValueFormValues = {
  value: string;
  description: string;
  status: MasterValueStatus;
};

export type HolidayType = "National" | "Restricted" | "Company";

export type Holiday = {
  id: string;
  name: string;
  date: string;
  type: HolidayType;
  status: MasterValueStatus;
};

export type HolidayFormValues = {
  name: string;
  date: string;
  type: HolidayType;
  status: MasterValueStatus;
};

export type MasterTabId = MasterValueCategory | "Holidays";

export const masterValueCategories: MasterValueCategory[] = [
  "Payment Types",
  "Connection Types",
  "House Types",
  "Schemes",
  "Document Categories",
  "Material Categories",
  "Meter Types",
  "Project Types",
  "Regulator Pressures",
  "Meter Placements",
  "Pipeline Routes",
  "Survey Reasons",
];

export const masterTabs: Array<{ id: MasterTabId; label: string }> = [
  ...masterValueCategories.map((category) => ({ id: category, label: category })),
  { id: "Holidays", label: "Holidays" },
];

/** Masters side tabs, grouped by what they are used for. */
export const masterTabGroups: Array<{ label: string; items: Array<{ id: MasterTabId; label: string }> }> = (
  [
    ["Customers", ["Connection Types", "House Types", "Schemes", "Survey Reasons", "Document Categories"]],
    ["Meter & pipeline", ["Meter Types", "Meter Placements", "Regulator Pressures", "Pipeline Routes"]],
    ["Projects & billing", ["Project Types", "Payment Types", "Material Categories"]],
    ["Company", ["Holidays"]],
  ] as Array<[string, MasterTabId[]]>
).map(([label, ids]) => ({ label, items: ids.map((id) => ({ id, label: id })) }));

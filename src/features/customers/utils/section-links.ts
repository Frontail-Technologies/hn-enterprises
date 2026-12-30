const customerSectionLinksBeforeGroups = [
  { href: "#customer-details", label: "Customer Details" },
  { href: "#survey", label: "Survey" },
  { href: "#status", label: "Status" },
  // GI and GC are one entry each; SECTION_PARTS lists what is under them.
  { href: "#gi", label: "GI" },
  { href: "#lmc", label: "GC" },
  { href: "#reports", label: "Reports" },
  { href: "#documents", label: "Photos" },
  { href: "#notes", label: "Notes" },
  { href: "#complaints", label: "Complaints" },
];

/** The sections shown one below the other under a single entry of the side list. */
export const SECTION_PARTS: Record<string, string[]> = {
  gi: ["gi", "isolation", "commissioning", "isometric"],
  lmc: ["lmc", "mdpe", "gc-drawing"],
};

const customerSectionLinksAfterGroups = [
  { href: "#approvals", label: "Approvals / History" },
  { href: "#activity", label: "Recent Activity" },
];

export function groupAnchorId(group: string) {
  return `custom-${group.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`;
}

/**
 * Builds the CustomerDetail section-nav anchor list: the fixed sections
 * plus one entry per visible dynamic custom-field group.
 */
export function buildCustomerSectionLinks(visibleGroupNames: string[]) {
  return [
    ...customerSectionLinksBeforeGroups,
    ...visibleGroupNames.map((group) => ({ href: `#${groupAnchorId(group)}`, label: group })),
    ...customerSectionLinksAfterGroups,
  ];
}

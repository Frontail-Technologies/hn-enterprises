const customerSectionLinksBeforeGroups = [
  { href: "#customer-details", label: "Customer Details" },
  { href: "#survey", label: "Survey" },
  { href: "#commissioning", label: "Meter" },
  { href: "#status", label: "Status" },
  { href: "#isometric", label: "GI · Isometric Drawing" },
  { href: "#gi", label: "GI · Pipe" },
  { href: "#isolation", label: "GI · Material" },
  { href: "#lmc", label: "GC · Pipeline & Work" },
  { href: "#mdpe", label: "GC · Fittings" },
  { href: "#gc-drawing", label: "GC · Drawing" },
  { href: "#reports", label: "Reports" },
  { href: "#documents", label: "Photos" },
  { href: "#notes", label: "Notes" },
  { href: "#complaints", label: "Complaints" },
];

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

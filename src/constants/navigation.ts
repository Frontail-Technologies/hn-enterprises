import { NavGroup, NavItem } from "@/types/navigation";

export const ROUTE_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  projects: "Projects",
  customers: "Customers",
  reports: "Reports Center",
  templates: "Templates",
  planning: "DPR / Planning",
  map: "Map",
  complaints: "Complaints",
  plan: "Planning",
  dpr: "DPR",
  inventory: "Inventory & Material",
  billing: "Billing",
  hn: "HN Billing",
  payments: "Payments & Expenses",
  staff: "Staff",
  plumbers: "Plumbers & Labour",
  attendance: "Attendance",
  activity: "Recent Activity",
  users: "Users & Roles",
  masters: "Masters",
  "dynamic-fields": "Dynamic Fields",
  settings: "Settings",
  "audit-logs": "Audit Logs",
  "recycle-bin": "Recycle Bin",
  announcements: "Announcements",
  new: "New",
  edit: "Edit",
  isometric: "Isometric Drawing",
  "gc-drawing": "GC Drawing",
  mdpe: "MDPE",
  updates: "Updates",
  "as-graph": "AS GRAPH",
  profile: "Profile",
};

export const NAV_ITEMS: NavItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: "SquaresFour",
    href: "/dashboard",
  },
];

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "operations",
    label: "Operations",
    items: [
      { id: "projects", label: "Projects", icon: "Buildings", href: "/projects" },
      { id: "customers", label: "Customers", icon: "Users", href: "/customers" },
      { id: "mdpe", label: "MDPE", icon: "Path", href: "/mdpe" },
      { id: "complaints", label: "Complaints", icon: "Warning", href: "/complaints" },
      { id: "planning", label: "DPR / Planning", icon: "ClipboardText", href: "/planning" },
      { id: "map", label: "Map", icon: "MapTrifold", href: "/map" },
      // /reports itself is only a placeholder for now, so link straight to the working templates.
      { id: "reports", label: "Reports", icon: "FileText", href: "/reports/templates", allowedRoles: ["super_admin"] },
    ],
  },
  {
    id: "commercial",
    label: "Commercial",
    items: [
      { id: "inventory", label: "Inventory & Material", icon: "Package", href: "/inventory", allowedRoles: ["super_admin"] },
      { id: "billing", label: "Billing", icon: "Receipt", href: "/billing", allowedRoles: ["super_admin", "admin", "accounts"] },
      { id: "payments", label: "Payments & Expenses", icon: "CurrencyInr", href: "/payments", allowedRoles: ["super_admin", "admin", "accounts"] },
    ],
  },
  {
    id: "management",
    label: "Management",
    items: [
      { id: "staff", label: "Staff", icon: "UsersThree", href: "/staff", allowedRoles: ["super_admin"] },
      { id: "plumbers", label: "Plumbers & Labour", icon: "Wrench", href: "/plumbers", allowedRoles: ["super_admin"] },
      { id: "attendance", label: "Attendance", icon: "CalendarBlank", href: "/attendance" },
      { id: "activity", label: "Recent Activity", icon: "ClockCounterClockwise", href: "/activity" },
      { id: "users", label: "Users & Roles", icon: "UserGear", href: "/users", allowedRoles: ["super_admin"] },
      { id: "announcements", label: "Announcements", icon: "Megaphone", href: "/announcements", allowedRoles: ["super_admin"] },
      { id: "masters", label: "Masters", icon: "Database", href: "/masters", allowedRoles: ["super_admin"] },
      { id: "recycle-bin", label: "Recycle Bin", icon: "Trash", href: "/recycle-bin", allowedRoles: ["super_admin"] },
      {
        id: "dynamic-fields",
        label: "Dynamic Fields",
        icon: "SlidersHorizontal",
        href: "/dynamic-fields",
        allowedRoles: ["super_admin"],
      },
      { id: "settings", label: "Settings", icon: "Gear", href: "/settings", allowedRoles: ["super_admin"] },
    ],
  },
];

/** Pages outside the menu that are also only for super admins. */
const SUPER_ADMIN_PATHS = ["/projects/new", "/customers/import", "/payments/import", "/dashboard/ai-usage", "/dashboard/summary/stock-alerts", "/audit-logs"];

/** Can this role open the page? (The server refuses the data in any case; this keeps the page itself away.) */
export function canOpenPath(role: string, pathname: string) {
  if (role === "super_admin") return true;
  const within = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  if (SUPER_ADMIN_PATHS.some(within)) return false;
  const item = [...NAV_ITEMS, ...NAV_GROUPS.flatMap((group) => group.items)].find((entry) => within(entry.href === "/reports/templates" ? "/reports" : entry.href));
  return !item?.allowedRoles || item.allowedRoles.some((allowed) => allowed === role);
}

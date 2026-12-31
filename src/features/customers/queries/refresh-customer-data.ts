import type { QueryClient } from "@tanstack/react-query";

/**
 * Everything that shows a customer's status or numbers. A change made on one screen reads all of
 * them again (the open ones now, the others when they are opened), so no page keeps the old status.
 */
const SHOWS_CUSTOMERS = [
  ["customers"], // the list, the customer, the approval panel
  ["customer"],
  ["activity"],
  ["dashboard"], // dashboard cards
  ["dashboard-stats"], // their lists
  ["work-progress"],
  ["projects"], // a project's Overview / Work / Planning tabs
  ["map"],
  ["client-billing"], // GI & Laying, GC & Laying
  ["report-template-data"],
  ["report-batch-customers"],
];

export function refreshCustomerData(queryClient: QueryClient) {
  for (const queryKey of SHOWS_CUSTOMERS) void queryClient.invalidateQueries({ queryKey });
}

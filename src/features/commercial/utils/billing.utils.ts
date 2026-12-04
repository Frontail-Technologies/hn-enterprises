import type { Bill } from "../types/bill.types";

/** Received: green once money came in. */
export function receivedClass(bill: Bill) {
  return bill.paidAmount > 0 ? "font-medium text-success-foreground" : "text-muted-foreground";
}

/** Pending: red when overdue, amber while waiting, plain when received in full or still a draft. */
export function pendingClass(bill: Bill) {
  if (bill.displayStatus === "Draft" || bill.isSettled) return "text-muted-foreground";
  return bill.displayStatus === "Overdue" ? "font-medium text-danger" : "font-medium text-warning-foreground";
}

export function getBillHref(bill: Bill, basePath = "/billing") {
  return `${basePath}/${bill.id}`;
}

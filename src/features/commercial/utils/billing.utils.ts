import type { Bill } from "../types/bill.types";

export function getBillHref(bill: Bill, basePath = "/billing") {
  return `${basePath}/${bill.id}`;
}

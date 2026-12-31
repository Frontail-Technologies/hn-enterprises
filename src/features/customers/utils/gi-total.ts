/**
 * TOTAL GI PIPE 1/2" is a typed field, next to the lengths it is made of (TF to regulator + inlet +
 * outlet). The server has the same rules for Client Billing (customer-gi-total.ts).
 */
type Gi = Record<string, unknown>;
const PARTS = ["tfToRegulator", "inlet", "outlet"];
/** The drawing counts inlet / outlet over every pipe size, so these can be inside the parts. */
const OTHER_SIZES = ["giPipeThreeQuarterInch", "giPipeOneInch", "giPipeOneAndHalfInch", "giPipeTwoInch"];

const blank = (value: unknown) => String(value ?? "").trim() === "";
const num = (value: unknown) => {
  const parsed = Number(String(value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : 0;
};
const round = (value: number) => Math.round(value * 100) / 100;
const add = (gi: Gi, keys: string[]) => round(keys.reduce((total, key) => total + num(gi[key]), 0));
const same = (a: number, b: number) => Math.abs(a - b) < 0.011;

/** The 1/2" metres the parts give (less the other sizes); null when no part is filled. */
export function giHalfFromParts(gi: Gi): number | null {
  const left = round(add(gi, PARTS) - add(gi, OTHER_SIZES));
  return left > 0 ? left : null;
}

const agrees = (gi: Gi) => {
  const total = num(gi.totalGiPipeHalfInch);
  const parts = add(gi, PARTS);
  return same(total, parts) || same(total + add(gi, OTHER_SIZES), parts);
};

/** What the 1/2" total should be when it is typed, both inlet and outlet are, and they don't agree; else null. */
export function giTotalMismatch(gi: Gi): number | null {
  if (blank(gi.totalGiPipeHalfInch) || !num(gi.inlet) || !num(gi.outlet) || agrees(gi)) return null;
  return giHalfFromParts(gi);
}

/** The 1/2" metres to print: as typed, else from the parts. */
export const giHalfMetres = (gi: Gi) => (blank(gi.totalGiPipeHalfInch) ? (giHalfFromParts(gi) ?? 0) : num(gi.totalGiPipeHalfInch));

/**
 * An edit of the GI lengths: when TF, inlet or outlet changes, a total that was their sum (or was
 * blank) follows. A total typed as something else is kept; the page warns about it.
 */
export function withGiTotal<T extends object>(before: T, next: T): T {
  const was = before as Gi;
  const now = next as Gi;
  if (was.totalGiPipeHalfInch !== now.totalGiPipeHalfInch || PARTS.every((key) => was[key] === now[key])) return next;
  if (blank(was.totalGiPipeHalfInch)) {
    const total = giHalfFromParts(now);
    return total === null ? next : { ...next, totalGiPipeHalfInch: String(total) };
  }
  if (!add(was, PARTS) || !agrees(was)) return next;
  const total = round(num(was.totalGiPipeHalfInch) + add(now, PARTS) - add(was, PARTS));
  return { ...next, totalGiPipeHalfInch: total > 0 ? String(total) : "" };
}

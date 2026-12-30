/** Measured quantities (as text): the GI measurements, and the GC lengths, TF and civil work. */
export const GI_METRE_KEYS = [
  "tfToRegulator", "inlet", "outlet", "totalGiPipeHalfInch", "giPipeThreeQuarterInch", "giPipeOneInch", "giPipeOneAndHalfInch", "giPipeTwoInch",
  "commonRiserLength", "commonRiserPerHouse",
] as const;
export const GC_METRE_KEYS = ["fourMetresUnderGc", "fourMetresAboveGc", "tfHalfInch", "tfOneInch", "pcc", "rccNalaCrossing", "paverBlocks", "malua", "hardRock"] as const;

/** At most two decimals (Excel's sums come as 11.649999999999999); anything else stays as typed. */
export function twoDecimals<T>(value: T): T | string {
  if (typeof value !== "string" && typeof value !== "number") return value;
  if (!/\.\d{3,}|e-/i.test(String(value)) || !Number.isFinite(Number(value))) return value;
  return String(Math.round(Number(value) * 100) / 100);
}

/** A section with its lengths at two decimals. */
export function withTwoDecimals<T extends object>(section: T, keys: readonly string[]): T {
  const out = { ...section } as Record<string, unknown>;
  for (const key of keys) if (key in out) out[key] = twoDecimals(out[key]);
  return out as T;
}

import { STOCK_NAMES } from "../isometric/catalogue";

/**
 * A customer's fittings & accessories: a free list of stock-master materials by name
 * (`fittingsAccessories.materials`, e.g. { '1/2" GI TEE': "2" }). Records made before carry one
 * fixed field per fitting; those read as the matching material (same table as the backend's
 * customer-fittings.ts), and the old fields are still filled in for the screens that read them.
 */

export const LEGACY_FITTING_NAMES: Record<string, string> = {
  clampHalfInch: '1/2" GI CLAMP',
  clampThreeQuarterInch: '3/4" GI CLAMP',
  clampOneInch: '1" GI CLAMP',
  clamp3InchToHalfInch: 'HEIGHT CLAMP 1/2"x3"',
  heightClampHalfBy4Inch: 'HEIGHT CLAMP 1/2"x4"',
  heightClampHalfBy6Inch: 'HEIGHT CLAMP 1/2"x6"',
  elbowHalfInch: '1/2" GI ELBOW',
  elbowThreeQuarterInch: '3/4" GI ELBOW',
  elbowOneInch: '1" GI ELBOW',
  mfElbowHalfInch: '1/2" M/F ELBOW',
  mfElbowThreeQuarterInch: '3/4" M/F ELBOW',
  socketHalfInch: '1/2" GI COUPLING',
  socketThreeQuarterInch: '3/4" GI COUPLING',
  socketOneInch: '1" GI COUPLING',
  teeHalfInch: '1/2" GI TEE',
  teeThreeQuarterInch: '3/4" GI TEE',
  teeOneInch: '1" GI TEE',
  unionHalfInch: '1/2" UNION',
  unionThreeQuarterInch: '3/4" UNION',
  unionOneInch: '1" UNION',
  plugHalfInch: '1/2" PLUG',
  plugThreeQuarterInch: '3/4" PLUG',
  plugOneInch: '1" PLUG',
  nipple2Inch: 'GI NIPPLE 1/2"x2"',
  nipple3Inch: 'GI NIPPLE 1/2"x3"',
  nipple4Inch: 'GI NIPPLE 1/2"x4"',
  nippleThreeQuarterBy2Inch: 'GI NIPPLE 3/4"x2"',
  nippleThreeQuarterBy3Inch: 'GI NIPPLE 3/4"x3"',
  // The MASTER SHEET's "3/4''-3''" column is the 3/4" x 3" nipple.
  threeQuarterInchTo3Inch: 'GI NIPPLE 3/4"x3"',
  nippleThreeQuarterBy4Inch: 'GI NIPPLE 3/4"x4"',
  nippleThreeQuarterBy6Inch: 'GI NIPPLE 3/4"x6"',
  nippleOneBy2Inch: 'GI NIPPLE 1"x2"',
  nippleOneBy3Inch: 'GI NIPPLE 1"x3"',
  nippleOneBy4Inch: 'GI NIPPLE 1"x4"',
  nippleOneBy5Inch: 'GI NIPPLE 1"x5"',
  nippleOneHalfBy2Inch: 'GI NIPPLE 1.5"x2"',
  reducerElbowThreeQuarterToHalfInch: '3/4" - 1/2" REDUCER ELBOW',
  reducerElbowOneToHalfInch: '1" - 1/2" REDUCER ELBOW',
  reducerTeeThreeQuarterToHalfInch: '3/4" - 1/2" REDUCER TEE',
  reducerTeeThreeQuarterToOneInch: '3/4" X 1" REDUCER TEE',
  redTeeOneByHalfInch: '1X1/2" GI RED TEE',
  redTeeOneByThreeQuarterInch: '1X3/4" GI RED TEE',
  reducerCouplerThreeQuarterToHalfInch: '3/4" - 1/2" REDUCER COUPLER',
  reducerSocketOneToThreeQuarterInch: '1" - 3/4" REDUCER SOCKET',
  reducerSocketOneToHalfInch: '1" - 1/2" REDUCER SOCKET',
  reducerSocketOneHalfToThreeQuarterInch: 'REDUCER SOCKET 1.5"-3/4"',
  meterAdapterSet: "METER ADAPTER G 1.6 (SET)",
  meterClamp: "METER CLAMP",
  gutkaHalfInch: 'GUTKA 1/2"',
  gutkaThreeQuarterInch: 'GUTKA 3/4"',
  gutkaOneInch: 'GUTKA 1"',
  regulatorBushing: "REGULATOR BRASS BUSHING G 1.6",
  regulatorAdaptor: "REGULATOR ADAPTOR 2.5 G",
  rccGuard: "RCC GUARD",
};

/** Section keys that are not materials. */
export const FITTING_EXTRA_KEYS = ["fittingsOneAndHalfInchQuantity", "fittingsTwoInchQuantity", "extraGiAbove10Metres"] as const;

const text = (value: unknown) => (value === null || value === undefined ? "" : String(value).trim());
const round = (value: number) => String(Math.round(value * 1000) / 1000);
export const materialKey = (name: string) => name.replace(/\s+/g, "").toLowerCase();

/** The materials list (name -> qty) of a raw section: its own list, else read from the old fields. */
export function fittingMaterials(section: Record<string, unknown> | null | undefined): Record<string, string> {
  const own = section?.materials;
  if (own && typeof own === "object" && !Array.isArray(own)) {
    return Object.fromEntries(
      Object.entries(own as Record<string, unknown>)
        .map(([name, qty]) => [name, text(qty)] as const)
        .filter(([name, qty]) => name.trim() && qty),
    );
  }
  const out: Record<string, string> = {};
  for (const [key, name] of Object.entries(LEGACY_FITTING_NAMES)) {
    const qty = text(section?.[key]);
    // Blank and 0 are no fitting (older apps filled some fields with "0").
    if (!qty || Number(qty) === 0) continue;
    // Two old fields for one material (3/4" x 3" nipple) are the same count written twice: the larger.
    out[name] = out[name] && Number.isFinite(Number(qty)) && Number.isFinite(Number(out[name])) ? round(Math.max(Number(out[name]), Number(qty))) : out[name] || qty;
  }
  return out;
}

/** Qty of one material in a list (by name, case and spacing ignored), "" when none. */
export function materialQty(materials: Record<string, string>, name: string) {
  const key = materialKey(name);
  const found = Object.entries(materials).filter(([material]) => materialKey(material) === key);
  if (!found.length) return "";
  if (found.length === 1) return found[0][1];
  return round(found.reduce((sum, [, qty]) => sum + (Number(qty) || 0), 0));
}

/** The old fixed fields worked out from the list (for screens and exports that read them). */
export function legacyFittingFields(materials: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, name] of Object.entries(LEGACY_FITTING_NAMES)) out[key] = key === "threeQuarterInchTo3Inch" ? "" : materialQty(materials, name);
  return out;
}

const ORDER = new Map(STOCK_NAMES.map((item, index) => [materialKey(item.name), index]));
/** Issue-slip order (pipe, elbows, tees, reducers, ... ), anything else after it by name. */
export function sortMaterials<T extends { name: string }>(items: T[]) {
  return [...items].sort((a, b) => (ORDER.get(materialKey(a.name)) ?? 9999) - (ORDER.get(materialKey(b.name)) ?? 9999) || a.name.localeCompare(b.name));
}

/**
 * Stock materials that are not a fitting of this section: GI pipe (measured in GI measurements)
 * and the valves / regulators / warning plate (their own section).
 */
export function isFittingMaterial(name: string) {
  const upper = name.toUpperCase();
  if (/GI PIPE/.test(upper)) return false;
  if (/BALL VALVE|GAS TAP|ISOLATION VALVE|APPLIANCE VALVE|WARNING PLATE/.test(upper)) return false;
  if (/REGULATOR/.test(upper) && !/BUSHING|ADAPTOR|ADAPTER/.test(upper)) return false;
  if (upper === "METER") return false;
  return true;
}

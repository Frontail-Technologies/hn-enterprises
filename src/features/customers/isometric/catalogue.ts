/**
 * The material a drawing can use, as the client's material issue slip names it (HN Enterprise slip:
 * "1/2" GI TEE", "GI NIPPLE 3/4"x6"", "REGULATOR R 2.5G (H.P) 6KG-21MBAR"...). The same names go into
 * the drawing's material list, the customer's fields and the stock sheet.
 *
 * `kind` is how it is drawn on the sheet; `code` is stored on the drawing's item step (`variant`).
 */

import { MATERIAL_CODE, materialItem, registryMaterial } from "./drawing-registry";

export type IsometricPipeSize = "1/2" | "3/4" | "1";

export type CatalogueKind =
  | "valve"
  | "appliance"
  | "regulator"
  | "meter"
  | "socket"
  | "union"
  | "plug"
  | "clamp"
  | "nipple"
  | "fitting"
  | "gutka"
  | "rccGuard"
  | "accessory";

export type CatalogueItem = {
  code: string;
  kind: CatalogueKind;
  /** As the issue slip writes it. */
  name: string;
  /** Picker group. */
  /** Picker group: "Valves", "Regulator & meter", "Fittings", "Nipples", "Joint fittings", "Supports & guard", "Others", or one set on a material. */
  group: string;
  /** The pipe size it fits (picker shows the line's size first). */
  size?: IsometricPipeSize;
  /** The customer's field it counts into ("section.field"). */
  field?: string;
  /**
   * Joint fittings sit where pipes meet and take the place of the fitting the joint would get on
   * its own (an M/F elbow instead of a GI elbow, a reducer coupler instead of a reducer socket...).
   */
  replaces?: "elbow" | "tee" | "straight";
};

const F = "fittingsAccessories";
const V = "valvesRegulators";
const SIZES: [IsometricPipeSize, string, string][] = [
  ["1/2", '1/2"', "HalfInch"],
  ["3/4", '3/4"', "ThreeQuarterInch"],
  ["1", '1"', "OneInch"],
];

export const CATALOGUE: CatalogueItem[] = [
  // Valves
  ...SIZES.map(([size, label, key]): CatalogueItem => ({ code: `ballValve-${size}`, kind: "valve", name: `${label} BALL VALVE`, group: "Valves", size, field: `${V}.isolationValve${key}` })),
  { code: "gasTap-1/2", kind: "appliance", name: '1/2" GAS TAP (APPLIANCE VALVE)', group: "Valves", size: "1/2", field: `${V}.applianceValveHalfInch` },

  // Regulator & meter
  { code: "regR16LP", kind: "regulator", name: "REGULATOR R 1.6G (L.P)", group: "Regulator & meter", field: `${V}.regulator100MbarTo21Mbar` },
  { code: "regR25HP", kind: "regulator", name: "REGULATOR R 2.5G (H.P) 6KG-21MBAR", group: "Regulator & meter", field: `${V}.regulator6BarTo21Mbar` },
  { code: "regB10", kind: "regulator", name: "B 10 REGULATOR 6KG-100MBAR", group: "Regulator & meter", field: `${V}.regulator6BarTo100Mbar` },
  { code: "regB25", kind: "regulator", name: "B 25 REGULATOR 6KG-100MBAR", group: "Regulator & meter", field: `${V}.regulator6BarTo100Mbar` },
  { code: "meter", kind: "meter", name: "METER", group: "Regulator & meter" },
  { code: "regBushing", kind: "accessory", name: "REGULATOR BRASS BUSHING G 1.6", group: "Regulator & meter", field: `${F}.regulatorBushing` },
  { code: "regAdaptor", kind: "accessory", name: "REGULATOR ADAPTOR 2.5 G", group: "Regulator & meter", field: `${F}.regulatorAdaptor` },

  // Fittings on the pipe
  ...SIZES.map(([size, label, key]): CatalogueItem => ({ code: `coupling-${size}`, kind: "socket", name: `${label} GI COUPLING`, group: "Fittings", size, field: `${F}.socket${key}` })),
  ...SIZES.map(([size, label, key]): CatalogueItem => ({ code: `union-${size}`, kind: "union", name: `${label} UNION`, group: "Fittings", size, field: `${F}.union${key}` })),
  ...SIZES.map(([size, label, key]): CatalogueItem => ({ code: `plug-${size}`, kind: "plug", name: `${label} PLUG`, group: "Fittings", size, field: `${F}.plug${key}` })),
  ...SIZES.map(([size, label, key]): CatalogueItem => ({ code: `clamp-${size}`, kind: "clamp", name: `${label} GI CLAMP`, group: "Fittings", size, field: `${F}.clamp${key}` })),
  { code: "heightClamp-3", kind: "clamp", name: 'HEIGHT CLAMP 1/2"x3"', group: "Fittings", size: "1/2", field: `${F}.clamp3InchToHalfInch` },
  { code: "heightClamp-4", kind: "clamp", name: 'HEIGHT CLAMP 1/2"x4"', group: "Fittings", size: "1/2", field: `${F}.heightClampHalfBy4Inch` },
  { code: "heightClamp-6", kind: "clamp", name: 'HEIGHT CLAMP 1/2"x6"', group: "Fittings", size: "1/2", field: `${F}.heightClampHalfBy6Inch` },

  // Nipples
  ...["2", "3", "4"].map((length): CatalogueItem => ({ code: `nipple-1/2x${length}`, kind: "nipple", name: `GI NIPPLE 1/2"x${length}"`, group: "Nipples", size: "1/2", field: `${F}.nipple${length}Inch` })),
  ...["2", "3", "4", "6"].map((length): CatalogueItem => ({ code: `nipple-3/4x${length}`, kind: "nipple", name: `GI NIPPLE 3/4"x${length}"`, group: "Nipples", size: "3/4", field: `${F}.nippleThreeQuarterBy${length}Inch` })),
  ...["2", "3", "4", "5"].map((length): CatalogueItem => ({ code: `nipple-1x${length}`, kind: "nipple", name: `GI NIPPLE 1"x${length}"`, group: "Nipples", size: "1", field: `${F}.nippleOneBy${length}Inch` })),
  { code: "nipple-1.5x2", kind: "nipple", name: 'GI NIPPLE 1.5"x2"', group: "Nipples", field: `${F}.nippleOneHalfBy2Inch` },

  // Joint fittings (in place of the joint's own elbow / tee / socket)
  { code: "mfElbow-1/2", kind: "fitting", name: '1/2" M/F ELBOW', group: "Joint fittings", size: "1/2", field: `${F}.mfElbowHalfInch`, replaces: "elbow" },
  { code: "mfElbow-3/4", kind: "fitting", name: '3/4" M/F ELBOW', group: "Joint fittings", size: "3/4", field: `${F}.mfElbowThreeQuarterInch`, replaces: "elbow" },
  { code: "redElbow-3/4x1/2", kind: "fitting", name: '3/4" - 1/2" REDUCER ELBOW', group: "Joint fittings", size: "3/4", field: `${F}.reducerElbowThreeQuarterToHalfInch`, replaces: "elbow" },
  { code: "redTee-3/4x1/2", kind: "fitting", name: '3/4" - 1/2" REDUCER TEE', group: "Joint fittings", size: "3/4", field: `${F}.reducerTeeThreeQuarterToHalfInch`, replaces: "tee" },
  { code: "redTee-1x1/2", kind: "fitting", name: '1X1/2" GI RED TEE', group: "Joint fittings", size: "1", field: `${F}.redTeeOneByHalfInch`, replaces: "tee" },
  { code: "redTee-1x3/4", kind: "fitting", name: '1X3/4" GI RED TEE', group: "Joint fittings", size: "1", field: `${F}.redTeeOneByThreeQuarterInch`, replaces: "tee" },
  { code: "redCoupler-3/4x1/2", kind: "fitting", name: '3/4" - 1/2" REDUCER COUPLER', group: "Joint fittings", size: "3/4", field: `${F}.reducerCouplerThreeQuarterToHalfInch`, replaces: "straight" },
  { code: "redSocket-1.5x3/4", kind: "fitting", name: 'REDUCER SOCKET 1.5"-3/4"', group: "Joint fittings", size: "3/4", field: `${F}.reducerSocketOneHalfToThreeQuarterInch`, replaces: "straight" },
  // The 1" reducers (also counted by themselves where a 1" pipe meets a smaller one).
  { code: "redElbow-1x1/2", kind: "fitting", name: '1" - 1/2" REDUCER ELBOW', group: "Joint fittings", size: "1", field: `${F}.reducerElbowOneToHalfInch`, replaces: "elbow" },
  { code: "redElbow-1x3/4", kind: "fitting", name: '1" - 3/4" REDUCER ELBOW', group: "Joint fittings", size: "1", replaces: "elbow" },
  { code: "redSocket-1x1/2", kind: "fitting", name: '1" - 1/2" REDUCER SOCKET', group: "Joint fittings", size: "1", field: `${F}.reducerSocketOneToHalfInch`, replaces: "straight" },
  { code: "redSocket-1x3/4", kind: "fitting", name: '1" - 3/4" REDUCER SOCKET', group: "Joint fittings", size: "1", field: `${F}.reducerSocketOneToThreeQuarterInch`, replaces: "straight" },
  { code: "redTee-3/4x1", kind: "fitting", name: '3/4" X 1" REDUCER TEE', group: "Joint fittings", size: "3/4", field: `${F}.reducerTeeThreeQuarterToOneInch`, replaces: "tee" },

  // Supports & guard
  ...SIZES.map(([size, label, key]): CatalogueItem => ({ code: `gutka-${size}`, kind: "gutka", name: `GUTKA ${label}`, group: "Supports & guard", size, field: `${F}.gutka${key}` })),
  { code: "rccGuard", kind: "rccGuard", name: "RCC GUARD", group: "Supports & guard", field: `${F}.rccGuard` },
];

/** Prefix of a stock material put on the drawing from the picker's "Others" (not in the catalogue). */
export const STOCK_CODE = "stock:";
/** A stock material as a drawing item: a tagged accessory counted under its own name. */
export const stockItem = (name: string): CatalogueItem => ({ code: `${STOCK_CODE}${name}`, kind: "accessory", name, group: "Others" });

/** Name compared without case and spaces (as fittings.ts materialKey; not imported: fittings.ts imports this file). */
const materialKey = (name: string) => name.replace(/\s+/g, "").toLowerCase();

/** The customer field a slip item counts into (valves / regulators), by name. */
const FIELD_BY_NAME = new Map(CATALOGUE.map((item) => [materialKey(item.name), item.field]));

/**
 * The drawing item a step's code stands for: "m:<material id>" (a stock material: its drawing
 * settings, or a tagged accessory when it has none), "stock:<name>" (older "Others"), or a code of
 * the built-in catalogue (drawings made before materials carried their own drawing settings).
 */
export function catalogueItem(code: string | undefined): CatalogueItem | undefined {
  if (!code) return undefined;
  if (code.startsWith(MATERIAL_CODE)) {
    const row = registryMaterial(code);
    if (!row) return undefined;
    return materialItem(row, FIELD_BY_NAME) ?? { ...stockItem(row.name), code };
  }
  if (code.startsWith(STOCK_CODE)) return stockItem(code.slice(STOCK_CODE.length));
  return CATALOGUE.find((item) => item.code === code);
}

/** Letter on a small fitting's tag / a joint fitting's tag. */
export const KIND_LETTER: Partial<Record<CatalogueKind, string>> = { socket: "S", union: "U", plug: "P", clamp: "C", nipple: "N", gutka: "G", accessory: "X" };

/** Short tag for a joint fitting ("MF", "RE", "RT", "RC"). */
export function fittingTag(code: string | undefined) {
  if (!code) return "F";
  if (code.startsWith("mfElbow")) return "MF";
  if (code.startsWith("redElbow")) return "RE";
  if (code.startsWith("redTee")) return "RT";
  if (code.startsWith("redCoupler")) return "RC";
  if (code.startsWith("redSocket")) return "RS";
  return "F";
}

/**
 * The catalogue item an item step stands for. New steps carry the code; drawings made before the
 * catalogue carry their old kind + variant, read here as the matching slip item at the pipe's size.
 */
export function stepCatalogueItem(kind: string, variant: string | undefined, size: IsometricPipeSize): CatalogueItem | undefined {
  const byCode = catalogueItem(variant);
  if (byCode) return byCode;
  switch (kind) {
    case "valve":
      return catalogueItem(`ballValve-${size}`);
    case "appliance":
      return catalogueItem("gasTap-1/2");
    case "regulator":
      return catalogueItem(variant === "6to21" ? "regR25HP" : variant === "6to100" ? "regB10" : variant === "100to21" ? "regR16LP" : undefined);
    case "meter":
      return catalogueItem("meter");
    case "socket":
      return catalogueItem(`coupling-${size}`);
    case "union":
      return catalogueItem(`union-${size}`);
    case "plug":
      return catalogueItem(`plug-${size}`) ?? catalogueItem("plug-3/4");
    case "clamp":
      return variant === "h3" || variant === "h4" || variant === "h6" ? catalogueItem(`heightClamp-${variant.slice(1)}`) : catalogueItem(`clamp-${size}`);
    case "nipple":
      return catalogueItem(`nipple-${size}x${["2", "3", "4"].includes(variant ?? "") ? variant : "2"}`);
    default:
      return undefined;
  }
}

/** The stock master's category for a material of the drawing (by its slip name). */
export function stockCategoryOf(name: string) {
  if (/BALL VALVE|GAS TAP|REGULATOR/i.test(name)) return "Isolation Valves & Regulators";
  if (/METER (ADAPTER|CLAMP)/i.test(name)) return "Meters & Accessories";
  if (/WARNING PLATE|RCC GUARD|GUTKA/i.test(name)) return "Fittings & Accessories";
  return "GI Pipes & Fittings";
}

/** The stock master's unit for a drawing unit ("MTR" -> "Meter"); a meter adapter comes as a set. */
export function stockUnitOf(name: string, unit: "MTR" | "NOS" | string) {
  if (unit === "MTR") return "Meter";
  return /\(SET\)/i.test(name) ? "Set" : "Nos";
}

/**
 * Every material name a drawing can produce (the catalogue's items and what the joints and the
 * meter bring on their own), for putting them in the stock master. Not the meter itself (PBG's).
 */
export const STOCK_NAMES: { name: string; unit: "MTR" | "NOS" }[] = [
  ...SIZES.map(([, label]) => ({ name: `${label} GI PIPE`, unit: "MTR" as const })),
  ...SIZES.map(([, label]) => ({ name: `${label} GI ELBOW`, unit: "NOS" as const })),
  ...SIZES.map(([, label]) => ({ name: `${label} GI TEE`, unit: "NOS" as const })),
  ...['3/4" - 1/2" REDUCER COUPLER', '1" - 3/4" REDUCER SOCKET', '1" - 1/2" REDUCER SOCKET', '3/4" - 1/2" REDUCER ELBOW', '1" - 1/2" REDUCER ELBOW', '1" - 3/4" REDUCER ELBOW', '3/4" - 1/2" REDUCER TEE', '1X1/2" GI RED TEE', '1X3/4" GI RED TEE', '3/4" X 1" REDUCER TEE'].map(
    (name) => ({ name, unit: "NOS" as const }),
  ),
  { name: "METER ADAPTER G 1.6 (SET)", unit: "NOS" as const },
  { name: "METER CLAMP", unit: "NOS" as const },
  { name: "WARNING PLATE 3MM", unit: "NOS" as const },
  ...CATALOGUE.filter((item) => item.kind !== "meter").map((item) => ({ name: item.name, unit: "NOS" as const })),
].filter((item, index, all) => all.findIndex((other) => other.name === item.name) === index);

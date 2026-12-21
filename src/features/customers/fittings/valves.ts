import type { ValvesRegulators } from "../types/customer.types";

/**
 * Valves, regulators and the warning plate are stock materials like the fittings, but each counts
 * in a field of its own (`valvesRegulators.*`, read by the job card and the GI summary sheet). The
 * customer form shows them in one "GI material" list with the fittings: a material is a valve when
 * its name says so, and its qty goes to that field.
 */
export type ValveField = Exclude<keyof ValvesRegulators, "approvalStatus" | "approvalComments" | "completion"> & string;

const RULES: { field: ValveField; name: string; test: (upper: string) => boolean }[] = [
  { field: "isolationValveHalfInch", name: '1/2" BALL VALVE', test: (u) => /BALL VALVE|ISOLATION VALVE/.test(u) && /(^|[^\d/])1\/2"/.test(u) },
  { field: "isolationValveThreeQuarterInch", name: '3/4" BALL VALVE', test: (u) => /BALL VALVE|ISOLATION VALVE/.test(u) && /3\/4"/.test(u) },
  { field: "isolationValveOneAndHalfInch", name: '1.5" BALL VALVE', test: (u) => /BALL VALVE|ISOLATION VALVE/.test(u) && /1\.5"|1 1\/2"|1-1\/2"/.test(u) },
  { field: "isolationValveTwoInch", name: '2" BALL VALVE', test: (u) => /BALL VALVE|ISOLATION VALVE/.test(u) && /(^|[^\d./])2"/.test(u) },
  { field: "isolationValveOneInch", name: '1" BALL VALVE', test: (u) => /BALL VALVE|ISOLATION VALVE/.test(u) && /(^|[^\d./ -])1"/.test(u) },
  { field: "applianceValveHalfInch", name: '1/2" GAS TAP (APPLIANCE VALVE)', test: (u) => /GAS TAP|APPLIANCE VALVE/.test(u) },
  { field: "regulator6BarTo21Mbar", name: "REGULATOR R 2.5G (H.P) 6KG-21MBAR", test: (u) => /REGULATOR/.test(u) && /(6 ?KG|6 ?BAR).{0,3}21 ?MBAR|\(H\.?P\)/.test(u) },
  { field: "regulator6BarTo100Mbar", name: "B 10 REGULATOR 6KG-100MBAR", test: (u) => /REGULATOR/.test(u) && /(6 ?KG|6 ?BAR).{0,3}100 ?MBAR/.test(u) },
  { field: "regulator100MbarTo21Mbar", name: "REGULATOR R 1.6G (L.P)", test: (u) => /REGULATOR/.test(u) && /100 ?MBAR.{0,3}21 ?MBAR|\(L\.?P\)/.test(u) },
  { field: "warningPlate", name: "WARNING PLATE 3MM", test: (u) => /WARNING PLATE/.test(u) },
];

export const VALVE_FIELDS = RULES.map((rule) => rule.field);

/** The valves field a material counts in (not for MDPE valves, regulator bushings / adaptors). */
export function valveFieldOf(name: string): ValveField | undefined {
  const upper = name.toUpperCase();
  if (/MDPE|BUSHING|ADAPTOR|ADAPTER/.test(upper)) return undefined;
  return RULES.find((rule) => rule.test(upper))?.field;
}

/** A valve field's qty as a number string: the app's yes / no ("true" = 1), counts as typed. */
export function valveQty(value: unknown) {
  const text = String(value ?? "").trim();
  if (!text || /^(false|no|0)$/i.test(text)) return "";
  if (/^(true|yes)$/i.test(text)) return "1";
  return text;
}

/** The valves as material rows: each filled field under its stock name (else the usual one). */
export function valvesAsMaterials(valves: Partial<ValvesRegulators> | undefined, stockNames: string[]) {
  const rows: Record<string, string> = {};
  for (const rule of RULES) {
    const qty = valveQty(valves?.[rule.field]);
    if (!qty) continue;
    const name = stockNames.find((stock) => valveFieldOf(stock) === rule.field) ?? rule.name;
    rows[name] = qty;
  }
  return rows;
}

/** One material list split back: the valves' fields (every one set, "" when not in the list) and the other materials. */
export function splitValves(materials: Record<string, string>) {
  const valves = Object.fromEntries(VALVE_FIELDS.map((field) => [field, ""])) as Record<ValveField, string>;
  const rest: Record<string, string> = {};
  for (const [name, qty] of Object.entries(materials)) {
    const field = valveFieldOf(name);
    if (field) valves[field] = String((Number(valves[field]) || 0) + (Number(qty) || 0) || qty);
    else rest[name] = qty;
  }
  return { valves, rest };
}

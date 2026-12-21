import type { CustomField } from "@/features/dynamic-fields/types";
import type {
  FittingsAccessories,
  GiMeasurements,
  MdpeFittings,
  ValvesRegulators,
} from "../types/customer.types";

export type FieldDefinition<T> = {
  key: keyof T;
  label: string;
  input?: "text" | "number" | "date" | "textarea" | "select" | "boolean" | "meter";
  options?: readonly string[];
  readOnly?: boolean;
  digits?: number;
  /** Shown in an empty select (default "Select <label>"). */
  placeholder?: string;
};

export const giMeasurementFields: FieldDefinition<GiMeasurements>[] = [
  // GI pipe in metres, as on the job card: TF to regulator, inlet, outlet; 1/2" total (blank: their sum); bigger sizes.
  { key: "tfToRegulator", label: "TF TO REGULATOR", input: "number" },
  { key: "inlet", label: "INLET", input: "number" },
  { key: "outlet", label: "OUTLET", input: "number" },
  { key: "totalGiPipeHalfInch", label: 'TOTAL GI PIPE 1/2"', input: "number" },
  { key: "giPipeThreeQuarterInch", label: 'GI PIPE 3/4"', input: "number" },
  { key: "giPipeOneInch", label: 'GI PIPE 1"', input: "number" },
  { key: "giPipeOneAndHalfInch", label: 'GI PIPE 1.5"', input: "number" },
  { key: "giPipeTwoInch", label: 'GI PIPE 2"', input: "number" },
  // Common riser (one riser for several houses).
  { key: "commonRiserLength", label: "COMMON RISER LENGTH (REGULATOR OUTLET TO LAST POINT)", input: "number" },
  { key: "commonRiserHouses", label: "HOUSES ON COMMON RISER", input: "number" },
  { key: "commonRiserPerHouse", label: "COMMON RISER LENGTH PER HOUSE", input: "number" },
  // GI testing: the date, then each reading's time and pressure side by side.
  { key: "giTestingDate", label: "GI TESTING DATE", input: "date" },
  { key: "giTestTime1", label: "TEST 1 - TIME", input: "text" },
  { key: "giTestPressure1", label: "TEST 1 - PRESSURE", input: "text" },
  { key: "giTestTime2", label: "TEST 2 - TIME", input: "text" },
  { key: "giTestPressure2", label: "TEST 2 - PRESSURE", input: "text" },
  { key: "giTestTime3", label: "TEST 3 - TIME", input: "text" },
  { key: "giTestPressure3", label: "TEST 3 - PRESSURE", input: "text" },
  { key: "giTestTime4", label: "TEST 4 - TIME", input: "text" },
  { key: "giTestPressure4", label: "TEST 4 - PRESSURE", input: "text" },
];

export const isolationValveFields: FieldDefinition<ValvesRegulators>[] = [
  {
    key: "isolationValveHalfInch",
    label: "Isolation Valve 1/2 inch",
    input: "number",
  },
  {
    key: "isolationValveThreeQuarterInch",
    label: "Isolation Valve 3/4 inch",
    input: "number",
  },
  {
    key: "isolationValveOneInch",
    label: "Isolation Valve 1 inch",
    input: "number",
  },
  {
    key: "isolationValveOneAndHalfInch",
    label: "Isolation Valve 1.5 inch",
    input: "number",
  },
  {
    key: "isolationValveTwoInch",
    label: "Isolation Valve 2 inch",
    input: "number",
  },
  {
    key: "applianceValveHalfInch",
    label: "Appliance Valve 1/2 inch",
    input: "number",
  },
  {
    key: "regulator6BarTo100Mbar",
    label: "Regulator 6 Bar-100 mBar",
    input: "number",
  },
  {
    key: "regulator6BarTo21Mbar",
    label: "Regulator 6 Bar-21 mBar",
    input: "number",
  },
  {
    key: "regulator100MbarTo21Mbar",
    label: "Regulator 100 mBar-21 mBar",
    input: "number",
  },
  { key: "warningPlate", label: "Warning Plate", input: "number" },
];

/**
 * The fittings section's own fields. The fittings themselves are a list of stock materials
 * (`fittingsAccessories.materials`, FittingsMaterialsEditor), not fixed fields.
 */
export const fittingAccessoryFields: FieldDefinition<Omit<FittingsAccessories, "materials">>[] = [
  {
    key: "fittingsOneAndHalfInchQuantity",
    label: "1.5 inch Fittings Quantity",
    input: "number",
  },
  {
    key: "fittingsTwoInchQuantity",
    label: "2 inch Fittings Quantity",
    input: "number",
  },
  {
    key: "extraGiAbove10Metres",
    label: "Extra GI Above 10 Metres",
    input: "number",
  },
];

export const mdpeFittingFields: FieldDefinition<MdpeFittings>[] = [
  { key: "saddle90To32Mm", label: "Saddle 90-32 mm", input: "number" },
  { key: "saddle90Mm", label: "90 mm Saddle", input: "number" },
  { key: "saddle63To32Mm", label: "Saddle 63-32 mm", input: "number" },
  { key: "saddle32To20Mm", label: "Saddle 32-20 mm", input: "number" },
  { key: "tee90Mm", label: "90 mm Tee", input: "number" },
  { key: "tee32Mm", label: "Tee 32 mm", input: "number" },
  { key: "tee20Mm", label: "Tee 20 mm", input: "number" },
  {
    key: "reducerCoupler90To63Mm",
    label: "90-63 mm Reducer Coupler",
    input: "number",
  },
  {
    key: "reducerCoupler63To32Mm",
    label: "Reducer Coupler 63-32 mm",
    input: "number",
  },
  {
    key: "reducerCoupler32To20Mm",
    label: "Reducer Coupler 32-20 mm",
    input: "number",
  },
  { key: "coupler90Mm", label: "90 mm Coupler", input: "number" },
  { key: "coupler32Mm", label: "Coupler 32 mm", input: "number" },
  { key: "coupler20Mm", label: "Coupler 20 mm", input: "number" },
  { key: "endCap90Mm", label: "90 mm End Cap", input: "number" },
];

/**
 * The single conversion path from a dynamic `CustomField[]` definition to the
 * editable `FieldDefinition<Record<string, string | boolean>>[]` shape consumed
 * by the shared field renderer. Used by the customer form's per-group custom
 * field tabs; the read-only detail projection uses its own display-formatting
 * contract (`formatDynamicFieldValue`) and is intentionally not unified here.
 */
export function customFieldsToFieldDefinitions(
  fields: CustomField[],
  options: { isAdmin: boolean },
): FieldDefinition<Record<string, string | boolean>>[] {
  return fields.map((field) => ({
    key: field.key,
    label: field.label,
    input:
      field.valueType === "Text"
        ? "text"
        : field.valueType === "Number"
          ? "number"
          : field.valueType === "Date"
            ? "date"
            : field.valueType === "Dropdown"
              ? "select"
              : "text",
    options: field.valueType === "Dropdown" ? field.dropdownOptions : undefined,
    readOnly: !options.isAdmin && field.supervisorAccess === "Supervisor Can View",
  }));
}

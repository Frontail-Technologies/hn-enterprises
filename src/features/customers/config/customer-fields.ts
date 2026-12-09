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
};

export const giMeasurementFields: FieldDefinition<GiMeasurements>[] = [
  { key: "tfToRegulator", label: "TF to Regulator", input: "number" },
  { key: "inlet", label: "Inlet", input: "number" },
  { key: "outlet", label: "Outlet", input: "number" },
  {
    key: "totalGiPipeHalfInch",
    label: "Total GI Pipe 1/2 inch",
    input: "number",
  },
  { key: "giPipeThreeQuarterInch", label: "GI Pipe 3/4 inch", input: "number" },
  { key: "giPipeOneInch", label: "GI Pipe 1 inch", input: "number" },
  {
    key: "giPipeOneAndHalfInch",
    label: "1.5 inch GI Pipe Measurement",
    input: "number",
  },
  {
    key: "giPipeTwoInch",
    label: "2 inch GI Pipe Measurement",
    input: "number",
  },
  { key: "giTestingDate", label: "GI Testing Date", input: "date" },
  { key: "giTestTime1", label: "Test 1 - Time", input: "text" },
  { key: "giTestPressure1", label: "Test 1 - Pressure", input: "text" },
  { key: "giTestTime2", label: "Test 2 - Time", input: "text" },
  { key: "giTestPressure2", label: "Test 2 - Pressure", input: "text" },
  { key: "giTestTime3", label: "Test 3 - Time", input: "text" },
  { key: "giTestPressure3", label: "Test 3 - Pressure", input: "text" },
  { key: "giTestTime4", label: "Test 4 - Time", input: "text" },
  { key: "giTestPressure4", label: "Test 4 - Pressure", input: "text" },
  { key: "commonRiserLength", label: "Common Riser Length (regulator outlet to last point)", input: "number" },
  { key: "commonRiserHouses", label: "Houses on Common Riser", input: "number" },
  { key: "commonRiserPerHouse", label: "Common Riser Length per House", input: "number" },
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

export const fittingAccessoryFields: FieldDefinition<FittingsAccessories>[] = [
  { key: "clampHalfInch", label: "Clamp 1/2 inch", input: "number" },
  {
    key: "clamp3InchToHalfInch",
    label: "Clamp 3 inch-1/2 inch",
    input: "number",
  },
  { key: "elbowHalfInch", label: "Elbow 1/2 inch", input: "number" },
  { key: "mfElbowHalfInch", label: 'M/F Elbow 1/2 inch', input: "number" },
  { key: "socketHalfInch", label: "Socket 1/2 inch", input: "number" },
  { key: "teeHalfInch", label: "Tee 1/2 inch", input: "number" },
  { key: "nipple2Inch", label: 'Nipple 2 inch', input: "number" },
  { key: "nipple3Inch", label: 'Nipple 3 inch', input: "number" },
  { key: "nipple4Inch", label: 'Nipple 4 inch', input: "number" },
  {
    key: "reducerElbowThreeQuarterToHalfInch",
    label: "Reducer Elbow 3/4 inch-1/2 inch",
    input: "number",
  },
  { key: "threeQuarterInchTo3Inch", label: "3/4 inch-3 inch", input: "number" },
  { key: "unionHalfInch", label: "Union 1/2 inch", input: "number" },
  { key: "plugHalfInch", label: "Plug 1/2 inch", input: "number" },
  { key: "elbowThreeQuarterInch", label: "Elbow 3/4 inch", input: "number" },
  { key: "elbowOneInch", label: "Elbow 1 inch", input: "number" },
  { key: "teeThreeQuarterInch", label: "Equal Tee 3/4 inch", input: "number" },
  { key: "teeOneInch", label: "Equal Tee 1 inch", input: "number" },
  { key: "socketThreeQuarterInch", label: "Socket 3/4 inch", input: "number" },
  { key: "socketOneInch", label: "Socket 1 inch", input: "number" },
  { key: "plugThreeQuarterInch", label: "Plug 3/4 inch", input: "number" },
  { key: "plugOneInch", label: "Plug 1 inch", input: "number" },
  { key: "clampThreeQuarterInch", label: "Clamp 3/4 inch", input: "number" },
  { key: "clampOneInch", label: "Clamp 1 inch", input: "number" },
  { key: "heightClampHalfBy4Inch", label: "Height Clamp 1/2 x 4 inch", input: "number" },
  { key: "heightClampHalfBy6Inch", label: "Height Clamp 1/2 x 6 inch", input: "number" },
  { key: "meterAdapterSet", label: "Meter Adapter Set 3/4 x 1/2 inch", input: "number" },
  { key: "unionThreeQuarterInch", label: "Union 3/4 inch", input: "number" },
  { key: "unionOneInch", label: "Union 1 inch", input: "number" },
  { key: "nippleThreeQuarterBy2Inch", label: 'Nipple 3/4 x 2 inch', input: "number" },
  { key: "nippleThreeQuarterBy3Inch", label: 'Nipple 3/4 x 3 inch', input: "number" },
  { key: "nippleThreeQuarterBy4Inch", label: 'Nipple 3/4 x 4 inch', input: "number" },
  { key: "nippleOneBy2Inch", label: 'Nipple 1 x 2 inch', input: "number" },
  { key: "nippleOneBy3Inch", label: 'Nipple 1 x 3 inch', input: "number" },
  { key: "nippleOneBy4Inch", label: 'Nipple 1 x 4 inch', input: "number" },
  { key: "reducerElbowOneToHalfInch", label: "Reducer Elbow 1 inch-1/2 inch", input: "number" },
  { key: "reducerTeeThreeQuarterToOneInch", label: "Reducer Tee 3/4 inch-1 inch", input: "number" },
  { key: "reducerTeeThreeQuarterToHalfInch", label: "Reducer Tee 3/4 inch-1/2 inch", input: "number" },
  { key: "reducerSocketOneToThreeQuarterInch", label: 'Reducer Socket 1 inch-3/4 inch', input: "number" },
  { key: "reducerSocketOneToHalfInch", label: 'Reducer Socket 1 inch-1/2 inch', input: "number" },
  { key: "meterClamp", label: "Meter Clamp", input: "number" },
  { key: "nippleThreeQuarterBy6Inch", label: 'Nipple 3/4" x 6"', input: "number" },
  { key: "nippleOneBy5Inch", label: 'Nipple 1" x 5"', input: "number" },
  { key: "nippleOneHalfBy2Inch", label: 'Nipple 1.5" x 2"', input: "number" },
  { key: "mfElbowThreeQuarterInch", label: 'M/F Elbow 3/4"', input: "number" },
  { key: "reducerCouplerThreeQuarterToHalfInch", label: 'Reducer Coupler 3/4"-1/2"', input: "number" },
  { key: "redTeeOneByHalfInch", label: 'GI Red Tee 1" x 1/2"', input: "number" },
  { key: "redTeeOneByThreeQuarterInch", label: 'GI Red Tee 1" x 3/4"', input: "number" },
  { key: "reducerSocketOneHalfToThreeQuarterInch", label: 'Reducer Socket 1.5"-3/4"', input: "number" },
  { key: "gutkaHalfInch", label: 'Gutka 1/2"', input: "number" },
  { key: "gutkaThreeQuarterInch", label: 'Gutka 3/4"', input: "number" },
  { key: "gutkaOneInch", label: 'Gutka 1"', input: "number" },
  { key: "regulatorBushing", label: "Regulator Brass Bushing G1.6", input: "number" },
  { key: "regulatorAdaptor", label: "Regulator Adaptor 2.5G", input: "number" },
  { key: "rccGuard", label: "RCC Guard", input: "number" },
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

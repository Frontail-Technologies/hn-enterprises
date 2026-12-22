/**
 * Furthest work stage of a customer (sent by the server as `stage`), in work
 * order, with the colour used for its row and the legend. Same colours as the
 * mobile app.
 */
export type CustomerStage = "not_started" | "survey" | "gi" | "gc" | "commissioned" | "converted";

export const CUSTOMER_STAGES: { key: CustomerStage; label: string; color: string }[] = [
  { key: "not_started", label: "Not started", color: "#94A3B8" },
  { key: "survey", label: "Survey", color: "#0EA5E9" },
  { key: "gi", label: "GI", color: "#8B5CF6" },
  { key: "gc", label: "GC / Laying", color: "#2563EB" },
  { key: "commissioned", label: "Commissioned", color: "#F59E0B" },
  { key: "converted", label: "Converted", color: "#16A34A" },
];

const BY_KEY = new Map(CUSTOMER_STAGES.map((stage) => [stage.key, stage]));

export function customerStage(key: string | null | undefined) {
  // "billed" (bills marked on the customer before) shows as converted.
  return BY_KEY.get((key === "billed" ? "converted" : (key ?? "")) as CustomerStage);
}

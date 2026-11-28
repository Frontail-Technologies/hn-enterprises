/** A customer with a saved location, and the stages they have completed. */
export type CustomerMapPoint = {
  id: string;
  name: string;
  bpNo: string;
  projectId: string | null;
  projectName: string;
  lat: number;
  lng: number;
  /** Stage keys completed (see MAP_STAGES). */
  done: string[];
};

/** Work stages in work order (same keys and names as the dashboard figures). */
export const MAP_STAGES: { key: string; label: string }[] = [
  { key: "survey-done", label: "Survey" },
  { key: "gi-done", label: "GI" },
  { key: "gc-done", label: "GC" },
  { key: "laying-done", label: "Laying" },
  { key: "flushing-testing-done", label: "Flushing / Testing" },
  { key: "valve-chamber-done", label: "Valve Chamber" },
  { key: "pre-commissioning-done", label: "Pre Commissioning" },
  { key: "commissioning", label: "Commissioning" },
  { key: "conversion-done", label: "Conversion" },
  { key: "connection-done", label: "Connection" },
  { key: "pole-marker-done", label: "Pole Marker" },
  { key: "route-marker-done", label: "Route Marker" },
  { key: "site-expenses-done", label: "Site Expenses" },
  { key: "jmr-done", label: "JMR" },
  { key: "gi-bill-done", label: "GI Bill" },
  { key: "gc-bill-done", label: "GC Bill" },
  { key: "conversion-bill-done", label: "Conversion Bill" },
];

/**
 * Pin look: every customer in orange when no stage is chosen; with a stage
 * chosen, green = that stage done, grey = still pending.
 */
export type PinKind = "customer" | "done" | "pending";

export const PIN_STYLE: Record<PinKind, { label: string; color: string }> = {
  customer: { label: "Customer", color: "#f97316" },
  done: { label: "Done", color: "#16a34a" },
  pending: { label: "Pending", color: "#94a3b8" },
};

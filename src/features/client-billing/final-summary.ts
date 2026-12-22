import { lineLocation } from "./line-location";
import { rowsOf, type ApiShot } from "./MdpeLayingPanel";
import { markerCounts } from "./shot-markers";
import type { ProjectMarker } from "./types";
import { markCounts } from "@/features/mdpe/map/marks";
import type { MarkerKey, SorItem } from "./types";

/**
 * The client's FINAL MEASUREMENT SUMMARY for a period: one row per size (its lines named together), the metres laid and tested /
 * commissioned (the LAYING / COMMISNING sheets), restoration PCC, and the markers, valve chambers and
 * PE valves marked on those shots; each column headed by the SOR stage it is paid under.
 */

export type FinalColumn = {
  key: string;
  /** Top heading (32mm, Restoration PCC, MARKER, VALVE CHAMBER, PE VALVE). */
  group: string;
  /** Bottom heading (LAYING, POLE MARKER, 1000x1000 TYPE - I...). */
  label: string;
  /** The SOR stage it's paid under ("SOR 1.1C-75%"), from the schedule of rates. */
  sor: string;
  /** Measure key of the schedule of rates (pe32.laying, marker.poleMarker...). */
  measure: string;
  kind: "pipe" | "item";
};

export type FinalRow = { id: string; location: string; reportNo: string; size: string; values: Record<string, number> };

const MARKER_COLUMNS: { key: MarkerKey; group: string; label: string }[] = [
  { key: "poleMarker", group: "MARKER", label: "POLE MARKER" },
  { key: "routeMarker", group: "MARKER", label: "ROUTE MARKER" },
  { key: "chamber1000", group: "VALVE CHAMBER", label: "1000x1000 TYPE - I" },
  { key: "chamber600", group: "VALVE CHAMBER", label: "600x600 TYPE-II" },
  { key: "valve32", group: "PE VALVE", label: "32MM" },
  { key: "valve63", group: "PE VALVE", label: "63MM" },
  { key: "valve90", group: "PE VALVE", label: "90MM" },
  { key: "valve125", group: "PE VALVE", label: "125MM" },
];

/** "c)" under "1.1" -> "1.1C"; "ii)" under "1.6" -> "1.6-II)". */
function sorCode(section: string, code: string) {
  const bare = code.replace(/[).\s]/g, "");
  if (/^\d+(\.\d+)*$/.test(bare)) return bare;
  if (/^[ivx]+$/i.test(bare)) return `${section}-${bare.toUpperCase()})`;
  return `${section}${bare.toUpperCase()}`;
}

/**
 * Measure key -> "SOR 1.1C-15%": the item it's paid under and the share of the rate it earns there (all
 * its stages together, e.g. testing 5 % + pre-commissioning 10 % = 15 %; markers 50 % + 40 % = 90 %).
 */
export function sorLabels(sor: SorItem[]) {
  const found: Record<string, { code: string; percent: number }> = {};
  let section = "";
  for (const item of sor) {
    const code = item.code.trim();
    if (/^\d+(\.\d+)*$/.test(code)) section = code;
    const here: Record<string, number> = {};
    for (const breakup of item.breakups ?? []) if (breakup.measure) here[breakup.measure] = (here[breakup.measure] ?? 0) + breakup.percent;
    for (const [measure, percent] of Object.entries(here)) if (!found[measure]) found[measure] = { code: sorCode(section, code), percent };
  }
  return Object.fromEntries(Object.entries(found).map(([measure, { code, percent }]) => [measure, `SOR ${code}-${Math.round(percent * 100)}%`]));
}

const inPeriod = (date: string, from: string, to: string) => Boolean(date) && (!from || date >= from) && (!to || date <= to);

export function buildFinalSummary(shots: ApiShot[], sor: SorItem[], from: string, to: string, marks: ProjectMarker[] = []) {
  const labels = sorLabels(sor);
  const rows = new Map<string, FinalRow & { reports: string[]; lines: string[] }>();
  const sizes = new Set<string>();
  for (const shot of shots) {
    const size = shot.pipeSize || shot.linePipeSize || "";
    if (!size) continue;
    // One row per size, as the client's sheet (the lines of that size named together).
    const key = size;
    const row = rows.get(key) ?? { id: key, location: "", reportNo: "", size, values: {}, reports: [], lines: [] as string[] };
    const add = (column: string, value: number) => (row.values[column] = (row.values[column] ?? 0) + value);
    let used = false;
    for (const item of rowsOf(shot)) {
      if (!inPeriod(item.date, from, to)) continue;
      used = true;
      add(`pe${size}.${item.stage}`, item.openCut + item.hdd);
      if (item.stage === "laying") {
        add("restoration.pcc", item.pcc);
        if (item.reportNo) row.reports.push(item.reportNo);
      }
    }
    if (!used) continue;
    const name = lineLocation(shot.lineName, shot.lineArea);
    if (!row.lines.includes(name)) row.lines.push(name);
    row.location = row.lines.join(" / ");
    sizes.add(size);
    rows.set(key, row);
  }
  // Markers, chambers and valves: the Network Map's marks dated in the period, in the row of their
  // line's size (a mark off the lines: a valve in its own size's row, else the first row).
  const lineSize = new Map(shots.map((shot) => [shot.lineId, shot.linePipeSize || shot.pipeSize || ""]));
  for (const mark of marks) {
    if (!inPeriod((mark.date ?? "").slice(0, 10), from, to)) continue;
    const counts = { ...markerCounts([], ""), ...(mark.kind === "marker" ? mark.counts : markCounts(mark.kind, mark.size)) } as Record<string, number>;
    const ordered = [...rows.values()].sort((a, b) => Number(a.size) - Number(b.size));
    const row = rows.get((mark.lineId && lineSize.get(mark.lineId)) || "") ?? (mark.kind === "valve" ? rows.get(mark.size ?? "") : undefined) ?? ordered[0];
    if (!row) continue;
    for (const { key: marker } of MARKER_COLUMNS) if (counts[marker]) row.values[`marker.${marker}`] = (row.values[`marker.${marker}`] ?? 0) + counts[marker];
  }
  const sizeList = ["32", "63", "90", "125", "20"].filter((size) => sizes.has(size) || ["32", "63", "90"].includes(size));
  const columns: FinalColumn[] = [
    ...sizeList.flatMap((size) => [
      { key: `pe${size}.laying`, group: `${size}mm`, label: "LAYING", measure: `pe${size}.laying`, sor: labels[`pe${size}.laying`] ?? "", kind: "pipe" as const },
      { key: `pe${size}.commissioning`, group: `${size}mm`, label: "TESTING,COMMISNING", measure: `pe${size}.commissioning`, sor: labels[`pe${size}.commissioning`] ?? "", kind: "pipe" as const },
    ]),
    { key: "restoration.pcc", group: "Restoration PCC", label: "Restoration PCC", measure: "restoration.pcc", sor: labels["restoration.pcc"] ?? "", kind: "pipe" },
    ...MARKER_COLUMNS.filter(({ key }) => key !== "valve125" || [...rows.values()].some((row) => row.values["marker.valve125"])).map(({ key, group, label }) => ({
      key: `marker.${key}`,
      group,
      label,
      measure: `marker.${key}`,
      sor: labels[`marker.${key}`] ?? "",
      kind: "item" as const,
    })),
  ];
  const list = [...rows.values()]
    .map(({ reports, lines, ...row }) => {
      void lines; // shown joined in `location`
      const sorted = [...new Set(reports)].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      return { ...row, reportNo: sorted.length > 1 ? `${sorted[0]}-${sorted.at(-1)}` : (sorted[0] ?? "") };
    })
    .sort((a, b) => Number(a.size) - Number(b.size) || a.location.localeCompare(b.location));
  return { columns, rows: list };
}

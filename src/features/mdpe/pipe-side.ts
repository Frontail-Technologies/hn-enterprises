import { pbgPages, profileRows } from "./hdd";
import type { HddLandmark, HddRod, HddShotPlan } from "./types";

/**
 * Which edge of the road the pipe runs along (Left: above the road on the PBG sheet, Right: below).
 *
 * New shots (`plan.pipeSideRule === "shorter"`): one side for the whole shot, the side whose
 * offsets have the shorter median (only one side with offsets: that side); "Pipe along" overrides
 * it; "Edge change at (m)" moves the pipe to the other edge from there.
 *
 * Older shots keep the rule they were drawn with: page by page, the side with the longer average
 * offset; with an edge change, the upper edge then the lower one.
 */
export type PipeSide = "left" | "right";
/** From `from` metres (from the entry pit) on, the pipe is along `side`. */
export type PipeSideSpan = { from: number; side: PipeSide };

type ShotLike = { plan: HddShotPlan; rods: HddRod[]; rodLengthMetres: string | number | null | undefined };

const other = (side: PipeSide): PipeSide => (side === "left" ? "right" : "left");
const sideOf = (side: PipeSide): HddLandmark["side"] => (side === "left" ? "above" : "below");

/** Offsets of one side as the sheet prints them (named landmarks, not side roads, above 0). */
function offsets(landmarks: HddLandmark[], side: HddLandmark["side"]) {
  return landmarks
    .filter((item) => item.side === side && item.kind !== "road" && item.label.trim())
    .map((item) => item.offsetMetres)
    .filter((value): value is number => value != null && Number.isFinite(value) && value > 0);
}

function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const mean = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);

export const usesShorterRule = (plan: HddShotPlan) => plan.pipeSideRule === "shorter";

export function crossAt(plan: HddShotPlan) {
  const cross = plan.crossAtMetres;
  return cross != null && Number.isFinite(cross) && cross > 0 ? cross : null;
}

/** Median offset of each side over the whole shot (null: no offsets on that side). */
export function sideMedians(plan: HddShotPlan) {
  return { left: median(offsets(plan.landmarks, sideOf("left"))), right: median(offsets(plan.landmarks, sideOf("right"))) };
}

/** The side with the shorter offsets; only one side with offsets: that side; none: left. */
export function shorterSide(plan: HddShotPlan): PipeSide {
  const { left, right } = sideMedians(plan);
  if (left == null) return right == null ? "left" : "right";
  if (right == null) return "left";
  return left <= right ? "left" : "right";
}

/** Both sides have offsets and their medians are less than 0.5 m apart. */
export function offsetsAlmostEqual(plan: HddShotPlan) {
  const { left, right } = sideMedians(plan);
  return left != null && right != null && Math.abs(left - right) < 0.5;
}

/** New rule: the side the pipe starts on. */
export const startSide = (plan: HddShotPlan): PipeSide => plan.pipeSide ?? shorterSide(plan);

/** Old rule: one page's side, the side with the longer average offset of the page's landmarks. */
export function oldRulePageSide(landmarks: HddLandmark[]): PipeSide {
  return mean(offsets(landmarks, "above")) >= mean(offsets(landmarks, "below")) ? "left" : "right";
}

/** The landmarks one PBG page shows: [from, to), the first page from 0, the last one on to the end. */
export function pageLandmarks(landmarks: HddLandmark[], page: { index: number; fromMetres: number; toMetres: number }, lastPage: boolean) {
  return landmarks.filter((item) => (page.index === 0 || item.atMetres >= page.fromMetres - 1e-6) && (lastPage || item.atMetres < page.toMetres - 1e-6));
}

/** Where the pipe runs along the road from the entry pit on, exactly as the PBG sheet draws it. */
export function pipeSides(shot: ShotLike): PipeSideSpan[] {
  const { plan } = shot;
  const cross = crossAt(plan);
  if (usesShorterRule(plan)) {
    const side = startSide(plan);
    return cross ? [{ from: 0, side }, { from: cross, side: other(side) }] : [{ from: 0, side }];
  }
  if (cross) return [{ from: 0, side: "left" }, { from: cross, side: "right" }];
  if (plan.pipeSide) return [{ from: 0, side: plan.pipeSide }];
  const rodLength = Number(shot.rodLengthMetres) || 3;
  const pages = pbgPages(profileRows(shot.rods, rodLength), rodLength);
  const spans: PipeSideSpan[] = [];
  pages.forEach((page, index) => {
    const side = oldRulePageSide(pageLandmarks(plan.landmarks, page, index === pages.length - 1));
    if (spans.at(-1)?.side !== side) spans.push({ from: index === 0 ? 0 : page.fromMetres, side });
  });
  return spans;
}

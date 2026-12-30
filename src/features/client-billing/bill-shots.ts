import { shotFigures, profileRows } from "@/features/mdpe/hdd";
import type { MdpePipeSize } from "@/features/mdpe/types";
import type { BillData, BillShot } from "./types";

/**
 * Which HDD shots an RA bill bills. They are ticked on the bill, not taken by date: the client's bills
 * hold work done outside their measurement period, and two bills can have the same period. A shot on
 * another submitted bill is never billed again.
 */

const toNumber = (value: unknown) => {
  const parsed = typeof value === "number" ? value : Number(String(value ?? "").replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};

/** HDD metres of a shot (typed drilling length, else where the last rod ends). */
export function shotHddMetres(shot: Pick<BillShot, "params" | "rods" | "rodLengthMetres">) {
  const typed = toNumber(shot.params?.drillingLength);
  if (typed > 0) return typed;
  return shotFigures(profileRows(shot.rods ?? [], toNumber(shot.rodLengthMetres) || 3)).drillingLength;
}

export const shotSizeOf = (shot: BillShot) => (shot.pipeSize || shot.linePipeSize || "") as MdpePipeSize | "";

/** Metres laid by a shot: an open cut shot is a trench, not a bore (its length is open cut, unless typed). */
export function shotLengths(shot: BillShot) {
  const typed = toNumber(shot.laying?.openCutMetres);
  return shot.params?.method === "open_cut" ? { openCut: typed || shotHddMetres(shot), hdd: 0 } : { openCut: typed, hdd: shotHddMetres(shot) };
}

/** Laying report no. order, as the client's sheets are (57 before 121); blank ones last, then by date. */
export function byReportNo(a: { reportNo: string; date: string }, b: { reportNo: string; date: string }) {
  return Number(!a.reportNo) - Number(!b.reportNo) || a.reportNo.localeCompare(b.reportNo, undefined, { numeric: true }) || a.date.localeCompare(b.date);
}

/** The shots that can go on the bill: on no other submitted bill. */
export const openShots = (data: Pick<BillData, "shots" | "billed">) => data.shots.filter((shot) => !data.billed?.[shot.id]);

/** The shots on the bill: the ticked ones, or (nothing ticked or unticked yet) the period's. */
export function chosenShots(data: Pick<BillData, "bill" | "shots" | "billed">): BillShot[] {
  const open = openShots(data);
  const ticked = data.bill.overrides?.shotIds;
  if (ticked) {
    const ids = new Set(ticked);
    return open.filter((shot) => ids.has(shot.id));
  }
  const from = data.bill.periodFrom.slice(0, 10);
  const to = data.bill.periodTo.slice(0, 10);
  return open.filter((shot) => shot.date && shot.date.slice(0, 10) >= from && shot.date.slice(0, 10) <= to);
}

const dayMs = 86_400_000;

/** What is missing or looks wrong on a shot for billing (no size / no length: nothing would be billed). */
export function shotProblems(shot: BillShot, bill: { periodFrom: string }, today = new Date()): string[] {
  const problems: string[] = [];
  const { openCut, hdd } = shotLengths(shot);
  if (!shotSizeOf(shot)) problems.push("No pipe size");
  if (!(openCut + hdd > 0)) problems.push("No length");
  if (!shot.laying?.reportNo?.trim()) problems.push("No laying report no.");
  const date = shot.date ? Date.parse(shot.date.slice(0, 10)) : NaN;
  if (Number.isNaN(date)) problems.push("No date");
  else if (date > today.getTime() + dayMs || date < Date.parse(bill.periodFrom.slice(0, 10)) - 365 * dayMs) problems.push("Check the date");
  // The client's AOM bills 32 mm testing on its open cut length only.
  if (shotSizeOf(shot) === "32" && hdd > 0) problems.push("32 mm HDD: testing isn't billed (only open cut is)");
  return problems;
}

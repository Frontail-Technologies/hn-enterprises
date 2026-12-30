import type { HddSheetShot } from "./HddSheet";
import type { HddShot } from "./types";

/** A saved shot as its sheet and its editor take it. */
export const toDraft = (shot: HddShot): HddSheetShot => ({
  shotNo: shot.shotNo,
  date: shot.date,
  pipeSize: shot.pipeSize,
  chainageFrom: shot.chainageFrom,
  chainageTo: shot.chainageTo,
  entryLat: shot.entryLat,
  entryLng: shot.entryLng,
  exitLat: shot.exitLat,
  exitLng: shot.exitLng,
  rodLengthMetres: shot.rodLengthMetres,
  rods: shot.rods,
  params: shot.params ?? {},
  plan: { ...shot.plan, landmarks: shot.plan?.landmarks ?? [] },
  sheet: shot.sheet ?? {},
  laying: shot.laying ?? {},
});

/** A shot's file name, for its PNG / PDF and in the line's export. */
export const shotFileName = (lineName: string | undefined, shotNo: string) => `HDD-${lineName ?? "line"}-shot-${shotNo}`.replace(/[^\w.-]+/g, "_");

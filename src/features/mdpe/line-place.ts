import type { MdpeLine } from "./types";

/**
 * Where a line is, for the sheets' site / location text: its road name and area ("SHIVA SHAKTI ROAD,
 * DOWNTOWN"). A name that already carries its area ("AROHI PATH,DOWNTOWN") is used as it is.
 */
export function linePlace(line: Pick<MdpeLine, "name" | "area"> | null | undefined, separator = ", ") {
  const road = String(line?.name ?? "").trim().replace(/[\s,]+$/, "");
  const area = String(line?.area ?? "").trim().replace(/[\s,]+$/, "");
  if (!area || !road || road.includes(",") || road.toUpperCase().includes(area.toUpperCase())) return road || area;
  return `${road}${separator}${area}`;
}

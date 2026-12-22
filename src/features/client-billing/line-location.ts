/**
 * A line's LOCATION as the client writes it on the laying, commissioning and marker sheets:
 * "ROAD,AREA" (e.g. "RUPKONWAR PATH,DOWNTOWN"). The line's name is the road; its area is added
 * unless the name already carries one ("AROHI PATH,DOWNTOWN") or the area is in the name.
 */
export function lineLocation(name: string | null | undefined, area?: string | null) {
  const road = String(name ?? "").trim().toUpperCase();
  const place = String(area ?? "").trim().toUpperCase();
  if (!place || !road || road.includes(",") || road.includes(place)) return road || place;
  return `${road},${place}`;
}

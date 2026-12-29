"use client";

import { metres, profileRows, shotFigures } from "./hdd";
import { placeOnRoad, pointAtChainage, roadMeasure, shotsOnRoad } from "./line-road";
import type { HddRoadRoute, HddShot } from "./types";

const W = 960;
const TOP = 40;
const BOTTOM = 44;
const SIDE = 36;
const SHOT_COLOURS = ["#ea580c", "#2563eb", "#16a34a", "#9333ea", "#0891b2", "#be123c"];
const RED = "#dc2626";

type Box = { x: number; y: number; w: number; h: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const LABEL_SIZE = 13;
const textBox = (text: string, x: number, y: number, anchor: "start" | "end"): Box => {
  const w = text.length * LABEL_SIZE * 0.62;
  return { x: anchor === "start" ? x : x - w, y: y - LABEL_SIZE + 2, w, h: LABEL_SIZE + 2 };
};

/**
 * Where each bend's label goes: beside its point, on the first side where it hits no other label,
 * point, START / END, shot number or the north arrow (and, if it can, not the road either); else the
 * short "B12" there; else no label (the point stays, its angle on hover).
 */
function placeBendLabels(bends: { no: number; angle: number; at: { x: number; y: number } }[], obstacles: Box[], road: { x: number; y: number }[]) {
  const taken = [...obstacles, ...bends.map(({ at }) => ({ x: at.x - 6, y: at.y - 6, w: 12, h: 12 }))];
  const onRoad = (box: Box) => road.some((point) => point.x > box.x && point.x < box.x + box.w && point.y > box.y && point.y < box.y + box.h);
  const sides: [number, number, "start" | "end"][] = [[9, -8, "start"], [9, 18, "start"], [-9, -8, "end"], [-9, 18, "end"], [0, -14, "start"], [0, 26, "start"]];
  return bends.map((bend) => {
    for (const text of [`B${bend.no} ${Math.round(bend.angle)}°`, `B${bend.no}`]) {
      for (const strict of [true, false]) {
        for (const [dx, dy, anchor] of sides) {
          const x = bend.at.x + dx;
          const y = bend.at.y + dy;
          const box = textBox(text, x, y, anchor);
          if (box.x < 2 || box.x + box.w > W - 2 || box.y < TOP - 8) continue;
          if (taken.some((other) => overlaps(box, other)) || (strict && onRoad(box))) continue;
          taken.push(box);
          return { ...bend, label: { text, x, y, anchor } };
        }
      }
    }
    return { ...bend, label: null };
  });
}

/** The scale bar's length: a round number of metres about a fifth of the drawing wide. */
function scaleBar(pxPerMetre: number) {
  const target = (W / 5) / pxPerMetre;
  const metres = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((step) => step >= target * 0.6) ?? 5000;
  return { metres, px: metres * pxPerMetre };
}

/**
 * The line's whole road from the map: start, end, via points, bends, its length, and each HDD shot's
 * piece of it (numbered) for shots whose pits are on the road; with a north arrow, a scale and the
 * map data's credit. Under it: shots that drill past the line's end, and how much of the road no
 * shot covers yet. A preview only: not printed anywhere.
 */
export function LineRoadPreview({ road, shots }: { road: HddRoadRoute; shots: HddShot[] }) {
  const { pr, xy, cum, length } = roadMeasure(road.points);
  const xs = xy.map((point) => point.x);
  const ys = xy.map((point) => point.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // As tall as the road needs (a road running north-south gets a taller box), within limits.
  const spanX = Math.max(x1 - x0, 1);
  const spanY = Math.max(y1 - y0, 1);
  // Kept short so the shots under it stay in sight.
  const H = Math.round(Math.min(400, Math.max(260, TOP + BOTTOM + (spanY / spanX) * (W - 2 * SIDE))));
  const scale = Math.min((W - 2 * SIDE) / spanX, (H - TOP - BOTTOM) / spanY);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const midY = TOP + (H - TOP - BOTTOM) / 2;
  const toScreen = (point: { lat: number; lng: number }) => {
    const p = pr.toXY(point);
    return { x: W / 2 + (p.x - cx) * scale, y: midY - (p.y - cy) * scale };
  };
  const line = (points: { lat: number; lng: number }[]) => points.map((point) => toScreen(point)).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  // Each shot on the road, and how far it drills past the line's end (entry carried along the road by its drilled length).
  const pieces = shotsOnRoad(road, shots).map((piece) => {
    const shot = shots.find((item) => item.id === piece.id)!;
    const drilled = shotFigures(profileRows(shot.rods, Number(shot.rodLengthMetres) || 3)).drillingLength;
    const entry = placeOnRoad(road.points, { lat: Number(shot.entryLat), lng: Number(shot.entryLng) });
    return { ...piece, past: Math.max(0, entry.chainage + drilled - length) };
  });
  const overshoots = pieces.filter((piece) => piece.past >= 0.5);
  // The road no shot covers yet (overlaps counted once).
  const covered = [...pieces]
    .sort((a, b) => a.from - b.from)
    .reduce<{ total: number; end: number }>((acc, piece) => ({ total: acc.total + Math.max(0, piece.to - Math.max(piece.from, acc.end)), end: Math.max(acc.end, piece.to) }), { total: 0, end: 0 }).total;
  const notDrilled = Math.max(0, length - covered);
  const bar = scaleBar(scale);
  const start = toScreen(road.entry);
  const end = toScreen(road.exit);
  const roadOnScreen = road.points.map((point) => toScreen(point));
  // North arrow in the top corner (right, else left) the road keeps away from.
  const arrowRight = { x: W - 50, y: TOP - 4, w: 36, h: 48 };
  const arrowLeft = { x: 14, y: TOP - 4, w: 36, h: 48 };
  const near = (box: Box) => roadOnScreen.some((point) => point.x > box.x - 30 && point.x < box.x + box.w + 30 && point.y > box.y - 30 && point.y < box.y + box.h + 30);
  const arrowBox = near(arrowRight) && !near(arrowLeft) ? arrowLeft : arrowRight;
  const shotMarks = pieces.map((piece) => toScreen(pointAtChainage(road.points, (piece.from + piece.to) / 2)));
  const bendLabels = placeBendLabels(
    road.bends.map((bend) => ({ no: bend.no, angle: bend.angle, at: toScreen(pointAtChainage(road.points, bend.chainage)) })),
    [
      arrowBox,
      ...[start, end].flatMap((at, index) => [{ x: at.x - 9, y: at.y - 9, w: 18, h: 18 }, textBox(index ? "END" : "START", at.x - (index ? 15 : 24), at.y - 14, "start")]),
      ...shotMarks.map((at) => ({ x: at.x - 13, y: at.y - 13, w: 26, h: 26 })),
    ],
    roadOnScreen,
  );
  const unlabelled = bendLabels.filter((bend) => !bend.label);

  return (
    <div className="space-y-1.5">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full max-w-[900px] rounded-md border border-border bg-white" role="img" aria-label="Line road from the map">
        <text x={14} y={24} fontSize={14} fontWeight={700} fill="#0f172a">
          Road on map: {metres(road.length, 0)} m · {road.bends.length} bend{road.bends.length === 1 ? "" : "s"}
          {pieces.length ? ` · ${pieces.length} shot${pieces.length === 1 ? "" : "s"} on it` : ""}
        </text>
        <polyline points={line(road.points)} fill="none" stroke="#cbd5e1" strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" />
        <polyline points={line(road.points)} fill="none" stroke="#94a3b8" strokeWidth={1} strokeDasharray="6 4" />
        {pieces.map((piece, index) => {
          const colour = SHOT_COLOURS[index % SHOT_COLOURS.length];
          const inside = road.points.filter((_, at) => cum[at] > piece.from && cum[at] < piece.to);
          const path = [pointAtChainage(road.points, piece.from), ...inside, pointAtChainage(road.points, piece.to)];
          const mid = toScreen(pointAtChainage(road.points, (piece.from + piece.to) / 2));
          const past = piece.past >= 0.5;
          return (
            <g key={piece.id}>
              <polyline points={line(path)} fill="none" stroke={colour} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
              <circle cx={mid.x} cy={mid.y} r={12} fill={colour} stroke={past ? RED : "#fff"} strokeWidth={past ? 3.5 : 2} />
              <text x={mid.x} y={mid.y + 4.5} textAnchor="middle" fontSize={13} fontWeight={700} fill="#fff">
                {piece.shotNo}
              </text>
            </g>
          );
        })}
        {bendLabels.map(({ no, angle, at }) => (
          <circle key={no} cx={at.x} cy={at.y} r={5} fill="#fff" stroke="#475569" strokeWidth={1.8}>
            <title>{`B${no} ${Math.round(angle)}°`}</title>
          </circle>
        ))}
        {bendLabels.map(({ no, label }) =>
          label ? (
            <text key={no} x={label.x} y={label.y} textAnchor={label.anchor} fontSize={LABEL_SIZE} fontWeight={600} fill="#334155" paintOrder="stroke" stroke="#fff" strokeWidth={3}>
              {label.text}
            </text>
          ) : null,
        )}
        {(road.via ?? []).map((point, index) => {
          const at = toScreen(point);
          return <rect key={index} x={at.x - 5} y={at.y - 5} width={10} height={10} fill="#fff" stroke="#0f172a" strokeWidth={1.8} transform={`rotate(45 ${at.x} ${at.y})`} />;
        })}
        {[
          { at: start, label: "START", colour: "#15803d" },
          { at: end, label: "END", colour: "#c81e1e" },
        ].map(({ at, label, colour }) => (
          <g key={label}>
            <circle cx={at.x} cy={at.y} r={8} fill={colour} stroke="#fff" strokeWidth={2} />
            <text x={at.x} y={at.y - 14} textAnchor="middle" fontSize={13} fontWeight={700} fill={colour} paintOrder="stroke" stroke="#fff" strokeWidth={3}>
              {label}
            </text>
          </g>
        ))}

        {/* North arrow (the drawing is north-up). */}
        <g transform={`translate(${arrowBox.x + arrowBox.w / 2} ${arrowBox.y + 18})`}>
          <polygon points="0,-14 8,10 0,5 -8,10" fill="#0f172a" />
          <text y={26} textAnchor="middle" fontSize={12} fontWeight={700} fill="#0f172a">
            N
          </text>
        </g>
        {/* Scale bar and the map data's credit. */}
        <g transform={`translate(16 ${H - 18})`}>
          <line x1={0} y1={0} x2={bar.px} y2={0} stroke="#0f172a" strokeWidth={2} />
          <line x1={0} y1={-5} x2={0} y2={5} stroke="#0f172a" strokeWidth={2} />
          <line x1={bar.px} y1={-5} x2={bar.px} y2={5} stroke="#0f172a" strokeWidth={2} />
          <text x={bar.px + 8} y={4} fontSize={12} fill="#0f172a">
            {bar.metres} m
          </text>
        </g>
        <text x={W - 12} y={H - 12} textAnchor="end" fontSize={11} fill="#64748b">
          Road data © OpenStreetMap contributors
        </text>
      </svg>
      {unlabelled.length ? (
        <p className="text-xs text-muted-foreground">
          {`Bends too close together to label: ${unlabelled.map(({ no, angle }) => `B${no} ${Math.round(angle)}°`).join(", ")}`}
        </p>
      ) : null}
      {overshoots.map((piece) => (
        <p key={piece.id} className="text-sm font-medium text-destructive">
          {`Shot ${piece.shotNo} drills ${metres(piece.past, 0)} m past the line's end.`}
        </p>
      ))}
      <p className="text-sm text-muted-foreground">{`Not drilled yet: ${metres(notDrilled, 0)} m`}</p>
    </div>
  );
}

"use client";

import { metres } from "./hdd";
import { roadMeasure, shotsOnRoad, pointAtChainage } from "./line-road";
import type { HddRoadRoute, HddShot } from "./types";

const W = 960;
const H = 300;
const PAD = 40;
const SHOT_COLOURS = ["#ea580c", "#2563eb", "#16a34a", "#9333ea", "#0891b2", "#be123c"];

/**
 * The line's whole road from the map: start, end, via points, bends, its length, and each HDD shot's
 * piece of it (numbered) for shots whose pits are on the road. A preview only: not printed anywhere.
 */
export function LineRoadPreview({ road, shots }: { road: HddRoadRoute; shots: HddShot[] }) {
  const { pr, xy, cum } = roadMeasure(road.points);
  const xs = xy.map((point) => point.x);
  const ys = xy.map((point) => point.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((W - 2 * PAD) / Math.max(x1 - x0, 1), (H - 2 * PAD - 20) / Math.max(y1 - y0, 1));
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const toScreen = (point: { lat: number; lng: number }) => {
    const p = pr.toXY(point);
    return { x: W / 2 + (p.x - cx) * scale, y: H / 2 + 10 - (p.y - cy) * scale };
  };
  const line = (points: { lat: number; lng: number }[]) => points.map((point) => toScreen(point)).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const pieces = shotsOnRoad(road, shots);
  const start = toScreen(road.entry);
  const end = toScreen(road.exit);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full rounded-md border border-border bg-white" role="img" aria-label="Line road from the map">
      <text x={14} y={22} fontSize={13} fontWeight={700} fill="#0f172a">
        Road on map: {metres(road.length, 0)} m · {road.bends.length} bend{road.bends.length === 1 ? "" : "s"}
        {pieces.length ? ` · ${pieces.length} shot${pieces.length === 1 ? "" : "s"} on it` : ""}
      </text>
      <polyline points={line(road.points)} fill="none" stroke="#cbd5e1" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={line(road.points)} fill="none" stroke="#94a3b8" strokeWidth={1} strokeDasharray="6 4" />
      {pieces.map((piece, index) => {
        const colour = SHOT_COLOURS[index % SHOT_COLOURS.length];
        const points = road.points.filter((_, at) => {
          const along = cum[at];
          return along > piece.from && along < piece.to;
        });
        const path = [pointAtChainage(road.points, piece.from), ...points, pointAtChainage(road.points, piece.to)];
        const mid = toScreen(pointAtChainage(road.points, (piece.from + piece.to) / 2));
        return (
          <g key={piece.id}>
            <polyline points={line(path)} fill="none" stroke={colour} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={mid.x} cy={mid.y} r={10} fill={colour} stroke="#fff" strokeWidth={2} />
            <text x={mid.x} y={mid.y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff">
              {piece.shotNo}
            </text>
          </g>
        );
      })}
      {road.bends.map((bend) => {
        const at = toScreen(pointAtChainage(road.points, bend.chainage));
        return (
          <g key={bend.no}>
            <circle cx={at.x} cy={at.y} r={4} fill="#fff" stroke="#475569" strokeWidth={1.5} />
            <text x={at.x + 7} y={at.y - 7} fontSize={10} fill="#475569">
              B{bend.no} {Math.round(bend.angle)}°
            </text>
          </g>
        );
      })}
      {(road.via ?? []).map((point, index) => {
        const at = toScreen(point);
        return <rect key={index} x={at.x - 4} y={at.y - 4} width={8} height={8} fill="#fff" stroke="#0f172a" strokeWidth={1.5} transform={`rotate(45 ${at.x} ${at.y})`} />;
      })}
      {[
        { at: start, label: "START", colour: "#15803d" },
        { at: end, label: "END", colour: "#c81e1e" },
      ].map(({ at, label, colour }) => (
        <g key={label}>
          <circle cx={at.x} cy={at.y} r={7} fill={colour} stroke="#fff" strokeWidth={2} />
          <text x={at.x} y={at.y - 12} textAnchor="middle" fontSize={11} fontWeight={700} fill={colour}>
            {label}
          </text>
        </g>
      ))}
    </svg>
  );
}

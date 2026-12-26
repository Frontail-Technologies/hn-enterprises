import type { ReactNode } from "react";
import { dms, orderShots, shotLength, sortedStations } from "./as-graph";
import { hasDepth, metres, profileRows, rodDepthAt } from "./hdd";
import type { HddShot } from "./types";

/**
 * The AS GRAPH's drawing area as the client's drawing ("GUWAHATI - 125MM - VIP ROAD"): every job
 * (shot) of the line end to end on one road strip, in rows across the sheet (the next row carries
 * on), each job's ELEVATION under it. The strip: the road centre (dashed, "R.C"), the pipe (red),
 * at every reading an arrow from the centre to the pipe and from the pipe to the property line
 * with the distances, what is there under the property line, the entry / exit with their GPS, and
 * the job no. with its length.
 */

const FONT = "Arial, Helvetica, sans-serif";
const INK = "#111827";
const RED = "#dc2626";

/** Heights inside one row (sheet units). */
const STRIP = { top: 0, title: 18, centre: 50, height: 196 };
const ELEVATION = { height: 118, gap: 14 };
const ROW_HEIGHT = STRIP.height + 2 * (ELEVATION.height + ELEVATION.gap) + 24;
/** Along the road (sheet units a metre): never bigger than this, and at least this before using another row. */
/** Up to this many sheet units a metre: a short line spreads across the sheet instead of sitting small in a corner. */
const MAX_SCALE = 80;
const READABLE_SCALE = 6;
/** Vertical scale of the offsets in the strip (sheet units a metre). */
const OFFSET_SCALE = 7;

type Area = { x: number; y: number; w: number; h: number };

/** A reading along a job: distances from the road centre to the pipe and the pipe to the property line, what is there. */
type Reading = { at: number; toPipe?: number; toProperty?: number; name?: string; above?: string; mark?: string; markSize?: string; ep?: boolean };

type Job = { shot: HddShot; length: number; x: number; width: number };

const number = (value: unknown) => {
  const parsed = Number(String(value ?? "").replace(/[^0-9.]/g, ""));
  return String(value ?? "").trim() && Number.isFinite(parsed) ? parsed : undefined;
};

/**
 * The job's readings: the Rods tab's Left (road centre to pipe) / Right (pipe to property, what is
 * there) landmarks, older stations with their readings, and the fittings / marks of the AS GRAPH
 * tab put on the reading at their place (or one of their own).
 */
function readingsOf(shot: HddShot): Reading[] {
  const byPlace = new Map<number, Reading>();
  const at = (metres: number) => {
    const key = Math.round(metres * 100) / 100;
    const reading = byPlace.get(key) ?? { at: key };
    byPlace.set(key, reading);
    return reading;
  };
  for (const landmark of shot.plan?.landmarks ?? []) {
    if (landmark.kind === "road") continue;
    const reading = at(landmark.atMetres);
    const offset = landmark.offsetMetres != null && Number.isFinite(landmark.offsetMetres) ? landmark.offsetMetres : undefined;
    if (landmark.side === "above") reading.toPipe = offset;
    else {
      reading.toProperty = offset;
      reading.name = landmark.label.trim();
    }
    if (landmark.kind === "pole") reading.ep = true;
  }
  for (const station of sortedStations(shot.plan?.stations)) {
    const reading = at(station.atMetres);
    reading.toPipe = number(station.centreOffset) ?? reading.toPipe;
    reading.toProperty = number(station.propertyOffset) ?? reading.toProperty;
    reading.name = station.label?.trim() || reading.name;
    if (station.mark === "ep") reading.ep = true;
    else if (station.mark) {
      reading.mark = station.mark;
      reading.markSize = station.markSize;
    }
  }
  return [...byPlace.values()].sort((a, b) => a.at - b.at);
}

/**
 * Jobs packed into rows at one scale (sheet units a metre): as big as the sheet allows, every job
 * whole in its row.
 */
function layout(shots: HddShot[], area: Area) {
  const jobs = orderShots(shots).map((shot) => ({ shot, length: Math.max(shotLength(shot), 1) }));
  const maxRows = Math.max(1, Math.floor(area.h / ROW_HEIGHT));
  const pack = (scale: number) => {
    const rows: Job[][] = [[]];
    let used = 0;
    for (const job of jobs) {
      const width = job.length * scale;
      if (used > 0 && used + width > area.w) {
        rows.push([]);
        used = 0;
      }
      rows.at(-1)!.push({ ...job, x: used, width: Math.min(width, area.w) });
      used += width;
    }
    return rows;
  };
  // The largest scale that packs into `count` rows.
  const bestFor = (count: number) => {
    let low = 0.2;
    let high = MAX_SCALE;
    if (pack(high).length <= count) return high;
    for (let step = 0; step < 30; step++) {
      const mid = (low + high) / 2;
      if (pack(mid).length <= count) low = mid;
      else high = mid;
    }
    return low;
  };
  // As few rows as keep the drawing readable (as the drawing: long rows across the sheet).
  let scale = bestFor(maxRows);
  for (let count = 1; count <= maxRows; count++) {
    const best = bestFor(count);
    if (best >= READABLE_SCALE) {
      scale = best;
      break;
    }
  }
  const rows = pack(scale);
  return { rows, scale };
}

export function AsGraphStrips({ shots, area, colour }: { shots: HddShot[]; area: Area; colour: (shot: HddShot) => string }) {
  const { rows } = layout(shots, area);
  return (
    <g fontFamily={FONT}>
      {rows.map((row, index) => {
        // Rows spread down the sheet (not crowded at the top) when there are few.
        const y = area.y + index * Math.min(area.h / rows.length, ROW_HEIGHT * 1.6);
        const used = row.reduce((sum, job) => sum + job.width, 0);
        // Rows after the first carry on from the one above (as the drawing's SECTION-A).
        const x0 = area.x + (index === 0 ? 0 : Math.min(60, area.w - used));
        return (
          <g key={index}>
            <line x1={x0} y1={y + STRIP.top} x2={x0 + used} y2={y + STRIP.top} stroke={INK} strokeWidth={1} />
            <line x1={x0} y1={y + STRIP.height} x2={x0 + used} y2={y + STRIP.height} stroke={INK} strokeWidth={1} />
            {index > 0 ? (
              <text x={x0 - 14} y={y + STRIP.height / 2} textAnchor="middle" fontSize={16} fontWeight={700} fill={INK} transform={`rotate(-90 ${x0 - 14} ${y + STRIP.height / 2})`}>
                {`SECTION-${String.fromCharCode(64 + index)}`}
              </text>
            ) : null}
            {index < rows.length - 1 ? (
              <text x={x0 + used + 14} y={y + STRIP.height / 2} textAnchor="middle" fontSize={16} fontWeight={700} fill={INK} transform={`rotate(-90 ${x0 + used + 14} ${y + STRIP.height / 2})`}>
                {`SECTION-${String.fromCharCode(65 + index)}`}
              </text>
            ) : null}
            {row.map((job, jobIndex) => (
              <JobStrip key={job.shot.id} job={job} x={x0 + job.x} y={y} colour={colour(job.shot)} elevationLevel={jobIndex % 2} />
            ))}
          </g>
        );
      })}
    </g>
  );
}

/** One job on the strip, and its elevation under it. */
function JobStrip({ job, x, y, colour, elevationLevel }: { job: Job; x: number; y: number; colour: string; elevationLevel: number }) {
  const { shot, length, width } = job;
  const toX = (at: number) => x + (Math.min(Math.max(at, 0), length) / length) * width;
  const readings = readingsOf(shot);
  const centreY = y + STRIP.centre;
  const typical = (key: "toPipe" | "toProperty", fallback: number) => {
    const values = readings.map((reading) => reading[key]).filter((value): value is number => value != null);
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : fallback;
  };
  const pipeAt = (reading?: Reading) => centreY + Math.min((reading?.toPipe ?? typical("toPipe", 3)) * OFFSET_SCALE, 60);
  const propertyAt = (reading?: Reading) => pipeAt(reading) + Math.min((reading?.toProperty ?? typical("toProperty", 2)) * OFFSET_SCALE, 60);
  const piped = readings.filter((reading) => reading.toPipe != null);
  const ends = [piped[0], piped.at(-1)];
  const pipe = [[toX(0), pipeAt(ends[0])], ...readings.filter((reading) => reading.toPipe != null).map((reading) => [toX(reading.at), pipeAt(reading)]), [toX(length), pipeAt(ends[1])]];
  // Where the pipe is at a place with no reading of its own (a fitting alone): on the drawn line.
  const pipeOnLine = (metres: number) => {
    const x = toX(metres);
    for (let index = 1; index < pipe.length; index++) {
      const [x0, y0] = pipe[index - 1];
      const [x1, y1] = pipe[index];
      if (x >= x0 && x <= x1) return x1 === x0 ? y0 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
    return pipe.at(-1)![1];
  };
  // A fitting alone (no readings) does not bend the lines.
  const property = readings.filter((reading) => reading.toProperty != null).map((reading) => [toX(reading.at), propertyAt(reading)]);
  // Room for a name: to the nearest reading.
  const gapAt = (index: number) => {
    const here = toX(readings[index].at);
    const gaps = [readings[index - 1], readings[index + 1]].filter(Boolean).map((other) => Math.abs(toX(other.at) - here));
    return gaps.length ? Math.min(...gaps) : width;
  };
  const lengthText = shot.sheet?.graphLabel === "job" ? `JOB LENGTH-${metres(length, 1)}` : `O/T- ${metres(length, 1)}M`;
  const rcEvery = Math.max(120, width / Math.max(1, Math.round(width / 300)));

  return (
    <g>
      {/* Job boundary and title. */}
      <line x1={x} y1={y} x2={x} y2={y + STRIP.height} stroke={INK} strokeWidth={0.4} strokeDasharray="2 3" />
      <text x={x + width / 2} y={y + STRIP.title} textAnchor="middle" fontSize={11} fill={RED}>
        JOB NO. - {shot.shotNo}
      </text>
      <text x={x + width / 2} y={y + STRIP.title + 13} textAnchor="middle" fontSize={11} fill={RED}>
        {lengthText}
      </text>

      {/* Road centre. */}
      <line x1={x} y1={centreY} x2={x + width} y2={centreY} stroke={INK} strokeWidth={0.8} strokeDasharray="10 6" />
      {Array.from({ length: Math.max(1, Math.floor(width / rcEvery)) }, (_, index) => x + rcEvery * (index + 0.5)).map((rx) => (
        <text key={rx} x={rx} y={centreY - 3} textAnchor="middle" fontSize={6.5} fill={INK}>
          R.C
        </text>
      ))}

      {/* Property line and pipe. */}
      {property.length > 1 ? <polyline points={property.map((point) => point.join(",")).join(" ")} fill="none" stroke={INK} strokeWidth={0.7} /> : null}
      <polyline points={pipe.map((point) => point.join(",")).join(" ")} fill="none" stroke={colour} strokeWidth={1.6} />

      {/* Readings: centre -> pipe, pipe -> property, the name under the property line. */}
      {readings.map((reading, index) => {
        const rx = toX(reading.at);
        const py = reading.toPipe != null ? pipeAt(reading) : pipeOnLine(reading.at);
        const qy = propertyAt(reading);
        const room = gapAt(index);
        const name = reading.name?.toUpperCase();
        // A narrow gap or a one-word name: written down the page, as the drawing writes DRAIN.
        const vertical = Boolean(name) && (room < 34 || (!name!.includes(" ") && name!.length * 5 > room - 4));
        return (
          <g key={`${reading.at}-${index}`}>
            {reading.toPipe != null ? <Dimension x={rx} y1={centreY} y2={py} value={metres(reading.toPipe, 1)} /> : null}
            {reading.toProperty != null ? <Dimension x={rx} y1={py} y2={qy} value={metres(reading.toProperty, 1)} /> : null}
            {reading.mark && reading.mark !== "ep" ? <PipeMark mark={reading.mark} x={rx} y={py} /> : null}
            {reading.ep ? <ElectricPole x={rx + Math.min(14, room / 3)} y={qy + 14} /> : null}
            {name ? (
              vertical ? (
                <text x={rx + 3} y={qy + 6} fontSize={8} fill={INK} transform={`rotate(90 ${rx + 3} ${qy + 6})`}>
                  {name.slice(0, 16)}
                </text>
              ) : (
                wrapWords(name, Math.max(4, Math.floor(room / 5.2)))
                  .slice(0, 3)
                  .map((line, lineIndex) => (
                    <text key={lineIndex} x={rx} y={qy + 12 + lineIndex * 9} textAnchor="middle" fontSize={8} fill={INK}>
                      {line}
                    </text>
                  ))
              )
            ) : null}
          </g>
        );
      })}

      {/* Entry / exit on the pipe, with their GPS. */}
      <PitMark x={toX(0)} y={pipe[0][1]} label="ENTRY" lat={shot.entryLat} lng={shot.entryLng} anchor="start" />
      <PitMark x={toX(length)} y={pipe.at(-1)![1]} label="EXIT" lat={shot.exitLat} lng={shot.exitLng} anchor="end" />

      <Elevation shot={shot} length={length} x={x} width={width} y={y + STRIP.height + 24 + elevationLevel * (ELEVATION.height + ELEVATION.gap)} colour={colour} />
    </g>
  );
}

function wrapWords(text: string, width: number) {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (current && `${current} ${word}`.length > width) {
      lines.push(current);
      current = word;
    } else current = current ? `${current} ${word}` : word;
  }
  if (current) lines.push(current);
  return lines.map((line) => (line.length > width + 2 ? `${line.slice(0, width + 1)}…` : line));
}

/** A distance between two points on a vertical: arrow heads at both ends, the value written along it. */
function Dimension({ x, y1, y2, value }: { x: number; y1: number; y2: number; value: string }) {
  const down = y2 > y1 ? 1 : -1;
  const mid = (y1 + y2) / 2;
  return (
    <g>
      <line x1={x} y1={y1} x2={x} y2={y2} stroke={INK} strokeWidth={0.6} />
      <polygon points={`${x},${y1} ${x - 1.6},${y1 + down * 4} ${x + 1.6},${y1 + down * 4}`} fill={INK} />
      <polygon points={`${x},${y2} ${x - 1.6},${y2 - down * 4} ${x + 1.6},${y2 - down * 4}`} fill={INK} />
      <text x={x - 2.5} y={mid} textAnchor="middle" fontSize={7} fill={INK} transform={`rotate(-90 ${x - 2.5} ${mid})`}>
        {value}
      </text>
    </g>
  );
}

function PitMark({ x, y, label, lat, lng, anchor }: { x: number; y: number; label: string; lat: string | null; lng: string | null; anchor: "start" | "end" }) {
  const gps = [dms(lat, "N", "S"), dms(lng, "E", "W")].filter(Boolean);
  const tx = anchor === "start" ? x + 8 : x - 8;
  return (
    <g>
      <rect x={x - 5} y={y - 3.5} width={10} height={7} fill="#fff" stroke={INK} strokeWidth={0.7} />
      {gps.map((text, index) => (
        <text key={text} x={tx} y={y - 20 + index * 7} textAnchor={anchor} fontSize={6} fill={RED}>
          {text}
        </text>
      ))}
      <text x={tx} y={y - 6} textAnchor={anchor} fontSize={6} fill={INK}>
        {label}
      </text>
    </g>
  );
}

/** A fitting on the pipe: a small black block with its letter. */
function PipeMark({ mark, x, y }: { mark: string; x: number; y: number }) {
  const letters: Record<string, string> = { coupler: "C", reducer: "R", tee: "T", saddle: "S", elbow: "EL", endcap: "EC", transition: "TF", valve: "VLV" };
  const letter = letters[mark];
  if (!letter) return null;
  return (
    <g>
      <rect x={x - 3.5} y={y - 2} width={7} height={4} fill={INK} />
      <text x={x - 5} y={y + 1} textAnchor="end" fontSize={6} fill={INK}>
        {letter}
      </text>
    </g>
  );
}

function ElectricPole({ x, y }: { x: number; y: number }) {
  return (
    <g stroke={INK} strokeWidth={0.7} fill="none">
      <circle cx={x} cy={y} r={4.5} fill="#fff" />
      <line x1={x - 6.5} y1={y} x2={x + 6.5} y2={y} />
      <line x1={x} y1={y - 6.5} x2={x} y2={y + 6.5} />
      <text x={x} y={y + 13} textAnchor="middle" fontSize={6} fill={INK} stroke="none">
        EP
      </text>
    </g>
  );
}

/** The job's ELEVATION under it: rod numbers, a tick at each rod, the bore in the band, each depth. */
function Elevation({ shot, length, x, width, y, colour }: { shot: HddShot; length: number; x: number; width: number; y: number; colour: string }): ReactNode {
  const rodLength = Number(shot.rodLengthMetres) || 3;
  const rows = profileRows(shot.rods, rodLength);
  if (!rows.length) return null;
  const toX = (at: number) => x + (Math.min(Math.max(at, 0), length) / length) * width;
  const bandTop = y + 44;
  const bandBottom = bandTop + 22;
  const deepest = Math.max(...rows.map((row) => row.depth ?? 0), 0.5);
  const boreY = (depth: number) => bandTop + 3 + (depth / deepest) * 15;
  const startDepth = rodDepthAt(rows, 0, rodLength) ?? rows[0].depth ?? 0;
  // The bore runs through the readings only; a rod with no depth has no point.
  const readings = rows.filter((row): row is typeof row & { depth: number } => hasDepth(row.depth));
  const endDepth = readings.at(-1)?.depth ?? 0;
  const small = width / rows.length < 14;
  return (
    <g>
      <text x={x + width / 2} y={y + 14} textAnchor="middle" fontSize={15} fontWeight={700} fill={INK} textDecoration="underline">
        ELEVATION
      </text>
      <line x1={toX(0)} y1={bandTop} x2={toX(length)} y2={bandTop} stroke={INK} strokeWidth={0.7} />
      <line x1={toX(0)} y1={(bandTop + bandBottom) / 2} x2={toX(length)} y2={(bandTop + bandBottom) / 2} stroke={INK} strokeWidth={0.4} />
      <line x1={toX(0)} y1={bandBottom} x2={toX(length)} y2={bandBottom} stroke={INK} strokeWidth={0.7} />
      <polyline points={[[toX(0), boreY(startDepth)], ...readings.map((row) => [toX(row.cumulative), boreY(row.depth)])].map((point) => point.join(",")).join(" ")} fill="none" stroke={colour} strokeWidth={1.2} />
      <rect x={toX(0) - 9} y={boreY(startDepth) - 2.5} width={9} height={5} fill="#fff" stroke={INK} strokeWidth={0.6} />
      <text x={toX(0) - 11} y={boreY(startDepth) + 2} textAnchor="end" fontSize={6} fill={INK}>
        ENTRY
      </text>
      <rect x={toX(length)} y={boreY(endDepth) - 2.5} width={9} height={5} fill="#fff" stroke={INK} strokeWidth={0.6} />
      <text x={toX(length) + 11} y={boreY(endDepth) + 2} fontSize={6} fill={INK}>
        EXIT
      </text>
      {rows.map((row) => {
        const rx = toX(row.cumulative);
        return (
          <g key={row.no}>
            <text x={rx} y={bandTop - 12} textAnchor="middle" fontSize={small ? 6 : 8} fill={INK}>
              {row.no}
            </text>
            <line x1={rx} y1={bandTop - 9} x2={rx} y2={bandBottom + 26} stroke={INK} strokeWidth={0.5} />
            <polygon points={`${rx},${bandTop} ${rx - 1.4},${bandTop - 4} ${rx + 1.4},${bandTop - 4}`} fill={INK} />
            <text x={rx - 2} y={bandBottom + 14} textAnchor="middle" fontSize={small ? 5.5 : 7} fill={INK} transform={`rotate(-90 ${rx - 2} ${bandBottom + 14})`}>
              {hasDepth(row.depth) ? row.depth.toFixed(2) : ""}
            </text>
          </g>
        );
      })}
    </g>
  );
}

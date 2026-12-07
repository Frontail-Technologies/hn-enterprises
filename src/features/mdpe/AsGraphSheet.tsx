import type { ReactNode, Ref } from "react";
import type { Project } from "@/features/projects/types/project.types";
import { GRAPH_SHEET, PIPE_COLOURS, billOfMaterials, dms, orderShots, shotLength, shotSize, sortedStations, type BomRow } from "./as-graph";
import { metres, profileRows } from "./hdd";
import type { HddShot, HddStation, MdpeLine } from "./types";

/**
 * The AS GRAPH: the line's shots side by side on an A1 sheet, each with its plan strip (road
 * centre, pipe, offsets, depth, what is beside it) and its elevation (the rods), then the legend,
 * bill of materials, notes and title block, as the client's "AS GRAPH" drawing.
 */

const FONT = "Arial, Helvetica, sans-serif";
const INK = "#111827";
const MUTED = "#4b5563";
const RED = "#dc2626";
const M = 40;
const RIGHT = { x: 2590, w: GRAPH_SHEET.width - M - 2590 };
const AREA = { x: 60, y: 190, w: 2500, h: GRAPH_SHEET.height - 190 - 60 };
/** One job panel, drawn in its own units and scaled into its cell. */
const PANEL = { w: 860, h: 470 };

export function AsGraphSheet({
  line,
  shots,
  project,
  svgRef,
  className,
}: {
  line: MdpeLine;
  shots: HddShot[];
  project?: Pick<Project, "name" | "client" | "consultant" | "contractor">;
  svgRef?: Ref<SVGSVGElement>;
  className?: string;
}) {
  const ordered = orderShots(shots);
  // As many jobs per row as makes them biggest on the sheet.
  const count = Math.max(1, ordered.length);
  const fit = (columns: number) => Math.min(AREA.w / columns / PANEL.w, AREA.h / Math.ceil(count / columns) / PANEL.h);
  const columns = Array.from({ length: count }, (_, index) => index + 1).reduce((best, columns) => (fit(columns) > fit(best) ? columns : best), 1);
  const rows = Math.ceil(count / columns);
  const cellW = AREA.w / columns;
  const cellH = AREA.h / rows;
  const scale = fit(columns);
  const size = line.pipeSize || ordered.map((shot) => shot.pipeSize).find(Boolean) || "";
  const place = [line.location, line.area].filter(Boolean).join(", ");
  const title = line.graph?.title?.trim() || `MDPE GAS PIPE LINE NETWORK ${size ? `Ø${size}MM` : ""}${place ? `, LOCATION - ${place.toUpperCase()}` : ""}`;

  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${GRAPH_SHEET.width} ${GRAPH_SHEET.height}`} className={className} fontFamily={FONT} role="img" aria-label={`AS GRAPH of ${line.name}`}>
      <rect width={GRAPH_SHEET.width} height={GRAPH_SHEET.height} fill="#fff" />
      <rect x={M / 2} y={M / 2} width={GRAPH_SHEET.width - M} height={GRAPH_SHEET.height - M} fill="none" stroke={INK} strokeWidth={1.5} />
      <rect x={M} y={M} width={GRAPH_SHEET.width - 2 * M} height={GRAPH_SHEET.height - 2 * M} fill="none" stroke={INK} strokeWidth={2.5} />
      <line x1={RIGHT.x} y1={M} x2={RIGHT.x} y2={GRAPH_SHEET.height - M} stroke={INK} strokeWidth={2} />

      <text x={AREA.x + AREA.w / 2} y={120} textAnchor="middle" fontSize={46} fill={INK}>
        {title}
      </text>
      <NorthArrow x={RIGHT.x - 90} y={110} />

      {ordered.map((shot, index) => {
        const column = index % columns;
        const row = Math.floor(index / columns);
        const x = AREA.x + column * cellW + (cellW - PANEL.w * scale) / 2;
        const y = AREA.y + row * cellH + (cellH - PANEL.h * scale) / 2;
        return (
          <g key={shot.id} transform={`translate(${x} ${y}) scale(${scale})`}>
            <clipPath id={`job-${shot.id}`}>
              <rect width={PANEL.w} height={PANEL.h} />
            </clipPath>
            {/* Clipped to its own box: nothing of one job runs into the next. */}
            <g clipPath={`url(#job-${shot.id})`}>
              <JobPanel shot={shot} colour={PIPE_COLOURS[shotSize(shot, line) || "125"] ?? RED} />
            </g>
          </g>
        );
      })}
      {!ordered.length ? (
        <text x={AREA.x + AREA.w / 2} y={AREA.y + 300} textAnchor="middle" fontSize={32} fill={MUTED}>
          Add HDD shots to this line to draw its AS GRAPH
        </text>
      ) : null}

      <Legend />
      <Bom line={line} shots={ordered} />
      <Notes notes={line.graph?.notes} />
      <TitleBlock line={line} project={project} size={size} place={place} />
    </svg>
  );
}

function NorthArrow({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={34} fill="none" stroke={INK} strokeWidth={2} />
      <polygon points="0,-28 12,14 0,6 -12,14" fill={INK} />
      <text y={-44} textAnchor="middle" fontSize={34} fontWeight={700} fill={INK}>
        N
      </text>
    </g>
  );
}

/** Splits text into lines of about `width` characters. */
function wrap(text: string, width: number) {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (current && (current + " " + word).length > width) {
      lines.push(current);
      current = word;
    } else current = current ? `${current} ${word}` : word;
  }
  if (current) lines.push(current);
  return lines;
}

/** One job (shot): plan strip with the stations, and its elevation from the rods. */
function JobPanel({ shot, colour }: { shot: HddShot; colour: string }) {
  const length = Math.max(shotLength(shot), 1);
  const left = 50;
  const right = PANEL.w - 50;
  const toX = (at: number) => left + (Math.min(Math.max(at, 0), length) / length) * (right - left);
  const stations = sortedStations(shot.plan?.stations);
  const centreY = 96;
  const edgeY = 186;
  // The pipe between the centre line and the road edge, by its offset from the centre.
  const offsets = stations.map((station) => Number(station.centreOffset)).filter((value) => Number.isFinite(value) && value > 0);
  const widest = Math.max(...offsets, 1);
  const pipeY = (station?: HddStation) => {
    const offset = Number(station?.centreOffset);
    return centreY + 30 + (Number.isFinite(offset) && offset > 0 ? (offset / widest) * 40 : 30);
  };
  const pipePoints = [
    [toX(0), pipeY(stations[0])],
    ...stations.map((station) => [toX(station.atMetres), pipeY(station)]),
    [toX(length), pipeY(stations.at(-1))],
  ];
  const labelWidth = Math.max(8, Math.floor(((right - left) / Math.max(stations.length, 1)) / 7.5));
  const rows = profileRows(shot.rods, Number(shot.rodLengthMetres) || 3);

  return (
    <g fontFamily={FONT}>
      <text x={PANEL.w / 2} y={26} textAnchor="middle" fontSize={22} fill={RED}>
        JOB NO. - {shot.shotNo}
      </text>
      <text x={PANEL.w / 2} y={52} textAnchor="middle" fontSize={20} fill={RED}>
        O/T- {metres(length, 1)}M
      </text>

      {/* Road centre line, the road edge and the pipe. */}
      <line x1={10} y1={centreY} x2={PANEL.w - 10} y2={centreY} stroke={INK} strokeWidth={1.4} strokeDasharray="14 8" />
      <line x1={10} y1={edgeY} x2={PANEL.w - 10} y2={edgeY} stroke={INK} strokeWidth={1.4} />
      <polyline points={pipePoints.map((point) => point.join(",")).join(" ")} fill="none" stroke={colour} strokeWidth={2.6} />
      <EndBox x={toX(0)} y={pipeY(stations[0])} label="ENTRY" lat={shot.entryLat} lng={shot.entryLng} anchor="start" />
      <EndBox x={toX(length)} y={pipeY(stations.at(-1))} label="EXIT" lat={shot.exitLat} lng={shot.exitLng} anchor="end" />

      {/* Things beside the road from the shot's plan (above / below). */}
      {(shot.plan?.landmarks ?? []).map((landmark) => (
        <text key={landmark.id} x={toX(landmark.atMetres)} y={landmark.side === "above" ? 74 : 300} textAnchor="middle" fontSize={11} fill={MUTED}>
          {landmark.label.toUpperCase()}
        </text>
      ))}

      {stations.map((station) => {
        const x = toX(station.atMetres);
        const py = pipeY(station);
        const bottom = Math.min(edgeY + 8 + (Number(station.propertyOffset) || 0) * 4, 250);
        return (
          <g key={station.id}>
            {station.centreOffset ? <Arrow x={x} y1={centreY} y2={py} /> : null}
            {station.centreOffset ? (
              <text x={x - 6} y={(centreY + py) / 2} textAnchor="middle" fontSize={13} fill={INK} transform={`rotate(-90 ${x - 6} ${(centreY + py) / 2})`}>
                {station.centreOffset}
              </text>
            ) : null}
            {station.depth ? (
              <text x={x + 8} y={centreY + 26} fontSize={13} fill={INK}>
                D-{station.depth}
              </text>
            ) : null}
            {station.propertyOffset ? (
              <g>
                <Arrow x={x} y1={py} y2={bottom} />
                <text x={x - 6} y={(py + bottom) / 2 + 8} textAnchor="middle" fontSize={13} fill={INK} transform={`rotate(-90 ${x - 6} ${(py + bottom) / 2 + 8})`}>
                  {station.propertyOffset}
                </text>
              </g>
            ) : null}
            {station.mark ? <StationMark mark={station.mark} x={x} y={py} size={station.markSize} named={Boolean(station.label?.trim())} /> : null}
            {(station.label ? wrap(station.label.toUpperCase(), labelWidth) : []).slice(0, 3).map((text, index) => (
              <text key={index} x={x} y={268 + index * 15} textAnchor="middle" fontSize={13} fill={INK}>
                {text}
              </text>
            ))}
          </g>
        );
      })}

      <Elevation rows={rows} length={length} colour={colour} />
    </g>
  );
}

function Arrow({ x, y1, y2 }: { x: number; y1: number; y2: number }) {
  const down = y2 > y1 ? 1 : -1;
  return (
    <g stroke={INK} strokeWidth={1}>
      <line x1={x} y1={y1} x2={x} y2={y2} />
      <polygon points={`${x},${y2} ${x - 3},${y2 - down * 8} ${x + 3},${y2 - down * 8}`} fill={INK} />
      <polygon points={`${x},${y1} ${x - 3},${y1 + down * 8} ${x + 3},${y1 + down * 8}`} fill={INK} />
    </g>
  );
}

function EndBox({ x, y, label, lat, lng, anchor }: { x: number; y: number; label: string; lat: string | null; lng: string | null; anchor: "start" | "end" }) {
  const gps = [dms(lat, "N", "S"), dms(lng, "E", "W")].filter(Boolean);
  // Kept inside the job's panel: entry text runs right from the entry, exit text left from the exit.
  const tx = anchor === "start" ? x - 8 : x + 8;
  return (
    <g>
      <rect x={x - 8} y={y - 6} width={16} height={12} fill="#fff" stroke={INK} strokeWidth={1.2} />
      {gps.map((text, index) => (
        <text key={text} x={tx} y={52 + index * 12} textAnchor={anchor} fontSize={11} fill={RED}>
          {text}
        </text>
      ))}
      <text x={tx} y={y + 22} textAnchor={anchor} fontSize={12} fill={INK}>
        {label}
      </text>
    </g>
  );
}

/** A station's mark on the pipe (fittings) or beside it (poles, rock, crossings). */
function StationMark({ mark, x, y, size, named }: { mark: string; x: number; y: number; size?: string; named?: boolean }) {
  const tag = (letter: string) => (
    <g>
      <rect x={x - 9} y={y - 5} width={18} height={10} fill={INK} />
      <text x={x} y={y - 10} textAnchor="middle" fontSize={14} fill={INK}>
        {letter}
      </text>
      {size ? (
        <text x={x} y={y + 20} textAnchor="middle" fontSize={10} fill={MUTED}>
          {size}
        </text>
      ) : null}
    </g>
  );
  switch (mark) {
    case "coupler":
      return tag("C");
    case "reducer":
      return tag("R");
    case "tee":
      return tag("T");
    case "saddle":
      return tag("S");
    case "elbow":
      return tag("EL");
    case "endcap":
      return tag("EC");
    case "transition":
      return tag("TF");
    case "valve":
      return (
        <g>
          <polygon points={`${x - 10},${y - 7} ${x},${y} ${x - 10},${y + 7}`} fill="#fff" stroke={INK} />
          <polygon points={`${x + 10},${y - 7} ${x},${y} ${x + 10},${y + 7}`} fill="#fff" stroke={INK} />
        </g>
      );
    case "ep":
      return <PoleCross x={x} y={228} label="EP" />;
    case "transformer":
      return <PoleCross x={x} y={228} label={named ? "" : "TRANSFORMER"} />;
    case "hardRock":
      return (
        <g>
          <line x1={x} y1={y + 6} x2={x} y2={y + 40} stroke="#2563eb" strokeWidth={1.4} />
          <text x={x} y={y + 56} textAnchor="middle" fontSize={13} fill={RED}>
            HARD
          </text>
          <text x={x} y={y + 70} textAnchor="middle" fontSize={13} fill={RED}>
            ROCK
          </text>
        </g>
      );
    case "roadCrossing":
      return (
        <g>
          <line x1={x} y1={70} x2={x} y2={300} stroke={INK} strokeWidth={1.4} strokeDasharray="12 6" />
          <text x={x + 8} y={86} fontSize={12} fill={INK}>
            R.C
          </text>
        </g>
      );
    case "drain":
      return (
        <text x={x + 14} y={200} fontSize={13} fill={INK} transform={`rotate(90 ${x + 14} 200)`}>
          DRAIN
        </text>
      );
    case "stoneMarker":
    case "plateMarker":
    case "poleMarker":
      return (
        <g>
          <rect x={x - 7} y={y + 10} width={14} height={14} rx={mark === "stoneMarker" ? 6 : 1} fill="#fff" stroke={INK} />
          <text x={x} y={y + 21} textAnchor="middle" fontSize={9} fill={INK}>
            W
          </text>
        </g>
      );
    default:
      return null;
  }
}

function PoleCross({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={11} fill="#fff" stroke={INK} strokeWidth={1.4} />
      <line x1={x - 15} y1={y} x2={x + 15} y2={y} stroke={INK} strokeWidth={1.2} />
      <line x1={x} y1={y - 15} x2={x} y2={y + 15} stroke={INK} strokeWidth={1.2} />
      <text x={x} y={y + 28} textAnchor="middle" fontSize={12} fill={INK}>
        {label}
      </text>
    </g>
  );
}

/** The job's elevation: rod numbers, the pipe band with the bore in it, each rod's depth. */
function Elevation({ rows, length, colour }: { rows: ReturnType<typeof profileRows>; length: number; colour: string }) {
  const left = 50;
  const right = PANEL.w - 50;
  const top = 348;
  const toX = (at: number) => left + (Math.min(Math.max(at, 0), length) / length) * (right - left);
  const deepest = Math.max(...rows.map((row) => row.depth), 0.5);
  const bandTop = top + 34;
  const bandBottom = bandTop + 26;
  const pipeY = (depth: number) => bandTop + 4 + (depth / deepest) * 18;
  const turn = rows.length > 18;
  return (
    <g>
      <text x={PANEL.w / 2} y={top} textAnchor="middle" fontSize={18} fontWeight={700} fill={INK} textDecoration="underline">
        ELEVATION
      </text>
      <line x1={left} y1={bandTop} x2={right} y2={bandTop} stroke={INK} strokeWidth={1} />
      <line x1={left} y1={bandBottom} x2={right} y2={bandBottom} stroke={INK} strokeWidth={1} />
      <rect x={left - 14} y={(bandTop + bandBottom) / 2 - 4} width={14} height={8} fill="#fff" stroke={INK} />
      <rect x={right} y={(bandTop + bandBottom) / 2 - 4} width={14} height={8} fill="#fff" stroke={INK} />
      <text x={left - 18} y={(bandTop + bandBottom) / 2 + 4} textAnchor="end" fontSize={11} fill={INK}>
        ENTRY
      </text>
      <text x={right + 18} y={(bandTop + bandBottom) / 2 + 4} fontSize={11} fill={INK}>
        EXIT
      </text>
      {rows.length ? (
        <polyline
          points={[[toX(0), (bandTop + bandBottom) / 2] as const, ...rows.map((row) => [toX(row.cumulative), pipeY(row.depth)] as const)].map((point) => point.join(",")).join(" ")}
          fill="none"
          stroke={colour}
          strokeWidth={2}
        />
      ) : null}
      {rows.map((row) => {
        const x = toX(row.cumulative);
        return (
          <g key={row.no}>
            <text x={x} y={bandTop - 16} textAnchor="middle" fontSize={turn ? 9 : 11} fill={INK}>
              {row.no}
            </text>
            <line x1={x} y1={bandTop - 12} x2={x} y2={bandBottom + 6} stroke={INK} strokeWidth={0.7} />
            <text x={x + 3} y={bandBottom + 34} textAnchor="middle" fontSize={turn ? 9 : 11} fill={INK} transform={`rotate(-90 ${x + 3} ${bandBottom + 34})`}>
              {row.depth.toFixed(2)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function Legend() {
  const x = RIGHT.x + 20;
  const w = RIGHT.w - 40;
  const top = 200;
  const rowH = 34;
  const cols = [x, x + 90, x + 210, x + w];
  const pipeRows = (Object.entries(PIPE_COLOURS) as [string, string][]).map(([size, colour]) => ({ size, colour }));
  const rows: { mark: string; name: string; symbol: (cx: number, cy: number) => ReactNode }[] = [
    { mark: "C", name: "COUPLER", symbol: (cx, cy) => <rect x={cx - 12} y={cy - 6} width={24} height={12} fill={INK} /> },
    { mark: "R", name: "REDUCER", symbol: (cx, cy) => <polygon points={`${cx - 10},${cy - 9} ${cx + 10},${cy - 4} ${cx + 10},${cy + 4} ${cx - 10},${cy + 9}`} fill={INK} /> },
    { mark: "T", name: "TEE", symbol: (cx, cy) => <path d={`M${cx - 10} ${cy}h20M${cx} ${cy}v-12M${cx - 8} ${cy - 12}h16`} stroke={INK} strokeWidth={4} /> },
    { mark: "S", name: "SADDLE", symbol: (cx, cy) => <path d={`M${cx - 12} ${cy + 8}a12 12 0 0 1 24 0M${cx} ${cy - 4}v-10`} fill="none" stroke={INK} strokeWidth={4} /> },
    { mark: "TF", name: "TRANSITION FITTING", symbol: (cx, cy) => <rect x={cx - 6} y={cy - 12} width={12} height={24} fill="#fff" stroke={INK} strokeWidth={2} /> },
    { mark: "EL", name: "ELBOW", symbol: () => null },
    { mark: "EC", name: "ENDCAP", symbol: () => null },
    { mark: "GT", name: "GATE", symbol: () => null },
    { mark: "BW", name: "BOUNDARY WALL", symbol: (cx, cy) => <rect x={cx - 32} y={cy - 6} width={64} height={12} fill="#9ca3af" stroke={INK} /> },
    { mark: "VLV", name: "VALVE", symbol: (cx, cy) => <path d={`M${cx - 16} ${cy - 8}l16 8l-16 8zM${cx + 16} ${cy - 8}l-16 8l16 8z`} fill="#fff" stroke={INK} strokeWidth={1.5} /> },
    { mark: "OFF", name: "OFFSET", symbol: (cx, cy) => <path d={`M${cx - 30} ${cy}h22M${cx + 30} ${cy}h-22M${cx - 8} ${cy - 10}v20M${cx + 8} ${cy - 10}v20`} stroke={INK} strokeWidth={1.5} /> },
    { mark: "SM", name: "STONE MARKER", symbol: (cx, cy) => <rect x={cx - 8} y={cy - 10} width={16} height={20} rx={7} fill="#fff" stroke={INK} strokeWidth={1.5} /> },
    { mark: "PLT", name: "PLATE MARKER", symbol: (cx, cy) => <rect x={cx - 10} y={cy - 8} width={20} height={16} fill="#fff" stroke={INK} strokeWidth={1.5} /> },
    { mark: "RD", name: "ROAD", symbol: (cx, cy) => <path d={`M${cx - 30} ${cy - 6}h60M${cx - 30} ${cy}h60M${cx - 30} ${cy + 6}h60`} stroke={INK} strokeWidth={1.2} /> },
    { mark: "EP", name: "ELECTRIC POLE", symbol: (cx, cy) => <PoleCross x={cx} y={cy - 4} label="" /> },
    { mark: "HDPE", name: "HDPE PIPE", symbol: (cx, cy) => <rect x={cx - 30} y={cy - 6} width={60} height={12} fill="none" stroke={INK} strokeDasharray="5 3" /> },
  ];
  const pipeH = 24 * pipeRows.length + 8;
  return (
    <g fontSize={17} fill={INK}>
      <text x={x + w / 2} y={top - 12} textAnchor="middle" fontSize={22} textDecoration="underline">
        LEGEND
      </text>
      <rect x={x} y={top} width={w} height={rowH + pipeH + rowH * rows.length} fill="none" stroke={INK} strokeWidth={1.5} />
      {cols.slice(1, -1).map((cx) => (
        <line key={cx} x1={cx} y1={top} x2={cx} y2={top + rowH + pipeH + rowH * rows.length} stroke={INK} />
      ))}
      <text x={(cols[0] + cols[1]) / 2} y={top + 26} textAnchor="middle">MARK</text>
      <text x={(cols[1] + cols[2]) / 2} y={top + 26} textAnchor="middle">SYMBOL</text>
      <text x={(cols[2] + cols[3]) / 2} y={top + 26} textAnchor="middle">NAME OF ITEM</text>
      <line x1={x} y1={top + rowH} x2={x + w} y2={top + rowH} stroke={INK} />
      <text x={(cols[0] + cols[1]) / 2} y={top + rowH + pipeH / 2 + 6} textAnchor="middle">P</text>
      {pipeRows.map((pipe, index) => (
        <g key={pipe.size}>
          <line x1={cols[1] + 20} y1={top + rowH + 16 + index * 24} x2={cols[2] - 20} y2={top + rowH + 16 + index * 24} stroke={pipe.colour} strokeWidth={3} />
          <text x={(cols[2] + cols[3]) / 2} y={top + rowH + 22 + index * 24} textAnchor="middle">
            Ø{pipe.size}MM PIPE
          </text>
        </g>
      ))}
      {rows.map((row, index) => {
        const rowTop = top + rowH + pipeH + index * rowH;
        return (
          <g key={row.mark}>
            <line x1={x} y1={rowTop} x2={x + w} y2={rowTop} stroke={INK} />
            <text x={(cols[0] + cols[1]) / 2} y={rowTop + 23} textAnchor="middle">
              {row.mark}
            </text>
            {row.symbol((cols[1] + cols[2]) / 2, rowTop + rowH / 2)}
            <text x={(cols[2] + cols[3]) / 2} y={rowTop + 23} textAnchor="middle">
              {row.name}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function Bom({ line, shots }: { line: MdpeLine; shots: HddShot[] }) {
  const bom = billOfMaterials(line, shots);
  const x = RIGHT.x + 20;
  const w = RIGHT.w - 40;
  const top = 930;
  const rowH = 16;
  const cols = [x, x + 150, x + 300, x + w];
  const sections: { head: [string, string, string]; rows: BomRow[] }[] = [
    { head: ["PARTICULAR", "SIZE(mm)", "LENGTH(mtrs.)"], rows: [...bom.pipes, ...bom.others] },
    { head: ["FITTINGS", "SIZE(mm)", "QUANTITY(Nos.)"], rows: [...bom.fittings, ...bom.markers] },
  ];
  let y = top + 30;
  const out: ReactNode[] = [];
  for (const section of sections) {
    out.push(
      <g key={section.head[0]}>
        <line x1={x} y1={y} x2={x + w} y2={y} stroke={INK} />
        {section.head.map((head, index) => (
          <text key={head} x={(cols[index] + cols[index + 1]) / 2} y={y + 14} textAnchor="middle" fontSize={13}>
            {head}
          </text>
        ))}
      </g>,
    );
    y += rowH;
    let index = 0;
    while (index < section.rows.length) {
      const group = section.rows[index].group;
      const count = section.rows.slice(index).findIndex((row) => row.group !== group);
      const span = count < 0 ? section.rows.length - index : count;
      out.push(
        <g key={`${group}-${index}`}>
          <line x1={x} y1={y} x2={x + w} y2={y} stroke={INK} />
          <text x={(cols[0] + cols[1]) / 2} y={y + (span * rowH) / 2 + 5} textAnchor="middle" fontSize={12}>
            {group}
          </text>
          {section.rows.slice(index, index + span).map((row, offset) => (
            <g key={offset}>
              {offset ? <line x1={cols[1]} y1={y + offset * rowH} x2={x + w} y2={y + offset * rowH} stroke={INK} strokeWidth={0.6} /> : null}
              <text x={(cols[1] + cols[2]) / 2} y={y + offset * rowH + 13} textAnchor="middle" fontSize={12}>
                {row.size}
              </text>
              <text x={(cols[2] + cols[3]) / 2} y={y + offset * rowH + 13} textAnchor="middle" fontSize={12}>
                {row.value}
              </text>
            </g>
          ))}
        </g>,
      );
      y += span * rowH;
      index += span;
    }
  }
  return (
    <g fill={INK}>
      <rect x={x} y={top} width={w} height={y - top} fill="none" stroke={INK} strokeWidth={1.5} />
      <text x={x + w / 2} y={top + 21} textAnchor="middle" fontSize={17} textDecoration="underline">
        BILL OF MATERIALS
      </text>
      {cols.slice(1, -1).map((cx) => (
        <line key={cx} x1={cx} y1={top + 30} x2={cx} y2={y} stroke={INK} />
      ))}
      {out}
    </g>
  );
}

function Notes({ notes }: { notes?: string[] }) {
  const lines = notes?.filter((note) => note.trim()).length ? notes.filter((note) => note.trim()) : ["PIPE SIZES ARE IN MILLIMETERS.", "ALL DIMENSIONS ARE IN METERS, UNLESS OTHERWISE SPECIFIED."];
  const x = RIGHT.x + 24;
  const y = 1735;
  return (
    <g fill={INK}>
      <text x={x} y={y} fontSize={20} fontWeight={700}>
        GENERAL NOTES
      </text>
      {lines.map((note, index) => (
        <text key={index} x={x} y={y + 24 + index * 19} fontSize={13}>
          {index + 1}. {note.toUpperCase()}
        </text>
      ))}
    </g>
  );
}

function TitleBlock({
  line,
  project,
  size,
  place,
}: {
  line: MdpeLine;
  project?: Pick<Project, "name" | "client" | "consultant" | "contractor">;
  size: string;
  place: string;
}) {
  const graph = line.graph ?? {};
  const x = RIGHT.x;
  const w = RIGHT.w;
  const top = GRAPH_SHEET.height - M - 330;
  const strip = 60;
  const inner = w - strip;
  const subject = `AS GRAPH DRAWING OF ${size ? `Ø${size}MM ` : ""}MDPE GAS PIPE LINE NETWORK LAYING AT ${(place || line.name).toUpperCase()}`;
  const rows: { label: string; value: string; h: number }[] = [
    { label: "", value: subject, h: 56 },
    { label: "CLIENT:-", value: project?.client ?? "", h: 44 },
    { label: "PMC:-", value: project?.consultant ?? "", h: 44 },
    { label: "VENDOR:-", value: project?.contractor ?? "", h: 44 },
    { label: "PROJECT:-", value: "CITY GAS DISTRIBUTION PROJECT.", h: 44 },
  ];
  let y = top + 60;
  const cells = [
    ["SIZE", "A1"],
    ["SHEET", graph.sheetNo || "01 OF 01"],
    ["SCALE", graph.scale || "NTS"],
    ["DRAWING NO", graph.drawingNo || ""],
    ["REV", graph.rev || "00"],
  ];
  const widths = [0.12, 0.18, 0.14, 0.44, 0.12];
  return (
    <g fill={INK}>
      <rect x={x} y={top} width={w} height={GRAPH_SHEET.height - M - top} fill="none" stroke={INK} strokeWidth={2} />
      <line x1={x + inner} y1={top} x2={x + inner} y2={GRAPH_SHEET.height - M} stroke={INK} strokeWidth={1.5} />
      <text x={x + inner + strip / 2} y={top + 165} textAnchor="middle" fontSize={40} fontWeight={700} transform={`rotate(-90 ${x + inner + strip / 2} ${top + 165})`}>
        AS GRAPH
      </text>
      {/* Revisions. */}
      {["REV", "DATE", "DESCRIPTION", "DRAWN", "CHECKED", "APPROVED"].map((head, index, all) => (
        <text key={head} x={x + (inner / all.length) * (index + 0.5)} y={top + 50} textAnchor="middle" fontSize={11}>
          {head}
        </text>
      ))}
      <line x1={x} y1={top + 30} x2={x + inner} y2={top + 30} stroke={INK} strokeWidth={0.7} />
      <line x1={x} y1={top + 60} x2={x + inner} y2={top + 60} stroke={INK} />
      {rows.map((row) => {
        const rowTop = y;
        y += row.h;
        const lines = wrap(row.value, row.label ? 34 : 46);
        return (
          <g key={row.label || "subject"}>
            <line x1={x} y1={y} x2={x + inner} y2={y} stroke={INK} />
            {row.label ? (
              <text x={x + 8} y={rowTop + 26} fontSize={12}>
                {row.label}
              </text>
            ) : null}
            {lines.slice(0, 2).map((text, index) => (
              <text key={index} x={row.label ? x + inner / 2 + 40 : x + inner / 2} y={rowTop + (lines.length > 1 ? 20 : 28) + index * 18} textAnchor="middle" fontSize={row.label ? 15 : 13}>
                {text}
              </text>
            ))}
          </g>
        );
      })}
      {cells.map(([label, value], index) => {
        const cx = x + widths.slice(0, index).reduce((acc, part) => acc + part * inner, 0);
        const cw = widths[index] * inner;
        return (
          <g key={label}>
            {index ? <line x1={cx} y1={y} x2={cx} y2={GRAPH_SHEET.height - M} stroke={INK} /> : null}
            <text x={cx + cw / 2} y={y + 16} textAnchor="middle" fontSize={11}>
              {label}
            </text>
            <text x={cx + cw / 2} y={y + 36} textAnchor="middle" fontSize={value.length > 20 ? 10 : 13} fontWeight={700}>
              {value}
            </text>
          </g>
        );
      })}
    </g>
  );
}

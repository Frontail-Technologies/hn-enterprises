import type { ReactNode, Ref } from "react";
import type { Project } from "@/features/projects/types/project.types";
import {
  AXIS_X,
  SHEET,
  defaultNotes,
  distanceScale,
  metres,
  paperScale,
  pxPerMetre,
  roadShape,
  placeLandmarks,
  profileRows,
  sheetTitle,
  shotFigures,
  type PlacedLandmark,
  type ProfileRow,
} from "./hdd";
import type { HddShot, MdpeLine } from "./types";

/**
 * The A3 landscape HDD bore plan sheet, laid out like the client's "Hdd profile" drawing: title,
 * plan view along the road, ground profile with the rod table, bore parameters, notes, bore-hole
 * section, symbols and the title block. Everything is drawn from the shot's data.
 */

const FONT = "Arial, Helvetica, sans-serif";
const TYPE = "'Courier New', Courier, monospace";
const INK = "#111827";
const MUTED = "#4b5563";
const ROAD = "#dc2626";
const PIPE = "#1d4ed8";
const HOUSE = "#ea580c";
const GROUND = "#15803d";
const DRAIN = "#0e7490";
/** Road surface colours on the plan (and in the symbols). */
const ROAD_FILL = { bitumen: "#f3f4f6", rcc: "#e5e7eb", paver: "#fce7f3", highway: "#e5e7eb", earth: "#fef3c7" } as const;

const M = 30;
const RIGHT = { x: 1180, w: SHEET.width - M - 1180 };
const PLAN = { roadTop: 300, roadBottom: 362 };
const PROFILE = { dim1: 494, dim2: 522, gl: 590, deepest: 760 };
const TABLE = { top: 790, rowH: 26, labelX: 60, rightEnd: RIGHT.x - 18 };

export type HddSheetShot = Pick<
  HddShot,
  "shotNo" | "date" | "pipeSize" | "chainageFrom" | "chainageTo" | "entryLat" | "entryLng" | "exitLat" | "exitLng" | "rodLengthMetres" | "rods" | "params" | "plan" | "sheet"
>;

const paperDate = (value: string | null | undefined) => {
  if (!value) return "";
  const [year, month, day] = value.slice(0, 10).split("-");
  return year && month && day ? `${day}.${month}.${year}` : value;
};

/** Splits text into lines of about `width` characters. */
function wrap(text: string, width: number) {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (current && (current + " " + word).length > width) {
      lines.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

const coordinate = (lat: string | null, lng: string | null) => (lat && lng ? `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}` : "");

export function HddSheet({
  shot,
  line,
  project,
  svgRef,
  className,
}: {
  shot: HddSheetShot;
  line?: Pick<MdpeLine, "name" | "location" | "area" | "pipeSize">;
  project?: Pick<Project, "name" | "client" | "consultant" | "contractor">;
  svgRef?: Ref<SVGSVGElement>;
  className?: string;
}) {
  const rodLength = Number(shot.rodLengthMetres) || 3;
  const rows = profileRows(shot.rods, rodLength);
  const figures = shotFigures(rows);
  const length = Math.max(figures.drillingLength, rodLength);
  // The HDD length written on the drill sheet, else where the last rod ends.
  const drilling = shot.params.drillingLength?.trim() || metres(figures.drillingLength);
  const toX = distanceScale(length);
  const size = shot.pipeSize || line?.pipeSize || "";
  const pipeName = shot.params.carrierPipe?.trim() || (size ? `Ø${size}MM MDPE PIPE` : "MDPE PIPE");
  const title = sheetTitle(shot, line);
  const depthScale = profileRatio(shot.sheet.profileScale, rows, length).pxPerM;
  const gl = groundLevel(figures.maxDepth, depthScale);
  // Half the room between the plan's lowest things (about y 470) and the profile's top dimension.
  const planShift = Math.round(Math.max(0, Math.min(120, (gl - 96 - 30 - 470) / 2)));
  const typedNotes = (shot.sheet.notes ?? []).map((note) => note.trim()).filter(Boolean);
  const notes = typedNotes.length ? typedNotes : defaultNotes(size);

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${SHEET.width} ${SHEET.height}`}
      className={className}
      fontFamily={FONT}
      role="img"
      aria-label={`HDD bore plan, shot ${shot.shotNo}`}
    >
      <rect width={SHEET.width} height={SHEET.height} fill="#fff" />
      <rect x={M / 2} y={M / 2} width={SHEET.width - M} height={SHEET.height - M} fill="none" stroke={INK} strokeWidth={1} />
      <rect x={M} y={M} width={SHEET.width - 2 * M} height={SHEET.height - 2 * M} fill="none" stroke={INK} strokeWidth={1.6} />
      <line x1={RIGHT.x} y1={M} x2={RIGHT.x} y2={SHEET.height - M} stroke={INK} strokeWidth={1.2} />

      <NorthBox planScale={paperScale(pxPerMetre(length))} profileScale={profileRatio(shot.sheet.profileScale, rows, length)} />
      <g fontFamily={TYPE} textAnchor="middle" fill={INK}>
        {title.map((text, index) => (
          <text key={index} x={(190 + RIGHT.x) / 2} y={78 + index * 32} fontSize={26}>
            {text}
          </text>
        ))}
      </g>
      <text x={(190 + RIGHT.x) / 2} y={204} textAnchor="middle" fontSize={11} fontWeight={700} fill={MUTED}>
        {[
          shot.shotNo ? `SHOT NO. ${shot.shotNo}` : "",
          shot.date ? `DATE ${paperDate(shot.date)}` : "",
          coordinate(shot.entryLat, shot.entryLng) ? `ENTRY ${coordinate(shot.entryLat, shot.entryLng)}` : "",
          coordinate(shot.exitLat, shot.exitLng) ? `EXIT ${coordinate(shot.exitLat, shot.exitLng)}` : "",
        ]
          .filter(Boolean)
          .join("     ")}
      </text>

      {/* The plan moves down into the room a shallow (to scale) profile leaves, so the sheet has no empty band. */}
      <g transform={`translate(0 ${planShift})`}>
        <PlanView shot={shot} length={length} pipeName={pipeName} drilling={drilling} />
      </g>
      <ProfileView rows={rows} figures={figures} toX={toX} pipeName={pipeName} params={shot.params} drilling={drilling} depthScale={depthScale} gl={gl} />
      <RodTable rows={rows} toX={toX} />
      <text x={(AXIS_X.left + AXIS_X.right) / 2} y={928} textAnchor="middle" fontFamily={TYPE} fontSize={18} fill={INK}>
        GROUND PROFILE
      </text>
      <PipeDetail pipeName={pipeName} />
      <IssueRecord rev={shot.sheet.rev || "00"} date={paperDate(shot.date)} stage={shot.sheet.stage === "as_built" ? "AS-BUILT" : "PROPOSED"} />

      <ParamsTable shot={shot} figures={figures} pipeName={pipeName} drilling={drilling} />
      <Notes notes={notes} />
      <BoreSection reaming={shot.params.reamingHole} pipeName={pipeName} />
      <Legend />
      <TitleBlock shot={shot} line={line} project={project} title={title} />
    </svg>
  );
}

/**
 * The profile's depth scale: px per metre down, and the ratio it prints. "2" (the drawing's
 * VERTICAL 2 : HORIZONTAL 1) unless the bore would not fit; then as much as fits, printed as it is.
 */
function profileRatio(choice: string | undefined, rows: ProfileRow[], length: number) {
  const horizontal = pxPerMetre(length);
  const deepest = Math.max(rows.length ? Math.max(...rows.map((row) => row.depth)) : 0, 0.5);
  const room = (PROFILE.deepest - PROFILE.gl) / deepest;
  if (choice === "fit") return { pxPerM: Math.min(room, 90), label: "NOT TO SCALE" };
  const wanted = horizontal * (Number(choice) || 2);
  const pxPerM = Math.min(wanted, room);
  const ratio = Math.round((pxPerM / horizontal) * 10) / 10;
  return { pxPerM, label: `VERTICAL ${ratio} : HORIZONTAL 1` };
}

function NorthBox({ planScale, profileScale }: { planScale: string; profileScale: { label: string } }) {
  // An eight-point compass rose (red main points, green between), as on the client's drawing.
  const point = (angle: number, long: number, color: string) => {
    const r = (angle * Math.PI) / 180;
    const [dx, dy] = [Math.sin(r), -Math.cos(r)];
    const [nx, ny] = [-dy, dx];
    const w = long > 30 ? 7 : 5;
    return (
      <polygon
        key={angle}
        points={`${dx * long},${dy * long} ${nx * w},${ny * w} 0,0 ${-nx * w},${-ny * w}`}
        fill={color}
        stroke={INK}
        strokeWidth={0.6}
      />
    );
  };
  return (
    <g>
      <rect x={M} y={M} width={160} height={140} fill="none" stroke={INK} strokeWidth={1} />
      <g transform="translate(110 78) scale(0.85)">
        {[45, 135, 225, 315].map((angle) => point(angle, 26, "#22c55e"))}
        {[0, 90, 180, 270].map((angle) => point(angle, 40, angle === 0 ? ROAD : "#facc15"))}
        <circle r={4} fill="#fff" stroke={INK} strokeWidth={0.8} />
        <text y={-46} textAnchor="middle" fontSize={14} fontWeight={700} fill={ROAD}>
          N
        </text>
      </g>
      <g fontSize={8} fill={MUTED} textAnchor="middle">
        <text x={M + 80} y={M + 118}>
          PLAN {planScale} (A3)
        </text>
        <text x={M + 80} y={M + 130}>
          PROFILE {profileScale.label}
        </text>
      </g>
    </g>
  );
}

function PlanView({ shot, length, pipeName, drilling }: { shot: HddSheetShot; length: number; pipeName: string; drilling: string }) {
  const placed = placeLandmarks(shot.plan.landmarks, length);
  const road = roadShape(shot.plan.bends, length);
  const mid = (PLAN.roadTop + PLAN.roadBottom) / 2;
  const pipeY = mid + 14;
  const roadLabel = shot.plan.roadName?.trim();
  const start = 60;
  const end = RIGHT.x - 20;
  /** A line along the road, `base` px from the top of the sheet where the road is level. */
  const along = (base: number, from = start, to = end) => {
    const xs: number[] = [];
    for (let x = from; x < to; x += 6) xs.push(x);
    xs.push(to);
    return xs.map((x, index) => `${index ? "L" : "M"}${x.toFixed(1)} ${(base + road.at(x)).toFixed(1)}`).join(" ");
  };
  const pit = (x: number) => ({ x, y: pipeY + road.at(x), angle: road.angle(x) });
  const entry = pit(AXIS_X.left);
  const exit = pit(AXIS_X.right);
  const labelX = (AXIS_X.left + AXIS_X.right) / 2;
  return (
    <g>
      {/* Road surface, edges and centre line, following the bends. */}
      {shot.plan.roadKind ? <path d={roadSurface(along, PLAN.roadTop, PLAN.roadBottom, start, end)} fill={ROAD_FILL[shot.plan.roadKind]} /> : null}
      <path d={along(PLAN.roadTop)} fill="none" stroke={ROAD} strokeWidth={1.4} />
      <path d={along(PLAN.roadBottom)} fill="none" stroke={ROAD} strokeWidth={1.4} />
      <path d={along(mid)} fill="none" stroke={INK} strokeWidth={1} strokeDasharray="22 10" />
      {roadLabel ? (
        <text x={72} y={PLAN.roadTop + 15 + road.at(72)} fontSize={12} fontStyle="italic" fontWeight={700} fill={INK} transform={`rotate(${road.angle(140)} 72 ${PLAN.roadTop + road.at(72)})`}>
          {roadLabel.toUpperCase()}
        </text>
      ) : null}

      {/* The bore along the road, pit to pit. */}
      <path d={along(pipeY, AXIS_X.left, AXIS_X.right)} fill="none" stroke={PIPE} strokeWidth={4} />
      <text x={labelX} y={mid - 7 + road.at(labelX)} textAnchor="middle" fontSize={12} fontStyle="italic" fill={PIPE} transform={`rotate(${road.angle(labelX)} ${labelX} ${mid - 7 + road.at(labelX)})`}>
        {pipeName.replace(/ PIPE$/, " GAS PIPELINE")} (HDD {drilling} M)
      </text>
      <g transform={`rotate(${entry.angle} ${entry.x} ${entry.y})`}>
        <Pit x={entry.x} y={entry.y} />
        <text x={entry.x - 14} y={entry.y + 4} textAnchor="end" fontSize={10} fontWeight={700} fill={INK}>
          ENTRY PIT
        </text>
      </g>
      <g transform={`rotate(${exit.angle} ${exit.x} ${exit.y})`}>
        <Pit x={exit.x} y={exit.y} />
        <text x={exit.x + 14} y={exit.y + 4} fontSize={10} fontWeight={700} fill={INK}>
          EXIT PIT
        </text>
      </g>

      {/* Things beside the road sit on its edge and turn with it. */}
      {placed.map((landmark) => {
        const edge = landmark.side === "above" ? PLAN.roadTop : PLAN.roadBottom;
        const dy = road.at(landmark.x);
        return (
          <g key={landmark.id} transform={`rotate(${road.angle(landmark.x)} ${landmark.x} ${edge + dy}) translate(0 ${dy})`}>
            <Landmark landmark={landmark} />
          </g>
        );
      })}
    </g>
  );
}

/** The road's surface: along the top edge, back along the bottom edge. */
function roadSurface(along: (base: number, from?: number, to?: number) => string, top: number, bottom: number, start: number, end: number) {
  const upper = along(top, start, end);
  const lower = along(bottom, start, end)
    .split(/(?=[ML])/)
    .map((part) => part.trim().replace(/^[ML]/, ""))
    .reverse()
    .map((point) => `L${point}`)
    .join(" ");
  return `${upper} ${lower} Z`;
}

function Pit({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x - 9} y={y - 7} width={18} height={14} fill="#fff" stroke={INK} strokeWidth={1.4} />
      <line x1={x - 9} y1={y - 7} x2={x + 9} y2={y + 7} stroke={INK} strokeWidth={1.2} />
      <line x1={x - 9} y1={y + 7} x2={x + 9} y2={y - 7} stroke={INK} strokeWidth={1.2} />
    </g>
  );
}

/** A landmark beside the road: its symbol, with the label on the side away from the road. */
function Landmark({ landmark }: { landmark: PlacedLandmark }) {
  const above = landmark.side === "above";
  const edge = above ? PLAN.roadTop : PLAN.roadBottom;
  const out = above ? -1 : 1;
  // Its spot: 12 px off the road, a second row 44 px further out.
  const near = edge + out * (12 + landmark.row * 44);
  const label = landmark.label.toUpperCase();
  const x = landmark.x;
  const labelY = (offset: number) => near + out * offset + (above ? 0 : 9);

  switch (landmark.kind) {
    case "house":
    case "shop":
    case "plot":
    case "other": {
      const width = Math.min(130, Math.max(58, label.length * 6.2 + 12));
      const height = 30;
      const top = above ? near - height : near;
      const lines = wrap(label, Math.floor(width / 6.2));
      return (
        <g>
          <rect
            x={x - width / 2}
            y={top}
            width={width}
            height={height}
            fill="#fff"
            stroke={landmark.kind === "plot" ? MUTED : HOUSE}
            strokeWidth={1.3}
            strokeDasharray={landmark.kind === "plot" ? "6 4" : undefined}
          />
          {lines.slice(0, 2).map((text, index) => (
            <text key={index} x={x} y={top + (lines.length > 1 ? 13 + index * 11 : 19)} textAnchor="middle" fontSize={9} fontFamily={TYPE} fill={landmark.kind === "plot" ? MUTED : HOUSE}>
              {text}
            </text>
          ))}
        </g>
      );
    }
    case "wall":
      return (
        <g>
          <line x1={x - 50} y1={near} x2={x + 50} y2={near} stroke={INK} strokeWidth={2.2} />
          {[-40, -20, 0, 20, 40].map((dx) => (
            <line key={dx} x1={x + dx} y1={near} x2={x + dx + 6} y2={near + out * 6} stroke={INK} strokeWidth={1} />
          ))}
          <text x={x} y={labelY(16)} textAnchor="middle" fontSize={9} fontFamily={TYPE} fill={INK}>
            {label}
          </text>
        </g>
      );
    case "gate":
      return (
        <g>
          <GateMark x={x} y={near} out={out} />
          <text x={x} y={labelY(16)} textAnchor="middle" fontSize={9} fontFamily={TYPE} fill={INK}>
            {label}
          </text>
        </g>
      );
    case "worship":
    case "petrol":
    case "hospital": {
      const cy = near + out * 12;
      const Mark = landmark.kind === "worship" ? WorshipMark : landmark.kind === "petrol" ? PetrolMark : HospitalMark;
      return (
        <g>
          <Mark x={x} y={cy} />
          <text x={x} y={labelY(30)} textAnchor="middle" fontSize={9} fontFamily={TYPE} fill={landmark.kind === "hospital" ? ROAD : INK}>
            {label}
          </text>
        </g>
      );
    }
    case "pole":
      return (
        <g>
          <PoleMark x={x} y={near + out * 6} />
          <text x={x} y={labelY(22)} textAnchor="middle" fontSize={9} fontFamily={TYPE} fill={INK}>
            {label}
          </text>
        </g>
      );
    case "drain":
      return (
        <g>
          <line x1={x - 45} y1={near} x2={x + 45} y2={near} stroke={DRAIN} strokeWidth={1.4} />
          <line x1={x - 45} y1={near + out * 6} x2={x + 45} y2={near + out * 6} stroke={DRAIN} strokeWidth={1.4} />
          <text x={x} y={labelY(20)} textAnchor="middle" fontSize={9} fontFamily={TYPE} fill={DRAIN}>
            {label}
          </text>
        </g>
      );
    case "culvert":
      return (
        <g>
          <text x={x} y={near + out * 8 + 6} textAnchor="middle" fontSize={20} fontWeight={700} fill={INK}>
            ) (
          </text>
          <text x={x} y={labelY(26)} textAnchor="middle" fontSize={9} fontFamily={TYPE} fill={INK}>
            {label}
          </text>
        </g>
      );
    case "tree":
      return (
        <g>
          <TreeMark x={x} y={near + out * 10} />
          <text x={x} y={labelY(26)} textAnchor="middle" fontSize={9} fontFamily={TYPE} fill={GROUND}>
            {label}
          </text>
        </g>
      );
  }
}

/** A dimension line with arrows and its text in the middle. */
function Dimension({ x1, x2, y, text }: { x1: number; x2: number; y: number; text: string }) {
  const mid = (x1 + x2) / 2;
  const half = text.length * 3.4 + 10;
  return (
    <g stroke={INK} strokeWidth={0.9} fill={INK}>
      <line x1={x1} y1={y} x2={mid - half} y2={y} />
      <line x1={mid + half} y1={y} x2={x2} y2={y} />
      <polygon points={`${x1},${y} ${x1 + 9},${y - 3} ${x1 + 9},${y + 3}`} stroke="none" />
      <polygon points={`${x2},${y} ${x2 - 9},${y - 3} ${x2 - 9},${y + 3}`} stroke="none" />
      <text x={mid} y={y + 4} textAnchor="middle" fontSize={11} fontFamily={TYPE} stroke="none">
        {text}
      </text>
    </g>
  );
}

/** The ground line: just above the rod table, as on the drawing (a shallow bore leaves no gap under it). */
function groundLevel(maxDepth: number, depthScale: number) {
  return Math.max(PROFILE.gl, Math.min(TABLE.top - 34 - Math.max(maxDepth, 0.5) * depthScale, 740));
}

function ProfileView({
  rows,
  figures,
  toX,
  pipeName,
  params,
  drilling,
  depthScale,
  gl,
}: {
  rows: ProfileRow[];
  figures: ReturnType<typeof shotFigures>;
  toX: (metres: number) => number;
  pipeName: string;
  params: HddSheetShot["params"];
  drilling: string;
  depthScale: number;
  gl: number;
}) {
  const deepest = Math.max(figures.maxDepth, 0.5);
  const scale = depthScale;
  const dim1 = gl - 96;
  const dim2 = gl - 68;
  const y = (depth: number) => gl + depth * scale;
  // As the drill sheet's depth graph: one point per rod reading.
  const points = [...rows.map((row) => [toX(row.cumulative), y(row.depth)] as const)];
  const ticks: number[] = [];
  // Depth marks at least 14 px apart.
  const stepM = [0.5, 1, 2, 5, 10].find((step) => step * scale >= 14) ?? 10;
  for (let depth = stepM; depth <= deepest + 1e-6; depth += stepM) ticks.push(Math.round(depth * 10) / 10);
  const last = rows.at(-1);
  const midRow = rows[Math.floor(rows.length / 2)];
  const boreLength = last?.cumulative ?? 0;
  const horizontal = params.horizontalLength?.trim() ?? "";
  // The entry / exit legs as typed (the drawing's "10.80" either side); not typed, the
  // horizontal length is drawn in the middle with no numbers on the legs.
  const drilled = Number(drilling) || boreLength;
  const entryLeg = Number(params.entryLeg) || 0;
  const exitLeg = Number(params.exitLeg) || 0;
  const spare = Number(horizontal) > 0 && Number(horizontal) < drilled ? (drilled - Number(horizontal)) / 2 : 0;
  const toBore = (metres: number) => (metres / (drilled || 1)) * boreLength;
  const scaleLeg = (leg: number) => Math.min(toBore(leg), boreLength / 3);
  const startAt = scaleLeg(entryLeg || spare);
  const endAt = boreLength - scaleLeg(exitLeg || spare);
  /** Where the bore is at distance `metres` (between the readings). */
  const boreY = (metres: number) => {
    const all = [{ cumulative: 0, depth: 0 }, ...rows];
    const next = all.findIndex((row) => row.cumulative >= metres);
    if (next <= 0) return y(next === 0 ? 0 : all.at(-1)?.depth ?? 0);
    const [a, b] = [all[next - 1], all[next]];
    const t = (metres - a.cumulative) / (b.cumulative - a.cumulative || 1);
    return y(a.depth + (b.depth - a.depth) * t);
  };
  // Turning points: the bends end after the typed entry / exit curve lengths (the drawing's 31.26 / 30.57).
  const entryCurve = Number(params.entryCurveLength) || 0;
  const exitCurve = Number(params.exitCurveLength) || 0;
  const turnIn = entryCurve ? Math.min(startAt + toBore(entryCurve), boreLength) : 0;
  const turnOut = exitCurve ? Math.max(endAt - toBore(exitCurve), 0) : 0;
  const segmentLabel = (from: number, to: number, text: string | undefined) =>
    text?.trim() && to > from ? (
      <text x={(toX(from) + toX(to)) / 2} y={Math.max(boreY(from), boreY(to)) + 14} textAnchor="middle" fontSize={9} fill={INK}>
        {`\u2312${text.trim()}`}
      </text>
    ) : null;

  return (
    <g>
      <Dimension x1={AXIS_X.left} x2={AXIS_X.right} y={dim1} text={`DRILLING LENGTH = ${drilling}M`} />
      {horizontal ? (
        <g>
          <Dimension x1={toX(startAt)} x2={toX(endAt)} y={dim2} text={`HORIZONTAL CROSSING LENGTH = ${horizontal}M`} />
          {startAt > 0 ? <line x1={toX(startAt)} y1={dim2 - 8} x2={toX(startAt)} y2={gl} stroke={INK} strokeWidth={0.6} strokeDasharray="3 3" /> : null}
          {endAt < boreLength ? <line x1={toX(endAt)} y1={dim2 - 8} x2={toX(endAt)} y2={gl} stroke={INK} strokeWidth={0.6} strokeDasharray="3 3" /> : null}
          <g fontSize={9} fill={INK} textAnchor="middle">
            {params.entryLeg?.trim() ? (
              <text x={(AXIS_X.left + toX(startAt)) / 2} y={dim2 + 4}>
                {params.entryLeg.trim()}
              </text>
            ) : null}
            {params.exitLeg?.trim() ? (
              <text x={(toX(endAt) + toX(boreLength)) / 2} y={dim2 + 4}>
                {params.exitLeg.trim()}
              </text>
            ) : null}
          </g>
        </g>
      ) : null}
      <line x1={AXIS_X.left} y1={dim1 - 8} x2={AXIS_X.left} y2={gl} stroke={INK} strokeWidth={0.6} strokeDasharray="3 3" />
      <line x1={AXIS_X.right} y1={dim1 - 8} x2={AXIS_X.right} y2={gl} stroke={INK} strokeWidth={0.6} strokeDasharray="3 3" />

      {/* Ground level with its hatch. */}
      <line x1={60} y1={gl} x2={RIGHT.x - 20} y2={gl} stroke={GROUND} strokeWidth={1.6} />
      {Array.from({ length: Math.floor((RIGHT.x - 90) / 14) }, (_, index) => 66 + index * 14).map((hx) => (
        <line key={hx} x1={hx} y1={gl} x2={hx + 6} y2={gl - 6} stroke={GROUND} strokeWidth={0.8} />
      ))}
      <text x={64} y={gl - 10} fontSize={11} fontWeight={700} fill={GROUND}>
        GL
      </text>

      {/* Depth scale. */}
      {ticks.map((depth) => (
        <g key={depth}>
          <line x1={AXIS_X.left - 6} y1={y(depth)} x2={AXIS_X.left} y2={y(depth)} stroke={MUTED} strokeWidth={0.8} />
          <text x={AXIS_X.left - 10} y={y(depth) + 3} textAnchor="end" fontSize={8} fill={MUTED}>
            {depth.toFixed(1)}
          </text>
        </g>
      ))}
      {y(deepest) - gl > 60 ? (
        <text x={AXIS_X.left - 46} y={(gl + y(deepest)) / 2} fontSize={9} fill={MUTED} textAnchor="middle" transform={`rotate(-90 ${AXIS_X.left - 46} ${(gl + y(deepest)) / 2})`}>
          DEPTH (M)
        </text>
      ) : null}

      {/* Every rod's line from the ground down to its column in the table, as on the drawing. */}
      {rows.map((row) => (
        <line key={row.no} x1={toX(row.cumulative)} y1={gl} x2={toX(row.cumulative)} y2={TABLE.top} stroke="#94a3b8" strokeWidth={0.6} />
      ))}
      <path d={smoothPath([[toX(0), gl], ...points])} fill="none" stroke={PIPE} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />
      {/* Up from the last reading to the exit point on the ground (no reading there: dashed). */}
      {last && last.depth > 0.05 ? (
        <line x1={toX(last.cumulative)} y1={y(last.depth)} x2={toX(last.cumulative)} y2={gl} stroke={PIPE} strokeWidth={1.4} strokeDasharray="5 3" />
      ) : null}

      {/* Turning points and the curve lengths between them (as typed). */}
      {turnIn ? <circle cx={toX(turnIn)} cy={boreY(turnIn)} r={4} fill="#fff" stroke={INK} strokeWidth={1.2} /> : null}
      {turnOut ? <circle cx={toX(turnOut)} cy={boreY(turnOut)} r={4} fill="#fff" stroke={INK} strokeWidth={1.2} /> : null}
      {segmentLabel(startAt, turnIn, params.entryCurveLength)}
      {segmentLabel(turnIn || startAt, turnOut || endAt, params.middleLength)}
      {segmentLabel(turnOut, endAt, params.exitCurveLength)}

      {/* Entry / exit angles. */}
      {params.entryAngle?.trim() ? <AngleMark x={AXIS_X.left} gl={gl} side={-1} text={params.entryAngle.trim()} /> : null}
      {params.exitAngle?.trim() && last ? <AngleMark x={toX(last.cumulative)} gl={gl} side={1} text={params.exitAngle.trim()} /> : null}
      <text x={AXIS_X.left - 8} y={gl - 36} textAnchor="end" fontSize={9} fontWeight={700} fill={INK}>
        ENTRY POINT
      </text>
      <text x={AXIS_X.left - 8} y={gl - 26} textAnchor="end" fontSize={9} fontWeight={700} fill={INK}>
        OF ROAD
      </text>
      {last ? (
        <g>
          <text x={toX(last.cumulative) + 8} y={gl - 36} fontSize={9} fontWeight={700} fill={INK}>
            EXIT POINT
          </text>
          <text x={toX(last.cumulative) + 8} y={gl - 26} fontSize={9} fontWeight={700} fill={INK}>
            OF ROAD
          </text>
        </g>
      ) : null}

      {/* The pipe's name with a leader to the bore. */}
      {midRow ? (
        <g>
          <line x1={toX(midRow.cumulative)} y1={y(midRow.depth)} x2={toX(midRow.cumulative) - 60} y2={gl - 40} stroke={PIPE} strokeWidth={1} />
          <text x={toX(midRow.cumulative) - 64} y={gl - 44} textAnchor="end" fontSize={16} fontFamily={TYPE} fontWeight={700} fill={PIPE}>
            {pipeName.replace(/ PIPE$/, " GAS PIPELINE")}
          </text>
        </g>
      ) : null}

      {!rows.length ? (
        <text x={(AXIS_X.left + AXIS_X.right) / 2} y={gl + 70} textAnchor="middle" fontSize={14} fill={MUTED}>
          Add the rods (distance / depth) to draw the bore profile
        </text>
      ) : null}
    </g>
  );
}

/**
 * A smooth curve through every point (Catmull-Rom as cubic Béziers): the bore is drawn round,
 * like the drawing, and still passes exactly through each rod's reading.
 */
function smoothPath(points: (readonly [number, number])[]) {
  if (points.length < 2) return "";
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

/**
 * The drilling rig at the entry point, as on the drawing: its frame set at the entry angle on
 * tracks, standing on the ground, with "RIG LEVEL" under it.
 */
function RigMark({ x, gl, angle }: { x: number; gl: number; angle: number }) {
  const foot = x - 112;
  return (
    <g stroke={INK} strokeWidth={0.9}>
      <g transform={`rotate(${angle} ${foot + 22} ${gl - 6})`}>
        <rect x={foot} y={gl - 10} width={44} height={6} fill="#facc15" />
        <rect x={foot + 30} y={gl - 16} width={10} height={6} fill="#fff" />
      </g>
      <rect x={foot + 2} y={gl - 5} width={40} height={4} rx={2} fill={INK} />
      <text x={foot + 22} y={gl + 13} textAnchor="middle" fontSize={7} fill={INK} stroke="none">
        RIG LEVEL
      </text>
    </g>
  );
}

/**
 * The bore's angle at a pit, drawn outside it as on the drawing: the rig's line rising away from the
 * entry / exit point at the angle, an arc from the ground to it, and the angle.
 */
function AngleMark({ x, gl, side, text }: { x: number; gl: number; side: -1 | 1; text: string }) {
  const degrees = Math.min(Math.max(Number(text.replace(/[^0-9.]/g, "")) || 10, 3), 45);
  const angle = (degrees * Math.PI) / 180;
  const reach = 44;
  const [ex, ey] = [x + side * reach * Math.cos(angle), gl - reach * Math.sin(angle)];
  const r = 30;
  const [ax, ay] = [x + side * r * Math.cos(angle), gl - r * Math.sin(angle)];
  return (
    <g stroke={INK} strokeWidth={0.9} fill="none">
      <line x1={x} y1={gl} x2={ex} y2={ey} />
      <polygon points={`${ex},${ey} ${ex - side * 7},${ey + 1} ${ex - side * 5},${ey + 5}`} fill={INK} stroke="none" />
      <path d={`M${x + side * r} ${gl} A${r} ${r} 0 0 ${side < 0 ? 1 : 0} ${ax} ${ay}`} />
      <text x={ex + side * 4} y={ey - 4} textAnchor={side < 0 ? "end" : "start"} fontSize={11} fill={INK} stroke="none">
        {text}
      </text>
      {side < 0 ? <RigMark x={x} gl={gl} angle={degrees} /> : null}
    </g>
  );
}

/** Rod no / distance / depth / cumulative distance, one column per rod under its line on the profile (labels at both ends, as on the drawing). */
function RodTable({ rows, toX }: { rows: ProfileRow[]; toX: (metres: number) => number }) {
  const labels = ["ROD NO", "DISTANCE", "DEPTH FROM RIG LEVEL", "CUMULATIVE DISTANCE IN MTR"];
  const bottom = TABLE.top + TABLE.rowH * labels.length;
  const xs = rows.map((row) => toX(row.cumulative));
  const gap = rows.length > 1 ? Math.min(...xs.slice(1).map((x, index) => x - xs[index])) : 60;
  const turn = gap < 30;
  const fontSize = Math.max(6, Math.min(9, gap * 0.55));
  const values = (row: ProfileRow) => [String(row.no), metres(row.step), metres(row.depth), metres(row.cumulative, row.cumulative % 1 ? 2 : 0)];
  return (
    <g>
      <rect x={TABLE.labelX} y={TABLE.top} width={TABLE.rightEnd - TABLE.labelX} height={bottom - TABLE.top} fill="none" stroke={INK} strokeWidth={1} />
      <line x1={AXIS_X.left - 10} y1={TABLE.top} x2={AXIS_X.left - 10} y2={bottom} stroke={INK} strokeWidth={1} />
      <line x1={AXIS_X.right + 10} y1={TABLE.top} x2={AXIS_X.right + 10} y2={bottom} stroke={INK} strokeWidth={1} />
      {labels.map((label, index) => {
        const top = TABLE.top + index * TABLE.rowH;
        const lines = wrap(label, 22);
        return (
          <g key={label}>
            {index ? <line x1={TABLE.labelX} y1={top} x2={TABLE.rightEnd} y2={top} stroke={INK} strokeWidth={0.8} /> : null}
            {lines.map((text, line) => (
              <g key={line}>
                <text x={TABLE.labelX + 6} y={top + (lines.length > 1 ? 11 + line * 10 : 17)} fontSize={9} fill={INK}>
                  {text}
                </text>
                <text x={AXIS_X.right + 16} y={top + (lines.length > 1 ? 11 + line * 10 : 17)} fontSize={9} fill={INK}>
                  {text}
                </text>
              </g>
            ))}
          </g>
        );
      })}
      {rows.map((row, index) => {
        const x = xs[index];
        return (
          <g key={row.no}>
            {index < rows.length - 1 ? <line x1={(x + xs[index + 1]) / 2} y1={TABLE.top} x2={(x + xs[index + 1]) / 2} y2={bottom} stroke="#9ca3af" strokeWidth={0.5} /> : null}
            {values(row).map((value, line) => {
              const cy = TABLE.top + line * TABLE.rowH + TABLE.rowH / 2;
              return (
                <text
                  key={line}
                  x={x}
                  y={cy + (turn ? 0 : 3)}
                  textAnchor="middle"
                  dominantBaseline={turn ? "middle" : undefined}
                  fontSize={fontSize}
                  fill={INK}
                  transform={turn ? `rotate(-90 ${x} ${cy})` : undefined}
                >
                  {value}
                </text>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

function PipeDetail({ pipeName }: { pipeName: string }) {
  const x = 70;
  const y = 950;
  return (
    <g>
      <text x={x + 140} y={y} textAnchor="middle" fontSize={13} fontFamily={TYPE} fill={ROAD}>
        DEPTH AS PER PROFILE
      </text>
      <line x1={x} y1={y + 14} x2={x + 160} y2={y + 14} stroke={GROUND} strokeWidth={1.2} />
      <text x={x} y={y + 10} fontSize={8} fill={GROUND}>
        GL
      </text>
      <rect x={x + 20} y={y + 14} width={110} height={110} fill="none" stroke={GROUND} strokeWidth={1} />
      <circle cx={x + 75} cy={y + 76} r={34} fill="#fff" stroke={PIPE} strokeWidth={2} />
      <line x1={x + 109} y1={y + 76} x2={x + 160} y2={y + 76} stroke={INK} strokeWidth={0.8} />
      <text x={x + 164} y={y + 80} fontSize={12} fontFamily={TYPE} fill={ROAD}>
        {pipeName}
      </text>
    </g>
  );
}

function IssueRecord({ rev, date, stage }: { rev: string; date: string; stage: string }) {
  const x = 640;
  const y = 952;
  const w = RIGHT.x - 20 - x;
  const cols = [0.12, 0.14, 0.24, 0.1, 0.1, 0.18, 0.12];
  const heads = ["REV.No.", "DATE", "REVISIONS", "BY", "CHKD", "REVIEWED/ WITNESS", "APPD."];
  const xs = cols.reduce<number[]>((acc, part) => [...acc, acc.at(-1)! + part * w], [x]);
  const rowH = 22;
  return (
    <g>
      <rect x={x} y={y} width={w} height={rowH * 5} fill="none" stroke={INK} strokeWidth={1} />
      <text x={x + w / 2} y={y + 15} textAnchor="middle" fontSize={11} fontWeight={700} fill={INK}>
        {stage} DRAWING
      </text>
      {[1, 2, 3, 4].map((row) => (
        <line key={row} x1={x} y1={y + row * rowH} x2={x + w} y2={y + row * rowH} stroke={INK} strokeWidth={0.7} />
      ))}
      {xs.slice(1, -1).map((cx) => (
        <line key={cx} x1={cx} y1={y + rowH} x2={cx} y2={y + rowH * 5} stroke={INK} strokeWidth={0.7} />
      ))}
      {heads.map((head, index) => (
        <text key={head} x={(xs[index] + xs[index + 1]) / 2} y={y + rowH * 4 + 15} textAnchor="middle" fontSize={8} fill={INK}>
          {head}
        </text>
      ))}
      <text x={(xs[0] + xs[1]) / 2} y={y + rowH * 3 + 15} textAnchor="middle" fontSize={9} fill={INK}>
        {rev}
      </text>
      <text x={(xs[1] + xs[2]) / 2} y={y + rowH * 3 + 15} textAnchor="middle" fontSize={9} fill={INK}>
        {date}
      </text>
      <text x={(xs[2] + xs[3]) / 2} y={y + rowH * 3 + 15} textAnchor="middle" fontSize={9} fill={INK}>
        {stage === "AS-BUILT" ? "AS-BUILT" : "FOR APPROVAL"}
      </text>
      <text x={x + w / 2} y={y + rowH * 5 + 14} textAnchor="middle" fontSize={10} fill={INK}>
        ISSUE RECORD
      </text>
    </g>
  );
}

function ParamsTable({ shot, figures, pipeName, drilling }: { shot: HddSheetShot; figures: ReturnType<typeof shotFigures>; pipeName: string; drilling: string }) {
  const p = shot.params;
  const mtr = (value: string | number | undefined) => {
    const text = String(value ?? "").trim();
    return text ? `${text}${/[a-z]/i.test(text) ? "" : " Mtr."}` : "-";
  };
  const rows: [string, string][] = [
    ["Entry Angle", p.entryAngle?.trim() || "-"],
    ["Exit Angle", p.exitAngle?.trim() || "-"],
    ["Entry Pit Depth", mtr(p.entryPitDepth)],
    ["Exit Pit Depth", mtr(p.exitPitDepth)],
    ["Drilling Length", mtr(drilling)],
    ["Radius of Curvature", mtr(p.radiusOfCurvature)],
    ["Horizontal Length", mtr(p.horizontalLength)],
    ["Curved Length", mtr(p.curvedLength)],
    ["Maximum Depth/Cover", mtr(p.maxDepth?.trim() || metres(figures.maxDepth))],
    ["HDD Rig Capacity", p.rigCapacity?.trim() || "-"],
  ];
  const x = RIGHT.x + 12;
  const w = RIGHT.w - 24;
  const top = M + 12;
  const rowH = 22;
  const split = x + w * 0.56;
  const total = rows.length + 3;
  return (
    <g fontSize={11} fill={INK}>
      <rect x={x} y={top} width={w} height={rowH * total} fill="none" stroke={INK} strokeWidth={1} />
      {Array.from({ length: total - 1 }, (_, index) => (
        <line key={index} x1={x} y1={top + (index + 1) * rowH} x2={x + w} y2={top + (index + 1) * rowH} stroke={INK} strokeWidth={0.7} />
      ))}
      <line x1={split} y1={top} x2={split} y2={top + rowH * (rows.length + 1)} stroke={INK} strokeWidth={0.7} />
      <text x={x + 6} y={top + 15} fontWeight={700}>
        DESCRIPTION
      </text>
      <text x={split + 6} y={top + 15} fontWeight={700} fontSize={pipeName.length > 22 ? 9 : 11}>
        {pipeName}
      </text>
      {rows.map(([label, value], index) => (
        <g key={label}>
          <text x={x + 6} y={top + (index + 1) * rowH + 15}>
            {label}
          </text>
          <text x={split + 6} y={top + (index + 1) * rowH + 15}>
            = {value}
          </text>
        </g>
      ))}
      <text x={x + 6} y={top + (rows.length + 1) * rowH + 15}>
        Pre &amp; Post Test Pressure = {p.testPressure?.trim() || "-"}
      </text>
      <g transform={`translate(${x + 8} ${top + (rows.length + 2) * rowH + 4})`}>
        <rect width={18} height={14} fill="#fff" stroke={INK} strokeWidth={1.2} />
        <line x1={0} y1={0} x2={18} y2={14} stroke={INK} />
        <line x1={0} y1={14} x2={18} y2={0} stroke={INK} />
      </g>
      <text x={x + 36} y={top + (rows.length + 2) * rowH + 15}>
        ENTRY / EXIT PIT
      </text>
    </g>
  );
}

function Notes({ notes }: { notes: string[] }) {
  const x = RIGHT.x + 12;
  let y = 362;
  const lines: { text: string; y: number }[] = [];
  notes.forEach((note, index) => {
    wrap(`${index + 1}. ${note}`, 58).forEach((text, part) => {
      lines.push({ text: part ? `   ${text}` : text, y });
      y += 12;
    });
  });
  return (
    <g fontSize={9.5} fill={INK}>
      <text x={x} y={350} fontWeight={700} fontSize={10}>
        NOTES:-
      </text>
      {lines.slice(0, 7).map((line, index) => (
        <text key={index} x={x + 6} y={line.y}>
          {line.text}
        </text>
      ))}
    </g>
  );
}

function BoreSection({ reaming, pipeName }: { reaming?: string; pipeName: string }) {
  const x = RIGHT.x + 40;
  const w = RIGHT.w - 80;
  const top = 440;
  const cx = x + w / 2 - 40;
  const cy = top + 64;
  return (
    <g>
      <rect x={x} y={top} width={w} height={122} fill="none" stroke={INK} strokeWidth={1} />
      <text x={x + w / 2} y={top + 14} textAnchor="middle" fontSize={9} fill={GROUND} textDecoration="underline">
        CROSS SECTION DETAIL OF BORE HOLE
      </text>
      <defs>
        <clipPath id="hdd-reaming">
          <circle cx={cx} cy={cy} r={36} />
        </clipPath>
      </defs>
      <circle cx={cx} cy={cy} r={36} fill="#fff" stroke={INK} strokeWidth={1.2} />
      <g clipPath="url(#hdd-reaming)">
        {Array.from({ length: 16 }, (_, index) => cx - 60 + index * 8).map((hx) => (
          <line key={hx} x1={hx} y1={cy + 50} x2={hx + 50} y2={cy - 50} stroke={MUTED} strokeWidth={0.8} />
        ))}
      </g>
      <circle cx={cx} cy={cy} r={19} fill="#fff" stroke={PIPE} strokeWidth={2} />
      <line x1={cx + 26} y1={cy - 22} x2={cx + 70} y2={cy - 30} stroke={INK} strokeWidth={0.7} />
      <text x={cx + 72} y={cy - 27} fontSize={9} fill={INK}>
        Reaming Hole{reaming ? ` = ${reaming}` : ""}
      </text>
      <line x1={cx + 16} y1={cy + 14} x2={cx + 70} y2={cy + 34} stroke={INK} strokeWidth={0.7} />
      <text x={cx + 72} y={cy + 38} fontSize={9} fill={PIPE}>
        {pipeName}
      </text>
      <text x={x + w / 2} y={top + 116} textAnchor="middle" fontSize={11} fill={GROUND}>
        AS PER SITE REQUIREMENT
      </text>
    </g>
  );
}

function Legend() {
  const x = RIGHT.x + 12;
  const w = RIGHT.w - 24;
  const top = 572;
  const rowH = 21;
  const band = (fill: string, edge: string, width = 1) =>
    function drawBand(cx: number, cy: number) {
      return (
        <g>
          <rect x={cx - 16} y={cy - 5} width={32} height={10} fill={fill} />
          <line x1={cx - 16} y1={cy - 5} x2={cx + 16} y2={cy - 5} stroke={edge} strokeWidth={width} />
          <line x1={cx - 16} y1={cy + 5} x2={cx + 16} y2={cy + 5} stroke={edge} strokeWidth={width} />
        </g>
      );
    };
  const columns: { label: string; draw: (cx: number, cy: number) => ReactNode }[][] = [
    [
      { label: "PROPOSED GAS PIPELINE", draw: (cx, cy) => <line x1={cx - 16} y1={cy} x2={cx + 16} y2={cy} stroke={PIPE} strokeWidth={3} /> },
      { label: "ROAD", draw: band("#fff", ROAD) },
      { label: "NATIONAL HIGHWAY", draw: band(ROAD_FILL.highway, INK, 2) },
      { label: "RCC ROAD", draw: band(ROAD_FILL.rcc, MUTED) },
      { label: "PAVER BLOCK ROAD", draw: band(ROAD_FILL.paver, "#be185d") },
      { label: "KUTCHA ROAD", draw: band(ROAD_FILL.earth, "#a16207") },
      {
        label: "RAILWAY",
        draw: (cx, cy) => (
          <g>
            <line x1={cx - 16} y1={cy} x2={cx + 16} y2={cy} stroke={INK} strokeWidth={3} />
            {[-12, -4, 4, 12].map((dx) => (
              <line key={dx} x1={cx + dx} y1={cy - 4} x2={cx + dx} y2={cy + 4} stroke="#fff" strokeWidth={2} />
            ))}
          </g>
        ),
      },
      { label: "RIVER / NALA", draw: (cx, cy) => <path d={`M${cx - 16} ${cy} q8 -6 16 0 t16 0`} fill="none" stroke={DRAIN} strokeWidth={2} /> },
      { label: "DRAIN / CANAL", draw: (cx, cy) => <g>{[-3, 3].map((dy) => <line key={dy} x1={cx - 16} y1={cy + dy} x2={cx + 16} y2={cy + dy} stroke={DRAIN} strokeWidth={1.2} />)}</g> },
      {
        label: "CULVERT",
        draw: (cx, cy) => (
          <text x={cx} y={cy + 5} textAnchor="middle" fontSize={14} fontWeight={700} fill={INK}>
            ) (
          </text>
        ),
      },
    ],
    [
      { label: "HOUSE / SHOP", draw: (cx, cy) => <rect x={cx - 12} y={cy - 7} width={24} height={14} fill="#fff" stroke={HOUSE} strokeWidth={1.2} /> },
      { label: "BOUNDARY WALL", draw: (cx, cy) => <line x1={cx - 16} y1={cy} x2={cx + 16} y2={cy} stroke={INK} strokeWidth={2.2} /> },
      { label: "OPEN PLOT / LAND", draw: (cx, cy) => <rect x={cx - 12} y={cy - 7} width={24} height={14} fill="#fff" stroke={MUTED} strokeDasharray="4 3" /> },
      { label: "ELECTRIC POLE", draw: (cx, cy) => <PoleMark x={cx} y={cy} /> },
      { label: "TREE", draw: (cx, cy) => <TreeMark x={cx} y={cy} /> },
      { label: "PLACES OF WORSHIP", draw: (cx, cy) => <WorshipMark x={cx} y={cy} /> },
      { label: "PETROL PUMP", draw: (cx, cy) => <PetrolMark x={cx} y={cy} /> },
      { label: "HOSPITAL", draw: (cx, cy) => <HospitalMark x={cx} y={cy} /> },
      { label: "GATE", draw: (cx, cy) => <GateMark x={cx} y={cy} out={1} /> },
      { label: "ENTRY / EXIT PIT", draw: (cx, cy) => <Pit x={cx} y={cy} /> },
    ],
  ];
  const rows = Math.max(...columns.map((column) => column.length));
  return (
    <g>
      <rect x={x} y={top} width={w} height={24 + rowH * rows} fill="none" stroke={INK} strokeWidth={1} />
      <text x={x + w / 2} y={top + 16} textAnchor="middle" fontSize={11} fontWeight={700} fill={ROAD} textDecoration="underline">
        TOPOGRAPHIC SYMBOLS
      </text>
      {columns.map((column, columnIndex) =>
        column.map((item, row) => {
          const cx = x + 24 + columnIndex * (w / 2);
          const cy = top + 24 + rowH * row + rowH / 2;
          return (
            <g key={item.label}>
              {item.draw(cx, cy)}
              <text x={cx + 24} y={cy + 3.5} fontSize={8.5} fontWeight={700} fill={INK}>
                {item.label}
              </text>
            </g>
          );
        }),
      )}
    </g>
  );
}

/** Small symbols shared by the plan view and the legend. */
function PoleMark({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={6} fill="#fff" stroke={INK} strokeWidth={1.4} />
      <line x1={x - 4} y1={y - 4} x2={x + 4} y2={y + 4} stroke={INK} strokeWidth={1} />
    </g>
  );
}
function TreeMark({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={8} fill="#dcfce7" stroke={GROUND} strokeWidth={1.4} />
      <circle cx={x} cy={y} r={2} fill={GROUND} />
    </g>
  );
}
function WorshipMark({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x - 7} y={y - 1} width={14} height={9} fill="#fff7ed" stroke={HOUSE} strokeWidth={1.2} />
      <polygon points={`${x - 9},${y - 1} ${x},${y - 10} ${x + 9},${y - 1}`} fill="#fff7ed" stroke={HOUSE} strokeWidth={1.2} />
    </g>
  );
}
function PetrolMark({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x - 6} y={y - 8} width={12} height={16} rx={1.5} fill={INK} />
      <rect x={x - 3.5} y={y - 5} width={7} height={5} fill="#fff" />
      <path d={`M${x + 6} ${y - 3} h3 v8`} fill="none" stroke={INK} strokeWidth={1.4} />
    </g>
  );
}
function HospitalMark({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={8} fill={ROAD} />
      <rect x={x - 1.6} y={y - 5} width={3.2} height={10} fill="#fff" />
      <rect x={x - 5} y={y - 1.6} width={10} height={3.2} fill="#fff" />
    </g>
  );
}
function GateMark({ x, y, out }: { x: number; y: number; out: number }) {
  return (
    <g>
      <line x1={x - 16} y1={y} x2={x - 6} y2={y} stroke={INK} strokeWidth={2.2} />
      <line x1={x + 6} y1={y} x2={x + 16} y2={y} stroke={INK} strokeWidth={2.2} />
      <path d={`M${x - 6} ${y} q6 ${out * 8} 12 0`} fill="none" stroke={INK} strokeWidth={1} />
    </g>
  );
}

function TitleBlock({
  shot,
  line,
  project,
  title,
}: {
  shot: HddSheetShot;
  line?: Pick<MdpeLine, "name" | "location" | "area" | "pipeSize">;
  project?: Pick<Project, "name" | "client" | "consultant" | "contractor">;
  title: string[];
}) {
  const x = RIGHT.x;
  const w = RIGHT.w;
  const top = 822;
  const bottom = SHEET.height - M;
  const where = [line?.name, line?.location, line?.area].filter(Boolean).join(", ");
  const rows: { label: string; value: string; h: number }[] = [
    { label: "CLIENT:", value: project?.client || "", h: 34 },
    { label: "TPIA / PMC:", value: project?.consultant || "", h: 34 },
    { label: "PROJECT:", value: [project?.name, where].filter(Boolean).join(" - "), h: 40 },
    { label: "CONTRACTOR:", value: project?.contractor || "", h: 34 },
    { label: "TITLE:", value: title.join(" "), h: 52 },
  ];
  let y = top;
  const cells = [
    ["SCALE", shot.sheet.scale || "NTS"],
    ["SIZE", "A3"],
    ["SHEET", shot.sheet.sheetNo || "1 OF 1"],
    ["DRAWING NO", shot.sheet.drawingNo || ""],
    ["REV", shot.sheet.rev || "00"],
  ];
  const widths = [0.13, 0.1, 0.14, 0.5, 0.13];
  return (
    <g fill={INK}>
      <line x1={x} y1={top} x2={x + w} y2={top} stroke={INK} strokeWidth={1.2} />
      {rows.map((row) => {
        const rowTop = y;
        y += row.h;
        const lines = wrap(row.value, row.label === "TITLE:" ? 52 : 44);
        return (
          <g key={row.label}>
            <line x1={x} y1={y} x2={x + w} y2={y} stroke={INK} strokeWidth={0.8} />
            <text x={x + 6} y={rowTop + 12} fontSize={8} fill={MUTED}>
              {row.label}
            </text>
            {lines.slice(0, row.label === "TITLE:" ? 3 : 2).map((text, index) => (
              <text key={index} x={x + w / 2 + 20} y={rowTop + (row.h > 40 ? 22 : 20) + index * 11} textAnchor="middle" fontSize={row.label === "TITLE:" ? 9 : 11} fontWeight={700}>
                {text}
              </text>
            ))}
          </g>
        );
      })}
      {cells.map(([label, value], index) => {
        const cx = x + widths.slice(0, index).reduce((acc, part) => acc + part * w, 0);
        const cw = widths[index] * w;
        return (
          <g key={label}>
            {index ? <line x1={cx} y1={y} x2={cx} y2={bottom} stroke={INK} strokeWidth={0.8} /> : null}
            <text x={cx + cw / 2} y={y + 14} textAnchor="middle" fontSize={8} fill={MUTED}>
              {label}
            </text>
            <text x={cx + cw / 2} y={y + 36} textAnchor="middle" fontSize={value.length > 22 ? 8 : 11} fontWeight={700}>
              {value}
            </text>
          </g>
        );
      })}
    </g>
  );
}

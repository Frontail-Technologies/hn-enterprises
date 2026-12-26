"use client";

import { linePlace } from "./line-place";
import { projectLoa } from "./project-loa";
import { useEffect, useState, type Ref } from "react";
import type { Project } from "@/features/projects/types/project.types";
import { PBG_DEFAULTS } from "@/features/report-templates/layout/builtin";
import { resolveFileUrl } from "@/lib/upload";
import { metres, pbgPages, profileRows, rodDepthAt, shotFigures, smoothPath, type PbgPage, type ProfileRow } from "./hdd";
import type { HddSheetShot } from "./HddSheet";
import type { HddLandmark, HddRoadRoute, MdpeLine } from "./types";
import { planOfRoute, roadEngine, type RoadLandmark } from "./road/road-engine";

/**
 * PBG's HDD sheet, as the contractor's Excel workbook prints it on A4 landscape: the header grid,
 * the rod table, the "HDD Depth Graph", the plan with the landmarks' offsets and the arrows across
 * the pipe, and the three signature boxes. 50 rods (150 m) per page; `page` picks the page.
 */

export const PBG_SHEET = { width: 1123, height: 794 } as const;
/** The editor's working view: just the depth graph and the plan (the sheet's middle band). */
export const PBG_WORK_VIEW = { left: 180, top: 164, width: 936, height: 544 } as const;

const FONT = "Arial, Helvetica, sans-serif";
const INK = "#000";
const GRID = "#333";
const GRAPH = "#ff0000";
/** The graph's axis line (always green in the workbook's chart). */
const AXIS = "#00b050";
/**
 * The pipe's colour on the plan by its size, as the contractor's workbook draws it:
 * 32 mm purple, 63 mm green, 90 mm blue (20 and 125 mm don't occur there: light blue and orange).
 */
export const PBG_PIPE_COLOURS: Record<string, string> = { "20": "#00b0f0", "32": "#8064a2", "63": "#00b050", "90": "#0070c0", "125": "#ffc000" };
const pipeColour = (size: string | null | undefined) => PBG_PIPE_COLOURS[String(size ?? "").replace(/\D/g, "")] ?? PBG_PIPE_COLOURS["63"];
const GRIDLINE = "#9ccc65";
const M = 16;

/** The plot's x range, shared by the depth graph and the plan (as the Excel columns under the chart). */
/** Room is left after the plot for the EXIT PIT box. */
const PLOT = { left: 252, right: 1040 };
const CHART = { top: 172, plotTop: 226, plotBottom: 436 };
const PLAN = { frameTop: 452, frameBottom: 696 };
const SIGN = { top: 704, bottom: PBG_SHEET.height - M };
const TABLE = { left: M + 6, right: 176, top: 160, rowH: 8.72 };

/** The "Road Layout (Map)" page's drawing box: between the header and the signatures. */
const ROAD_BOX = { left: M + 6, top: 160, width: PBG_SHEET.width - 2 * M - 12, height: SIGN.top - 6 - 160 };

/**
 * The road layout drawing (vendored road engine): the road from the map with its bends, the pipe,
 * the pits, each stretch's length, the straight line, side lanes, offsets, north arrow, scale and
 * legend. Landmarks as on the plan: "above" the road = left looking from the entry pit to the exit;
 * offsets from the pipe, as the plan's. The pipe on the plan's edge (left = above).
 */
function roadLayoutSvg(shot: HddSheetShot, route: HddRoadRoute, rodLength: number, roadName: string, width: number, height: number) {
  try {
    const plan = planOfRoute(route, rodLength);
    const byChainage = new Map<number, RoadLandmark>();
    for (const landmark of shot.plan.landmarks) {
      if (landmark.kind === "road") continue;
      const chainage = Math.round(landmark.atMetres * 100) / 100;
      const entry = byChainage.get(chainage) ?? { chainage };
      const side = landmark.side === "above" ? "left" : "right";
      if (!entry[side]) {
        entry[side] = landmark.label.trim();
        entry[`${side}Offset`] = landmark.offsetMetres != null && Number.isFinite(landmark.offsetMetres) ? landmark.offsetMetres : "";
      }
      byChainage.set(chainage, entry);
    }
    const mean = (side: HddLandmark["side"]) => {
      const values = shot.plan.landmarks.filter((item) => item.side === side && item.label.trim() && item.offsetMetres != null && item.offsetMetres > 0).map((item) => item.offsetMetres!);
      return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
    };
    const pipeSide = shot.plan.pipeSide ?? (mean("above") >= mean("below") ? "left" : "right");
    const svg = roadEngine.renderSvg(plan, { width, height, roadName, pipeSide, landmarks: [...byChainage.values()], offsetFrom: "pipe", source: route.source });
    // The drawing's own <svg> wrapper is dropped: the page's nested <svg> takes its contents.
    return svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  } catch {
    return "";
  }
}

const DEFAULT_LOGOS = { consultant: "/report-logos/mecon.png", client: "/report-logos/pbgpl.png" } as const;

const paperDate = (value: string | null | undefined) => {
  if (!value) return "";
  const [year, month, day] = value.slice(0, 10).split("-");
  return year && month && day ? `${day}.${month}.${year}` : value;
};
const coordinate = (lat: string | null, lng: string | null) => (lat && lng ? `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}` : "");

/** A picture as a data URL, so the sheet still has it when drawn to PNG / PDF (an <img> of an SVG loads no outside files). */
function useDataUrl(url: string | undefined) {
  const [loaded, setLoaded] = useState<{ url: string; data: string }>();
  useEffect(() => {
    if (!url) return;
    let live = true;
    fetch(url)
      .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(response.statusText))))
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error("read"));
            reader.readAsDataURL(blob);
          }),
      )
      .then((data) => live && setLoaded({ url, data }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [url]);
  return url && loaded?.url === url ? loaded.data : undefined;
}

export type HddPbgSheetProps = {
  shot: HddSheetShot;
  line?: Pick<MdpeLine, "name" | "location" | "area" | "pipeSize" | "poNumber">;
  project?: Pick<Project, "name" | "client" | "consultant" | "contractor" | "reportSettings">;
  /** Which page (0-based); the pages come from `pbgSheetPages`. */
  page?: number;
  /** Only the graph and the plan, cropped to them (the editor's working view). */
  workOnly?: boolean;
  /** The extra "Road Layout (Map)" page (after the sheet's pages), drawn from `shot.plan.route`. */
  roadLayout?: boolean;
  /** All the pages, the road layout page included (for "PAGE x OF y"). */
  totalPages?: number;
  svgRef?: Ref<SVGSVGElement>;
  className?: string;
};

/** The sheet's pages for a shot (one per 50 rods). */
export function pbgSheetPages(shot: Pick<HddSheetShot, "rods" | "rodLengthMetres">) {
  const rodLength = Number(shot.rodLengthMetres) || 3;
  return pbgPages(profileRows(shot.rods, rodLength), rodLength);
}

export function HddPbgSheet({ shot, line, project, page = 0, workOnly = false, roadLayout = false, totalPages, svgRef, className }: HddPbgSheetProps) {
  const rodLength = Number(shot.rodLengthMetres) || 3;
  const rows = profileRows(shot.rods, rodLength);
  const figures = shotFigures(rows);
  const pages = pbgPages(rows, rodLength);
  const current = pages[Math.min(page, pages.length - 1)];
  const logos = project?.reportSettings?.logos;
  const consultantLogo = useDataUrl(resolveFileUrl(logos?.consultant) ?? DEFAULT_LOGOS.consultant);
  const clientLogo = useDataUrl(resolveFileUrl(logos?.client) ?? DEFAULT_LOGOS.client);
  const size = shot.pipeSize || line?.pipeSize || "";
  // The parties as the project has them, else as PBG's forms print them (the job card does the same).
  const client = project?.client || PBG_DEFAULTS["project.client"];
  const consultant = project?.consultant || PBG_DEFAULTS["project.consultant"];
  const contractor = project?.contractor ?? "";
  const drilling = shot.params.drillingLength?.trim() || (figures.drillingLength ? metres(figures.drillingLength, 0) : "");
  const roadName = (shot.plan.roadName?.trim() || line?.name || "").toUpperCase();
  const header: [string, string][][] = [
    [
      ["CLIENT", client],
      ["ROAD NAME", roadName],
      ["MDPE PIPE SIZE", size ? `${size} MM` : ""],
    ],
    [
      ["CONSULTANT", consultant],
      ["MACHINE NAME", shot.params.machineName ?? ""],
      ["MDPE SHOT LENGTH", drilling ? `${drilling} MTR` : ""],
    ],
    [
      ["CONTRACTOR", contractor],
      ["REPORT NO", shot.sheet.reportNo ?? ""],
      ["ENTRY PIT GPS LOC", coordinate(shot.entryLat, shot.entryLng)],
    ],
    [
      ["LOA NO", projectLoa(project, line)],
      ["DATE", paperDate(shot.date)],
      ["EXIT PIT GPS LOC", coordinate(shot.exitLat, shot.exitLng)],
    ],
  ];
  const site = linePlace(line).toUpperCase();

  const total = totalPages ?? pages.length;

  if (roadLayout) {
    const route = shot.plan.route;
    const box = ROAD_BOX;
    const drawing = route ? roadLayoutSvg(shot, route, rodLength, roadName, box.width, box.height - 24) : "";
    const body = (
      <>
        <rect x={box.left} y={box.top} width={box.width} height={box.height} fill="none" stroke={INK} strokeWidth={1} />
        <text x={box.left + box.width / 2} y={box.top + 16} textAnchor="middle" fontSize={11} fontWeight={700}>
          ROAD LAYOUT (MAP)
        </text>
        {drawing ? <svg x={box.left} y={box.top + 24} width={box.width} height={box.height - 24} viewBox={`0 0 ${box.width} ${box.height - 24}`} dangerouslySetInnerHTML={{ __html: drawing }} /> : null}
      </>
    );
    if (workOnly)
      return (
        <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`${box.left - 4} ${box.top - 4} ${box.width + 8} ${box.height + 8}`} className={className} fontFamily={FONT} role="img" aria-label={`Road layout, shot ${shot.shotNo}`}>
          <rect x={box.left - 4} y={box.top - 4} width={box.width + 8} height={box.height + 8} fill="#fff" />
          {body}
        </svg>
      );
    return (
      <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${PBG_SHEET.width} ${PBG_SHEET.height}`} className={className} fontFamily={FONT} role="img" aria-label={`Road layout, shot ${shot.shotNo}`}>
        <rect width={PBG_SHEET.width} height={PBG_SHEET.height} fill="#fff" />
        <rect x={M} y={M} width={PBG_SHEET.width - 2 * M} height={PBG_SHEET.height - 2 * M} fill="none" stroke={INK} strokeWidth={1.6} />
        <Header rows={header} site={site} client={client.toUpperCase()} consultantLogo={consultantLogo} clientLogo={clientLogo} />
        {body}
        <Signatures contractor={contractor} consultant={consultant} client={client} />
        <text x={PBG_SHEET.width - M - 6} y={PBG_SHEET.height - M - 4} textAnchor="end" fontSize={7} fill={GRID}>
          PAGE {total} OF {total}
        </text>
      </svg>
    );
  }

  if (workOnly) {
    return (
      <svg
        ref={svgRef}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`${PBG_WORK_VIEW.left} ${PBG_WORK_VIEW.top} ${PBG_WORK_VIEW.width} ${PBG_WORK_VIEW.height}`}
        className={className}
        fontFamily={FONT}
        role="img"
        aria-label={`HDD graph and plan, shot ${shot.shotNo}${pages.length > 1 ? `, page ${current.index + 1} of ${pages.length}` : ""}`}
      >
        <rect x={PBG_WORK_VIEW.left} y={PBG_WORK_VIEW.top} width={PBG_WORK_VIEW.width} height={PBG_WORK_VIEW.height} fill="#fff" />
        <DepthGraph page={current} rows={rows} pages={pages.length} openCut={shot.params.method === "open_cut"} />
        <PlanView shot={shot} page={current} roadName={roadName} rows={rows} rodLength={rodLength} size={size} />
        {total > 1 ? (
          <text x={PBG_SHEET.width - M - 6} y={PBG_WORK_VIEW.top + 12} textAnchor="end" fontSize={8} fill={GRID}>
            PAGE {current.index + 1} OF {total}
          </text>
        ) : null}
      </svg>
    );
  }

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${PBG_SHEET.width} ${PBG_SHEET.height}`}
      className={className}
      fontFamily={FONT}
      role="img"
      aria-label={`HDD sheet, shot ${shot.shotNo}${pages.length > 1 ? `, page ${current.index + 1} of ${pages.length}` : ""}`}
    >
      <rect width={PBG_SHEET.width} height={PBG_SHEET.height} fill="#fff" />
      <rect x={M} y={M} width={PBG_SHEET.width - 2 * M} height={PBG_SHEET.height - 2 * M} fill="none" stroke={INK} strokeWidth={1.6} />

      <Header rows={header} site={site} client={client.toUpperCase()} consultantLogo={consultantLogo} clientLogo={clientLogo} />
      <RodTable page={current} />
      <DepthGraph page={current} rows={rows} pages={pages.length} openCut={shot.params.method === "open_cut"} />
      <PlanView shot={shot} page={current} roadName={roadName} rows={rows} rodLength={rodLength} size={size} />
      <Signatures contractor={contractor} consultant={consultant} client={client} />
      {total > 1 ? (
        <text x={PBG_SHEET.width - M - 6} y={PBG_SHEET.height - M - 4} textAnchor="end" fontSize={7} fill={GRID}>
          PAGE {current.index + 1} OF {total}
        </text>
      ) : null}
    </svg>
  );
}

function Header({ rows, site, client, consultantLogo, clientLogo }: { rows: [string, string][][]; site: string; client: string; consultantLogo?: string; clientLogo?: string }) {
  const top = M;
  const bandBottom = 84;
  const rowH = 14;
  const x = M;
  const w = PBG_SHEET.width - 2 * M;
  // Column edges of the 3 label / value pairs (as the Excel columns A-D | E-I | J-M | N-S | T-U | V-Z).
  const cols = [x, x + 118, x + 400, x + 530, x + 760, x + 890, x + w];
  return (
    <g fontSize={8} fill={INK}>
      {/* Logos and the client's name. */}
      <line x1={x} y1={bandBottom} x2={x + w} y2={bandBottom} stroke={INK} strokeWidth={1} />
      <line x1={cols[1] + 60} y1={top} x2={cols[1] + 60} y2={bandBottom} stroke={INK} strokeWidth={0.8} />
      <line x1={cols[5] - 40} y1={top} x2={cols[5] - 40} y2={bandBottom} stroke={INK} strokeWidth={0.8} />
      {consultantLogo ? <image href={consultantLogo} x={x + 22} y={top + 8} width={130} height={52} preserveAspectRatio="xMidYMid meet" /> : null}
      {clientLogo ? <image href={clientLogo} x={cols[5] - 20} y={top + 10} width={180} height={48} preserveAspectRatio="xMidYMid meet" /> : null}
      <text x={(cols[1] + 60 + cols[5] - 40) / 2} y={top + 42} textAnchor="middle" fontSize={22} fontWeight={700}>
        {client}
      </text>

      {/* The 4 rows of 3 label / value pairs, then SITE LOCATION across. */}
      {rows.map((pairs, row) => {
        const y = bandBottom + row * rowH;
        return (
          <g key={row}>
            <line x1={x} y1={y + rowH} x2={x + w} y2={y + rowH} stroke={GRID} strokeWidth={0.6} />
            {pairs.map(([label, value], index) => (
              <g key={label}>
                <line x1={cols[index * 2]} y1={y} x2={cols[index * 2]} y2={y + rowH} stroke={GRID} strokeWidth={0.6} />
                <line x1={cols[index * 2 + 1]} y1={y} x2={cols[index * 2 + 1]} y2={y + rowH} stroke={GRID} strokeWidth={0.6} />
                <text x={cols[index * 2] + 4} y={y + 10} fontWeight={700}>
                  {label}
                </text>
                <text x={index === 0 ? cols[1] + 4 : (cols[index * 2 + 1] + cols[index * 2 + 2]) / 2} y={y + 10} textAnchor={index === 0 ? "start" : "middle"} fontWeight={700}>
                  {value}
                </text>
              </g>
            ))}
          </g>
        );
      })}
      <g>
        <line x1={cols[1]} y1={bandBottom + 4 * rowH} x2={cols[1]} y2={bandBottom + 5 * rowH} stroke={GRID} strokeWidth={0.6} />
        <line x1={x} y1={bandBottom + 5 * rowH} x2={x + w} y2={bandBottom + 5 * rowH} stroke={GRID} strokeWidth={0.6} />
        <text x={x + 4} y={bandBottom + 4 * rowH + 10} fontWeight={700}>
          SITE LOCATION
        </text>
        <text x={cols[1] + 4} y={bandBottom + 4 * rowH + 10} fontWeight={700}>
          {site}
        </text>
      </g>
    </g>
  );
}

/** Sl.No / Distance / Angle / Depth of this page's rods, down the left as the Excel table. */
function RodTable({ page }: { page: PbgPage }) {
  const cols = [TABLE.left, TABLE.left + 26, TABLE.left + 70, TABLE.left + 112, TABLE.right];
  const heads = ["Sl.No", "Distance", "Angle (Degree)", "Depth(Mtr)"];
  const headH = 18;
  const rowsTop = TABLE.top + headH;
  const bottom = rowsTop + TABLE.rowH * Math.max(page.rows.length, 1);
  return (
    <g fontSize={6} fill={INK}>
      <rect x={TABLE.left} y={TABLE.top} width={TABLE.right - TABLE.left} height={bottom - TABLE.top} fill="none" stroke={GRID} strokeWidth={0.7} />
      <line x1={TABLE.left} y1={rowsTop} x2={TABLE.right} y2={rowsTop} stroke={GRID} strokeWidth={0.7} />
      {cols.slice(1, -1).map((cx) => (
        <line key={cx} x1={cx} y1={TABLE.top} x2={cx} y2={bottom} stroke={GRID} strokeWidth={0.5} />
      ))}
      {heads.map((head, index) => {
        const lines = head.includes("(") && index === 2 ? ["Angle", "(Degree)"] : [head];
        return lines.map((text, line) => (
          <text key={`${head}-${line}`} x={(cols[index] + cols[index + 1]) / 2} y={TABLE.top + (lines.length > 1 ? 8 + line * 7 : 12)} textAnchor="middle" fontWeight={700}>
            {text}
          </text>
        ));
      })}
      {page.rows.map((row, index) => {
        const y = rowsTop + index * TABLE.rowH;
        const cells = [String(row.no), metres(row.cumulative), row.angle || "", metres(row.depth)];
        return (
          <g key={row.no}>
            <line x1={TABLE.left} y1={y + TABLE.rowH} x2={TABLE.right} y2={y + TABLE.rowH} stroke={GRID} strokeWidth={0.3} />
            {cells.map((cell, col) => (
              <text key={col} x={(cols[col] + cols[col + 1]) / 2} y={y + TABLE.rowH - 2} textAnchor="middle">
                {cell}
              </text>
            ))}
          </g>
        );
      })}
    </g>
  );
}

/** "HDD Depth Graph": rod numbers along the top, depth down, a red smooth line through the readings. */
/** The depth graph; an open cut shot (no drilling) leaves it blank: grid only, no bore line. */
function DepthGraph({ page, rows, pages, openCut: openCutShot = false }: { page: PbgPage; rows: ProfileRow[]; pages: number; openCut?: boolean }) {
  // No line either when the shot is open cut or no depth was read at all (only distances / offsets
  // typed): a line along 0 m would show a bore that isn't there.
  const openCut = openCutShot || !rows.some((row) => Number(row.depth) > 0);
  const rodsOnPage = page.lastNo - page.firstNo + 1;
  const toX = (no: number) => PLOT.left + ((no - (page.firstNo - 1)) / rodsOnPage) * (PLOT.right - PLOT.left);
  const deepest = Math.max(4, Math.ceil(Math.max(0, ...page.rows.map((row) => row.depth))));
  const toY = (depth: number) => CHART.plotTop + (depth / deepest) * (CHART.plotBottom - CHART.plotTop);
  // As the Excel chart: the line starts at the first reading (page 2 carries on from the page before).
  // Rods with no depth typed (blank / 0) are no reading: the line skips them instead of going to 0 m.
  const read = (row: ProfileRow) => Number(row.depth) > 0;
  const readings = page.rows.filter(read);
  const before = rows.slice(0, page.firstNo - 1).filter(read).at(-1);
  const points = [...(before ? [[toX(before.no), toY(before.depth)] as const] : []), ...readings.map((row) => [toX(row.no), toY(row.depth)] as const)];
  const last = readings.at(-1);
  const isLastPage = page.index === pages - 1;
  return (
    <g fill={INK}>
      <rect x={PLOT.left - 66} y={CHART.top} width={PLOT.right - PLOT.left + 90} height={CHART.plotBottom - CHART.top + 10} fill="none" stroke={GRID} strokeWidth={0.6} />
      <text x={(PLOT.left + PLOT.right) / 2} y={CHART.top + 14} textAnchor="middle" fontSize={10} fontWeight={700}>
        HDD Depth Graph
      </text>
      <text x={(PLOT.left + PLOT.right) / 2} y={CHART.top + 28} textAnchor="middle" fontSize={7} fontWeight={700}>
        Length ( in Mtrs) X- Axis
      </text>
      <text x={PLOT.left - 52} y={(CHART.plotTop + CHART.plotBottom) / 2} textAnchor="middle" fontSize={7} fontWeight={700} transform={`rotate(-90 ${PLOT.left - 52} ${(CHART.plotTop + CHART.plotBottom) / 2})`}>
        Depth ( in Mtrs) Y- Axis
      </text>

      {/* Grid: a line per rod and per metre. */}
      {Array.from({ length: rodsOnPage + 1 }, (_, index) => page.firstNo - 1 + index).map((no) => (
        <g key={no}>
          <line x1={toX(no)} y1={CHART.plotTop} x2={toX(no)} y2={CHART.plotBottom} stroke={GRIDLINE} strokeWidth={no % 5 === 0 ? 0.9 : 0.5} />
          <text x={toX(no)} y={CHART.plotTop - 6} textAnchor="middle" fontSize={5.5}>
            {no}
          </text>
        </g>
      ))}
      {Array.from({ length: deepest + 1 }, (_, depth) => (
        <g key={depth}>
          <line x1={PLOT.left} y1={toY(depth)} x2={PLOT.right} y2={toY(depth)} stroke={GRIDLINE} strokeWidth={0.9} />
          <text x={PLOT.left - 6} y={toY(depth) + 2} textAnchor="end" fontSize={6} fontWeight={700}>
            {depth.toFixed(2)}
          </text>
        </g>
      ))}
      <line x1={PLOT.left} y1={CHART.plotTop} x2={PLOT.left} y2={CHART.plotBottom} stroke={AXIS} strokeWidth={1.2} />
      <line x1={PLOT.left} y1={CHART.plotTop} x2={PLOT.right} y2={CHART.plotTop} stroke={GRID} strokeWidth={0.8} />

      {/* The bore: a smooth red line through every reading, a square marker at each. */}
      {!openCut && points.length > 1 ? <path d={smoothPath(points)} fill="none" stroke={GRAPH} strokeWidth={1.4} strokeLinejoin="round" /> : null}
      {(openCut ? [] : readings).map((row) => (
        <rect key={row.no} x={toX(row.no) - 2} y={toY(row.depth) - 2} width={4} height={4} fill={GRAPH} stroke="#7f0000" strokeWidth={0.4} />
      ))}
      {!openCut && page.index === 0 ? <PitBox x={toX(0) + 6} y={CHART.plotTop + 36} label="Entry pit" /> : null}
      {/* Over the bore's last stretch (not across the line): above its shallowest point there. */}
      {!openCut && isLastPage && last ? (
        <PitBox
          x={Math.min(toX(last.no) - 26, PLOT.right - 54)}
          y={Math.max(CHART.plotTop + 2, Math.min(CHART.plotTop + 36, Math.min(...readings.slice(-4).map((row) => toY(row.depth))) - 24))}
          label="Exit pit"
        />
      ) : null}
    </g>
  );
}

function PitBox({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g>
      <rect x={x} y={y} width={52} height={16} rx={4} fill="#fff" stroke={INK} strokeWidth={0.8} />
      <text x={x + 26} y={y + 11} textAnchor="middle" fontSize={6}>
        {label}
      </text>
    </g>
  );
}

type Placed = HddLandmark & { x: number; row: number };

/** Landmarks of one side on this page by distance, stepped to a second row where they would overlap. */
function placeSide(landmarks: HddLandmark[], side: HddLandmark["side"], toX: (m: number) => number, minGap = 64): Placed[] {
  const placed: Placed[] = [];
  const lastX = [-Infinity, -Infinity];
  for (const landmark of landmarks.filter((item) => item.side === side && item.kind !== "road").sort((a, b) => a.atMetres - b.atMetres)) {
    const x = toX(landmark.atMetres);
    const row = x - lastX[0] >= minGap ? 0 : x - lastX[1] >= minGap ? 1 : 0;
    lastX[row] = x;
    placed.push({ ...landmark, x, row });
  }
  return placed;
}

/** "WALL 1.1" / "5.9 GATE H.NO-2": the name with its offset, as the Excel labels. */
const landmarkText = (landmark: HddLandmark) => {
  const name = landmark.label.trim().toUpperCase();
  const offset = landmark.offsetMetres != null && Number.isFinite(landmark.offsetMetres) ? String(Math.round(landmark.offsetMetres * 100) / 100) : "";
  return [name, offset].filter(Boolean).join(" ") || "-";
};

/** Text in up to two lines of about `width` characters. */
function twoLines(text: string, width: number) {
  if (text.length <= width) return [text];
  const words = text.split(" ");
  let first = "";
  while (words.length && (first + " " + words[0]).trim().length <= width) first = (first + " " + words.shift()).trim();
  if (!first) first = words.shift() ?? "";
  return [first, words.join(" ")].filter(Boolean);
}

/**
 * The plan under the graph, as the client's Excel sheets: the road as two edge lines with a dashed
 * centre line and its name, the pipe inside it along one edge (the edge on the side whose landmarks
 * are further away, as on site), landmarks outside the road with their offsets (left above, right
 * below), an arrow across the road at each landmark, the depth noted on the pipe, side roads as
 * boxes across, the pits at the pipe's ends.
 */
function PlanView({ shot, page, roadName, rows, rodLength, size }: { shot: HddSheetShot; page: PbgPage; roadName: string; rows: ProfileRow[]; rodLength: number; size: string }) {
  const colour = pipeColour(size);
  /** The depth printed on the pipe at a landmark: as noted, else the rod reading there. */
  const depthAt = (landmark: HddLandmark) => {
    const typed = landmark.depth?.trim();
    if (typed) return typed;
    const depth = rodDepthAt(rows, landmark.atMetres, rodLength);
    return depth != null ? metres(depth) : "";
  };
  const toX = (m: number) => PLOT.left + ((m - page.fromMetres) / (page.toMetres - page.fromMetres)) * (PLOT.right - PLOT.left);
  // Each page takes [from, to); the last page also takes its end and anything beyond it.
  const lastPage = page.index === pbgPages(rows, rodLength).length - 1;
  const onPage = shot.plan.landmarks.filter((item) => (page.index === 0 || item.atMetres >= page.fromMetres - 1e-6) && (lastPage || item.atMetres < page.toMetres - 1e-6));
  // Named landmarks get an arrow and a label; an offset typed with no name is a reading, printed
  // at the road edge of its side instead.
  const named = onPage.filter((item) => item.label.trim() || item.kind === "road");
  const readings = onPage.filter((item) => !item.label.trim() && item.kind !== "road" && item.offsetMetres != null && Number.isFinite(item.offsetMetres));
  const above = placeSide(named, "above", toX);
  const below = placeSide(named, "below", toX);
  const roads = onPage.filter((item) => item.kind === "road");
  const cross = shot.plan.crossAtMetres;
  const crossing = cross != null && Number.isFinite(cross) && cross > 0;
  const last = page.rows.at(-1);
  const endX = last ? toX(last.cumulative) : PLOT.right;
  const startX = page.index === 0 ? toX(0) : PLOT.left;
  const isFirst = page.index === 0;
  const isLast = !last || last.no === shot.rods.length || page.rows.length < 50;

  // The road between its edges, labels outside it (two staggered rows a side).
  const ROW = 13;
  const roadTop = PLAN.frameTop + 2 * ROW + 22;
  const roadBottom = PLAN.frameBottom - 2 * ROW - 22;
  const centre = (roadTop + roadBottom) / 2;
  // The pipe runs along the edge of the side whose landmarks are further off (average offset).
  const mean = (items: Placed[]) => {
    const values = items.map((item) => item.offsetMetres).filter((value): value is number => value != null && Number.isFinite(value) && value > 0);
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  };
  const nearTop = shot.plan.pipeSide ? shot.plan.pipeSide === "left" : mean(above) >= mean(below);
  const EDGE = 18;
  const pipeTopY = roadTop + EDGE;
  const pipeBottomY = roadBottom - EDGE;
  const pipeY = crossing || nearTop ? pipeTopY : pipeBottomY;
  // Road name in the half away from the pipe.
  const nameY = pipeY < centre ? centre + 24 : centre - 16;
  const labelY = (item: Placed) => (item.side === "above" ? roadTop - 10 - item.row * ROW : roadBottom + 16 + item.row * ROW);
  // An arrow across the road at every place with a landmark: from the label above (else the pipe)
  // to the label below (else the pipe).
  const xs = [...new Set([...above, ...below].map((item) => Math.round(item.x)))];
  const arrows = xs.map((x) => {
    const up = above.filter((item) => Math.abs(item.x - x) < 1);
    const down = below.filter((item) => Math.abs(item.x - x) < 1);
    const from = up.length ? Math.max(...up.map(labelY)) + 3 : pipeY;
    const to = down.length ? Math.min(...down.map(labelY)) - 10 : pipeY;
    return { x, from, to, headUp: up.length > 0, headDown: down.length > 0 };
  });

  return (
    <g fill={INK}>
      <line x1={PLOT.left - 66} y1={PLAN.frameTop} x2={PLOT.right + 20} y2={PLAN.frameTop} stroke={INK} strokeWidth={1} />

      {/* The road: its two edges and the dashed centre line. */}
      <line x1={PLOT.left - 10} y1={roadTop} x2={PLOT.right + 10} y2={roadTop} stroke={INK} strokeWidth={1.4} />
      <line x1={PLOT.left - 10} y1={roadBottom} x2={PLOT.right + 10} y2={roadBottom} stroke={INK} strokeWidth={1.4} />

      {/* Side roads crossing the road. */}
      {roads.map((road) => {
        const x = toX(road.atMetres);
        // A side road joins from its own side: drawn from that road edge out to the frame.
        const top = road.side === "below" ? roadBottom : PLAN.frameTop;
        const bottom = road.side === "below" ? PLAN.frameBottom : roadTop;
        const mid = (top + bottom) / 2;
        return (
          <g key={road.id}>
            <rect x={x - 16} y={top} width={32} height={bottom - top} fill="#fff" stroke={INK} strokeWidth={1} />
            <text x={x} y={mid} textAnchor="middle" fontSize={7} fontWeight={700} transform={`rotate(-90 ${x} ${mid})`}>
              {road.label.toUpperCase()}
            </text>
          </g>
        );
      })}

      {/* Over the side roads, so it runs unbroken. The road centre as drawings mark a centre line (long dash, dot), arrow heads at both
          ends, its name in a small tag in the middle. */}
      {(() => {
        const mid = (PLOT.left + PLOT.right) / 2;
        const from = PLOT.left - 6;
        const to = PLOT.right + 6;
        return (
          <g>
            <line x1={from + 6} y1={centre} x2={to - 6} y2={centre} stroke="#555" strokeWidth={0.9} strokeDasharray="14 3 2 3" />
            <polygon points={`${from},${centre} ${from + 7},${centre - 3} ${from + 7},${centre + 3}`} fill="#555" />
            <polygon points={`${to},${centre} ${to - 7},${centre - 3} ${to - 7},${centre + 3}`} fill="#555" />
            <rect x={mid - 34} y={centre - 6} width={68} height={12} rx={6} fill="#fff" stroke="#555" strokeWidth={0.7} />
            <text x={mid} y={centre + 2.5} textAnchor="middle" fontSize={6.5} fontWeight={700} letterSpacing={0.6} fill="#333">
              ROAD CENTRE
            </text>
          </g>
        );
      })()}

      {/* The pipe along one edge; crossing: from the upper edge to the lower one at the crossing point. */}
      {crossing ? (
        (() => {
          const at = Math.min(Math.max(toX(cross), startX), endX);
          return (
            <g stroke={colour} strokeWidth={2.2} fill="none">
              <polyline points={`${startX},${pipeTopY} ${at - 8},${pipeTopY} ${at + 8},${pipeBottomY} ${endX},${pipeBottomY}`} />
            </g>
          );
        })()
      ) : (
        <line x1={startX} y1={pipeY} x2={endX} y2={pipeY} stroke={colour} strokeWidth={2.2} />
      )}
      {/* The pits at the pipe's ends: bold names right against it (no box). */}
      {isFirst ? (
        <text x={startX - 4} y={(crossing ? pipeTopY : pipeY) + 3} textAnchor="end" fontSize={8} fontWeight={700}>
          ENTRY PIT
        </text>
      ) : null}
      {isLast ? (
        <text x={endX + 4} y={(crossing ? pipeBottomY : pipeY) + 3} textAnchor="start" fontSize={8} fontWeight={700}>
          EXIT PIT
        </text>
      ) : null}

      {/* Arrows across the road at every landmark. */}
      {arrows.map((arrow, index) => (
        <g key={index} stroke={INK} strokeWidth={1}>
          <line x1={arrow.x} y1={arrow.from} x2={arrow.x} y2={arrow.to} />
          {arrow.headUp ? <polygon points={`${arrow.x},${arrow.from} ${arrow.x - 2.5},${arrow.from + 6} ${arrow.x + 2.5},${arrow.from + 6}`} fill={INK} stroke="none" /> : null}
          {arrow.headDown ? <polygon points={`${arrow.x},${arrow.to} ${arrow.x - 2.5},${arrow.to - 6} ${arrow.x + 2.5},${arrow.to - 6}`} fill={INK} stroke="none" /> : null}
        </g>
      ))}

      {/* Labels with offsets outside the road; the depth noted on the pipe (once a place). */}
      {[...above, ...below].map((landmark) => {
        const up = landmark.side === "above";
        const y = labelY(landmark);
        const lines = twoLines(landmarkText(landmark), 24);
        const depthHere = up || !above.some((other) => Math.abs(other.x - landmark.x) < 1);
        return (
          <g key={landmark.id} fontSize={6.5} fontWeight={700} textAnchor="middle">
            {lines.map((text, index) => (
              // Above the road the lines stack upwards (the last one nearest the arrow), below it downwards.
              <text key={index} x={landmark.x} y={up ? y - (lines.length - 1 - index) * 7 : y + index * 7}>
                {text}
              </text>
            ))}
            {depthHere && depthAt(landmark) ? (
              <text x={landmark.x + 4} y={(crossing && toX(cross!) <= landmark.x ? pipeBottomY : pipeY) + 10} fontSize={6.5} textAnchor="start">
                {depthAt(landmark)}
              </text>
            ) : null}
          </g>
        );
      })}

      {/* Offsets with no name: only the number, on the road just inside its edge (no line, no arrow). */}
      {readings.map((item) => {
        const x = toX(item.atMetres);
        const up = item.side === "above";
        const edge = up ? roadTop : roadBottom;
        return (
          <g key={item.id} fontSize={6.5} fontWeight={700} textAnchor="middle">
            <text x={x} y={up ? edge + 9 : edge - 3} textAnchor="middle">
              {String(Math.round(item.offsetMetres! * 100) / 100)}
            </text>
          </g>
        );
      })}
      {roadName ? (
        <text x={(PLOT.left + PLOT.right) / 2} y={nameY} textAnchor="middle" fontSize={10} fontWeight={700}>
          {roadName}
        </text>
      ) : null}
    </g>
  );
}

function Signatures({ contractor, consultant, client }: { contractor: string; consultant: string; client: string }) {
  const x = M;
  const w = PBG_SHEET.width - 2 * M;
  const parts = [contractor ? `M/S ${contractor.toUpperCase()}` : "CONTRACTOR", consultant.toUpperCase() || "CONSULTANT", client.toUpperCase() || "CLIENT"];
  const edges = [x, x + w * 0.42, x + w * 0.64, x + w];
  const headH = 14;
  const lineH = (SIGN.bottom - SIGN.top - headH) / 3;
  return (
    <g fontSize={7.5} fill={INK} fontWeight={700}>
      <line x1={x} y1={SIGN.top} x2={x + w} y2={SIGN.top} stroke={INK} strokeWidth={1} />
      <line x1={x} y1={SIGN.top + headH} x2={x + w} y2={SIGN.top + headH} stroke={GRID} strokeWidth={0.6} />
      {parts.map((name, index) => (
        <g key={index}>
          {index ? <line x1={edges[index]} y1={SIGN.top} x2={edges[index]} y2={SIGN.bottom} stroke={INK} strokeWidth={0.8} /> : null}
          <text x={(edges[index] + edges[index + 1]) / 2} y={SIGN.top + 10} textAnchor="middle">
            {name}
          </text>
          {["SIGN :", "NAME :", "DATE :"].map((label, line) => (
            <g key={label}>
              {line ? <line x1={edges[index]} y1={SIGN.top + headH + line * lineH} x2={edges[index + 1]} y2={SIGN.top + headH + line * lineH} stroke={GRID} strokeWidth={0.5} /> : null}
              <text x={edges[index] + 4} y={SIGN.top + headH + line * lineH + 10}>
                {label}
              </text>
            </g>
          ))}
        </g>
      ))}
    </g>
  );
}

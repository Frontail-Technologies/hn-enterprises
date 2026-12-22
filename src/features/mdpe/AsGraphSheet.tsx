import { projectLoa } from "./project-loa";
import type { ReactNode, Ref } from "react";
import type { Project } from "@/features/projects/types/project.types";
import { GRAPH_SHEET, PIPE_COLOURS, billOfMaterials, orderShots, shotSize, type BomRow } from "./as-graph";
import { AsGraphStrips } from "./AsGraphStrips";
import type { HddShot, MdpeLine } from "./types";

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

export function AsGraphSheet({
  line,
  shots,
  project,
  svgRef,
  className,
}: {
  line: MdpeLine;
  shots: HddShot[];
  project?: Pick<Project, "name" | "client" | "consultant" | "contractor" | "reportSettings">;
  svgRef?: Ref<SVGSVGElement>;
  className?: string;
}) {
  const ordered = orderShots(shots);
  const size = line.pipeSize || ordered.map((shot) => shot.pipeSize).find(Boolean) || "";
  // "NEW SACHAL PATH," + "DOWNTOWN": no doubled commas.
  const place = [line.location, line.area].map((part) => (part ?? "").trim().replace(/[\s,]+$/, "")).filter(Boolean).join(", ");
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

      <AsGraphStrips shots={ordered} area={{ x: AREA.x + 30, y: AREA.y + 20, w: AREA.w - 60, h: AREA.h - 20 }} colour={(shot) => PIPE_COLOURS[shotSize(shot, line) || "125"] ?? RED} />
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

function Legend() {
  const x = RIGHT.x + 20;
  const w = RIGHT.w - 40;
  const top = 200;
  const rowH = 31;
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
    {
      mark: "BW",
      name: "BOUNDARY WALL",
      symbol: (cx, cy) => (
        <g>
          <rect x={cx - 32} y={cy - 6} width={64} height={12} fill="#fff" stroke={INK} />
          {Array.from({ length: 9 }, (_, index) => (
            <line key={index} x1={cx - 32 + index * 8} y1={cy + 6} x2={cx - 24 + index * 8} y2={cy - 6} stroke={INK} strokeWidth={1} />
          ))}
        </g>
      ),
    },
    {
      mark: "VLV",
      name: "VALVE",
      symbol: (cx, cy) => (
        <g>
          <rect x={cx - 24} y={cy - 12} width={48} height={24} fill="#fff" stroke={INK} strokeWidth={1.5} />
          <path d={`M${cx - 16} ${cy - 7}l16 7l-16 7zM${cx + 16} ${cy - 7}l-16 7l16 7z`} fill="#fff" stroke={INK} strokeWidth={1.5} />
          <line x1={cx} y1={cy} x2={cx} y2={cy - 7} stroke={INK} strokeWidth={1.5} />
          <circle cx={cx} cy={cy - 8} r={2} fill={INK} />
        </g>
      ),
    },
    { mark: "OFF", name: "OFFSET", symbol: (cx, cy) => <path d={`M${cx - 30} ${cy}h22M${cx + 30} ${cy}h-22M${cx - 8} ${cy - 10}v20M${cx + 8} ${cy - 10}v20`} stroke={INK} strokeWidth={1.5} /> },
    {
      mark: "SM",
      name: "STONE MARKER",
      symbol: (cx, cy) => (
        <g>
          <rect x={cx - 8} y={cy - 11} width={16} height={22} rx={7} fill="#fff" stroke={INK} strokeWidth={1.5} />
          <text x={cx} y={cy + 5} textAnchor="middle" fontSize={11} fontWeight={700}>W</text>
        </g>
      ),
    },
    {
      mark: "PLT",
      name: "PLATE MARKER",
      symbol: (cx, cy) => (
        <g>
          <rect x={cx - 10} y={cy - 9} width={20} height={18} fill="#fff" stroke={INK} strokeWidth={1.5} />
          <text x={cx} y={cy + 5} textAnchor="middle" fontSize={11} fontWeight={700}>W</text>
        </g>
      ),
    },
    {
      mark: "POLE",
      name: "POLE MARKER",
      symbol: (cx, cy) => (
        <g stroke={INK} strokeWidth={1.4} fill="#fff">
          <circle cx={cx} cy={cy - 9} r={5} />
          <text x={cx} y={cy - 6} textAnchor="middle" fontSize={7} fontWeight={700} stroke="none" fill={INK}>W</text>
          <line x1={cx} y1={cy - 4} x2={cx} y2={cy + 8} />
          <circle cx={cx} cy={cy + 2} r={3} />
          <line x1={cx - 8} y1={cy + 10} x2={cx + 8} y2={cy + 10} />
        </g>
      ),
    },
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

/** The bill of materials ends above the general notes. */
const BOM_BOTTOM = 1745;

function Bom({ line, shots }: { line: MdpeLine; shots: HddShot[] }) {
  const bom = billOfMaterials(line, shots);
  const x = RIGHT.x + 20;
  const w = RIGHT.w - 40;
  const top = 930;
  const cols = [x, x + 150, x + 300, x + w];
  const sections: { head: [string, string, string]; rows: BomRow[] }[] = [
    { head: ["PARTICULAR", "SIZE(mm)", "LENGTH(mtrs.)"], rows: [...bom.pipes, ...bom.others] },
    { head: ["FITTINGS", "SIZE(mm)", "QUANTITY(Nos.)"], rows: [...bom.fittings, ...bom.markers] },
  ];
  // Rows shrink when extra fitting sizes are marked, so the table stays above the general notes.
  const rowCount = sections.reduce((sum, section) => sum + section.rows.length + 1, 0);
  const rowH = Math.min(16, Math.floor((BOM_BOTTOM - top - 30) / rowCount));
  const fontSize = Math.min(12, rowH - 3);
  let y = top + 30;
  const out: ReactNode[] = [];
  for (const section of sections) {
    out.push(
      <g key={section.head[0]}>
        <line x1={x} y1={y} x2={x + w} y2={y} stroke={INK} />
        {section.head.map((head, index) => (
          <text key={head} x={(cols[index] + cols[index + 1]) / 2} y={y + rowH - 2} textAnchor="middle" fontSize={fontSize + 1}>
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
          <text x={(cols[0] + cols[1]) / 2} y={y + (span * rowH) / 2 + fontSize / 2 - 1} textAnchor="middle" fontSize={fontSize}>
            {group}
          </text>
          {section.rows.slice(index, index + span).map((row, offset) => (
            <g key={offset}>
              {offset ? <line x1={cols[1]} y1={y + offset * rowH} x2={x + w} y2={y + offset * rowH} stroke={INK} strokeWidth={0.6} /> : null}
              <text x={(cols[1] + cols[2]) / 2} y={y + offset * rowH + rowH - 3} textAnchor="middle" fontSize={fontSize}>
                {row.size}
              </text>
              <text x={(cols[2] + cols[3]) / 2} y={y + offset * rowH + rowH - 3} textAnchor="middle" fontSize={fontSize}>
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
  const y = 1772;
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
  project?: Pick<Project, "name" | "client" | "consultant" | "contractor" | "reportSettings">;
  size: string;
  place: string;
}) {
  const graph = line.graph ?? {};
  const x = RIGHT.x;
  const w = RIGHT.w;
  const top = GRAPH_SHEET.height - M - 360;
  const strip = 60;
  const inner = w - strip;
  const subject = `AS GRAPH DRAWING OF ${size ? `Ø${size}MM ` : ""}MDPE GAS PIPE LINE NETWORK LAYING AT ${(place || line.name).toUpperCase()}`;
  // Revisions: REV | DATE | INI SIGN (DRAWN) | INI SIGN (CHECKED) | INI SIGN (APPROVED) | STATUS | SUBJECT OF REVISION.
  const revCols = [0.06, 0.12, 0.05, 0.13, 0.05, 0.13, 0.05, 0.13, 0.1, 0.18];
  const revX = revCols.reduce<number[]>((acc, part) => [...acc, acc.at(-1)! + part * inner], [x]);
  const revRowH = 18;
  const revisions = [...(graph.revisions ?? []).slice(0, 3)];
  while (revisions.length < 3) revisions.unshift({});
  const revTop = top;
  const headTop = revTop + revRowH * 3;
  const groupTop = headTop + revRowH;
  const rowsTop = groupTop + revRowH;
  const rows: { label: string; value: string; h: number }[] = [
    { label: "", value: subject, h: 50 },
    { label: "CLIENT:-", value: project?.client ?? "", h: 40 },
    { label: "PMC:-", value: project?.consultant ?? "", h: 40 },
    { label: "VENDOR:-", value: project?.contractor ?? "", h: 40 },
    { label: "PROJECT:-", value: "CITY GAS DISTRIBUTION PROJECT.", h: 40 },
  ];
  let y = rowsTop;
  const revValue = (revision: NonNullable<typeof graph.revisions>[number]) => [
    revision.rev,
    revision.date,
    revision.drawnIni,
    revision.drawnSign,
    revision.checkedIni,
    revision.checkedSign,
    revision.approvedIni,
    revision.approvedSign,
    revision.status,
    revision.subject,
  ];
  const bottom = GRAPH_SHEET.height - M;
  return (
    <g fill={INK}>
      <rect x={x} y={top} width={w} height={bottom - top} fill="none" stroke={INK} strokeWidth={2} />
      <line x1={x + inner} y1={top} x2={x + inner} y2={bottom} stroke={INK} strokeWidth={1.5} />
      <text x={x + inner + strip / 2} y={top + 180} textAnchor="middle" fontSize={40} fontWeight={700} transform={`rotate(-90 ${x + inner + strip / 2} ${top + 180})`}>
        AS GRAPH
      </text>

      {/* Revision rows, their heads, and the DRAWN / CHECKED / APPROVED groups. */}
      {revX.slice(1, -1).map((cx) => (
        <line key={cx} x1={cx} y1={revTop} x2={cx} y2={groupTop} stroke={INK} strokeWidth={0.7} />
      ))}
      {[1, 2, 3, 4].map((row) => (
        <line key={row} x1={x} y1={revTop + row * revRowH} x2={x + inner} y2={revTop + row * revRowH} stroke={INK} strokeWidth={0.7} />
      ))}
      {revisions.map((revision, row) =>
        revValue(revision).map((value, col) =>
          value ? (
            <text key={`${row}-${col}`} x={(revX[col] + revX[col + 1]) / 2} y={revTop + row * revRowH + 13} textAnchor="middle" fontSize={value.length > 14 ? 8 : 10}>
              {value}
            </text>
          ) : null,
        ),
      )}
      {["REV.", "DATE", "INI.", "SIGN.", "INI.", "SIGN.", "INI.", "SIGN.", "STATUS", "SUBJECT OF"].map((head, col) => (
        <text key={col} x={(revX[col] + revX[col + 1]) / 2} y={headTop + 13} textAnchor="middle" fontSize={10}>
          {head}
        </text>
      ))}
      {[
        ["REVISION", 0, 2],
        ["DRAWN", 2, 4],
        ["CHECKED", 4, 6],
        ["APPROVED", 6, 8],
        ["", 8, 9],
        ["REVISION", 9, 10],
      ].map(([label, from, to]) => (
        <g key={`${label}-${from}`}>
          <line x1={revX[from as number]} y1={groupTop} x2={revX[from as number]} y2={rowsTop} stroke={INK} strokeWidth={0.7} />
          {label ? (
            <text x={(revX[from as number] + revX[to as number]) / 2} y={groupTop + 13} textAnchor="middle" fontSize={10}>
              {label}
            </text>
          ) : null}
        </g>
      ))}
      <line x1={x} y1={rowsTop} x2={x + inner} y2={rowsTop} stroke={INK} />

      {rows.map((row) => {
        const rowTop = y;
        y += row.h;
        const lines = wrap(row.value, row.label ? 34 : 60);
        return (
          <g key={row.label || "subject"}>
            <line x1={x} y1={y} x2={x + inner} y2={y} stroke={INK} />
            {row.label ? (
              <text x={x + 8} y={rowTop + 22} fontSize={12}>
                {row.label}
              </text>
            ) : null}
            {lines.slice(0, 2).map((text, index) => (
              <text key={index} x={row.label ? x + inner / 2 + 40 : x + inner / 2} y={rowTop + (lines.length > 1 ? 19 : 26) + index * 17} textAnchor="middle" fontSize={row.label ? 15 : 12}>
                {text}
              </text>
            ))}
          </g>
        );
      })}

      {/* SIZE | SHEET NO | SCALE, then DWG. NO. | AG/AB | P.O.NO. | CONTRACT NO. | AREA | SUB-AREA | SOCIETY/MAIN. */}
      <BottomCells
        x={x}
        y={y}
        width={inner}
        cells={[
          [`SIZE - ${graph.paperSize || "A1"}`, 0.24],
          [`SHEET NO. - ${graph.sheetNo || "01 OF 01"}`, 0.38],
          [`SCALE - ${graph.scale || "NTS"}`, 0.38],
        ]}
      />
      <BottomTable
        x={x}
        y={y + 20}
        width={inner}
        cells={[
          ["DWG. NO.", graph.drawingNo || "", 0.12],
          ["AG/AB", graph.agAb || "", 0.1],
          ["P.O.NO.", projectLoa(project, line), 0.16],
          ["CONTRACT NO.", graph.contractNo || "", 0.16],
          ["AREA", (line.area || "").toUpperCase(), 0.16],
          ["SUB-AREA", (graph.subArea || "").toUpperCase(), 0.14],
          ["SOCIETY/MAIN", (graph.societyMain || line.name || "").toUpperCase(), 0.16],
        ]}
        bottom={bottom}
      />
    </g>
  );
}

/** Left edge of each cell from the cells' parts of the width. */
const edges = (x: number, width: number, parts: number[]) => parts.reduce<number[]>((acc, part) => [...acc, acc.at(-1)! + part * width], [x]);

function BottomCells({ x, y, width, cells }: { x: number; y: number; width: number; cells: [string, number][] }) {
  const lefts = edges(x, width, cells.map(([, part]) => part));
  return (
    <g>
      <line x1={x} y1={y + 20} x2={x + width} y2={y + 20} stroke={INK} strokeWidth={0.8} />
      {cells.map(([text], index) => {
        const left = lefts[index];
        return (
          <g key={index}>
            {index ? <line x1={left} y1={y} x2={left} y2={y + 20} stroke={INK} strokeWidth={0.8} /> : null}
            <text x={left + 8} y={y + 14} fontSize={11}>
              {text}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function BottomTable({ x, y, width, cells, bottom }: { x: number; y: number; width: number; cells: [string, string, number][]; bottom: number }) {
  const lefts = edges(x, width, cells.map(([, , part]) => part));
  const mid = y + (bottom - y) / 2;
  return (
    <g>
      <line x1={x} y1={mid} x2={x + width} y2={mid} stroke={INK} strokeWidth={0.6} />
      {cells.map(([label, value, part], index) => {
        const left = lefts[index];
        const centre = left + (part * width) / 2;
        return (
          <g key={label}>
            {index ? <line x1={left} y1={y} x2={left} y2={bottom} stroke={INK} strokeWidth={0.8} /> : null}
            <text x={centre} y={y + (mid - y) / 2 + 4} textAnchor="middle" fontSize={10}>
              {label}
            </text>
            <text x={centre} y={mid + (bottom - mid) / 2 + 4} textAnchor="middle" fontSize={value.length > 14 ? 9 : 11} fontWeight={700}>
              {value || "-"}
            </text>
          </g>
        );
      })}
    </g>
  );
}

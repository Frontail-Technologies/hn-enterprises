import { lineRoute } from "./line-route";
import type { Ref } from "react";
import type { ProjectMarker } from "@/features/client-billing/types";
import { A3_LANDSCAPE } from "@/features/drawing/sheet-export";
import { NETWORK_COLOURS, UNKNOWN_SIZE_COLOUR, networkColour } from "../colours";
import { boundsOf, pathMetres, type LatLng } from "../geo";
import type { MdpeLine, MdpePipeSize } from "../types";
import { markIcon, markLabel } from "./marks";

const { width: W, height: H } = A3_LANDSCAPE;
const M = 28;
const MAP = { x: M, y: 70, w: W - 2 * M - 250, h: H - 70 - M };
const SIDE = { x: MAP.x + MAP.w + 16, y: 84, w: 230 };
/** Sheet units a background tile is drawn at (the PDF renders at 3x, so 256 px tiles stay sharp). */
const TILE_UNITS = 110;

/** Web-Mercator x / y of a point (units: radians). */
const project = ([lat, lng]: LatLng) => [(lng * Math.PI) / 180, Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))] as const;

/** Lines with a path: their route, else the one through their shots' pits (as `graph.route`). */
const routedOf = (lines: MdpeLine[]) =>
  lines.map((line) => ({ ...line, graph: { ...line.graph, route: { ...line.graph?.route, points: lineRoute(line) } } }) as MdpeLine).filter((line) => line.graph!.route!.points.length > 1);
const markPoint = (mark: ProjectMarker): LatLng | null =>
  mark.latitude && mark.longitude && Number(mark.latitude) && Number(mark.longitude) ? [Number(mark.latitude), Number(mark.longitude)] : null;

/** Where the sheet puts the network: lat / lng → sheet x / y, and metres per sheet unit. */
function geometry(lines: MdpeLine[], marks: ProjectMarker[]) {
  const routed = routedOf(lines);
  const points = [
    ...routed.flatMap((line) => [...line.graph!.route!.points, ...(line.graph?.pins ?? []).map((pin) => [pin.lat, pin.lng] as LatLng)]),
  ];
  // Fit the lines; marks only frame the sheet when there are no lines (a stray mark far off the
  // network would otherwise shrink the whole map).
  if (!points.length) points.push(...marks.map(markPoint).filter((point): point is LatLng => Boolean(point)));
  const bounds = boundsOf(points);
  if (!bounds) return null;
  const [sw, ne] = bounds.map(project);
  const spanX = Math.max(ne[0] - sw[0], 1e-9);
  const spanY = Math.max(ne[1] - sw[1], 1e-9);
  const scale = Math.min((MAP.w - 60) / spanX, (MAP.h - 60) / spanY);
  const ox = MAP.x + (MAP.w - spanX * scale) / 2;
  const oy = MAP.y + (MAP.h - spanY * scale) / 2;
  const midLat = (bounds[0][0] + bounds[1][0]) / 2;
  return {
    scale,
    toXY: (point: LatLng): [number, number] => {
      const [x, y] = project(point);
      return [ox + (x - sw[0]) * scale, oy + (ne[1] - y) * scale];
    },
    /** Sheet x / y → Mercator radians. */
    fromXY: (x: number, y: number) => [(x - ox) / scale + sw[0], ne[1] - (y - oy) / scale] as const,
    metresPerUnit: (6371008.8 * Math.cos((midLat * Math.PI) / 180)) / scale,
  };
}

export type SheetTile = { href: string; x: number; y: number; size: number };
export type SheetBackground = "streets" | "satellite";
export const SHEET_CREDIT: Record<SheetBackground, string> = { streets: "Map © OpenStreetMap contributors", satellite: "Imagery © Esri, Maxar, Earthstar Geographics" };

const TILE_URL: Record<SheetBackground, (z: number, x: number, y: number) => string> = {
  streets: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
  satellite: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
};

/**
 * The map tiles behind the sheet's network, fetched as data URLs (the sheet is drawn to a PNG as an
 * image, which can't load anything from the web itself). A tile that fails is left out.
 */
export async function loadSheetTiles(lines: MdpeLine[], marks: ProjectMarker[], background: SheetBackground): Promise<SheetTile[]> {
  const geo = geometry(lines, marks);
  if (!geo) return [];
  // Zoom where one tile is about TILE_UNITS on the sheet: tile size = 2π / 2^z radians.
  const z = Math.max(1, Math.min(19, Math.round(Math.log2((2 * Math.PI * geo.scale) / TILE_UNITS))));
  const n = 2 ** z;
  const tileRad = (2 * Math.PI) / n;
  const [left, top] = geo.fromXY(MAP.x, MAP.y);
  const [right, bottom] = geo.fromXY(MAP.x + MAP.w, MAP.y + MAP.h);
  const tx = (rad: number) => Math.floor((rad + Math.PI) / tileRad);
  const ty = (rad: number) => Math.floor((Math.PI - rad) / tileRad);
  const jobs: Promise<SheetTile | null>[] = [];
  for (let x = tx(left); x <= tx(right); x += 1) {
    for (let y = ty(top); y <= ty(bottom); y += 1) {
      if (x < 0 || y < 0 || x >= n || y >= n) continue;
      // The tile's top-left corner in Mercator radians, then on the sheet.
      const radX = x * tileRad - Math.PI;
      const radY = Math.PI - y * tileRad;
      const lat = (Math.atan(Math.exp(radY)) * 360) / Math.PI - 90;
      const lng = (radX * 180) / Math.PI;
      const [px, py] = geo.toXY([lat, lng]);
      jobs.push(
        fetch(TILE_URL[background](z, x, y))
          .then((response) => (response.ok ? response.blob() : Promise.reject(new Error("tile"))))
          .then(
            (blob) =>
              new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result));
                reader.onerror = () => reject(new Error("tile"));
                reader.readAsDataURL(blob);
              }),
          )
          .then((href) => ({ href, x: px, y: py, size: tileRad * geo.scale }))
          .catch(() => null),
      );
    }
  }
  return (await Promise.all(jobs)).filter((tile): tile is SheetTile => Boolean(tile));
}

/** A mark's icon (the map's own SVG) at the given size, centred on x / y. */
function MarkGlyph({ mark, x, y, size }: { mark: Pick<ProjectMarker, "kind" | "size">; x: number; y: number; size: number }) {
  const html = (markIcon(mark.kind, mark.kind === "valve" ? mark.size : null).options.html as string).replace(/width="\d+" height="\d+"/, `width="${size}" height="${size}" x="${x - size / 2}" y="${y - size / 2}"`);
  return <g dangerouslySetInnerHTML={{ __html: html }} />;
}

/** A line's name along its longest segment, kept upright. */
function lineLabel(line: MdpeLine, toXY: (point: LatLng) => [number, number]) {
  const points = line.graph!.route!.points.map(toXY);
  let best = 0;
  let length = -1;
  for (let index = 0; index < points.length - 1; index += 1) {
    const segment = Math.hypot(points[index + 1][0] - points[index][0], points[index + 1][1] - points[index][1]);
    if (segment > length) {
      length = segment;
      best = index;
    }
  }
  const [a, b] = [points[best], points[best + 1]];
  let angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  if (angle > 90) angle -= 180;
  if (angle < -90) angle += 180;
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, angle, room: length };
}

/**
 * The network map for print (A3 landscape): the map behind (when tiles are given), every line in its
 * size colour with its name along it, the Network Map's marks with their icons, and the title, legend
 * (sizes with lengths, marks with counts), line list, north arrow and scale bar.
 */
export function NetworkMapSheet({
  title,
  subtitle,
  lines,
  marks = [],
  tiles = [],
  credit,
  svgRef,
  className,
}: {
  title: string;
  subtitle?: string;
  lines: MdpeLine[];
  marks?: ProjectMarker[];
  tiles?: SheetTile[];
  credit?: string;
  svgRef?: Ref<SVGSVGElement>;
  className?: string;
}) {
  const routed = routedOf(lines);
  const placed = marks.filter((mark) => markPoint(mark));
  const geo = geometry(lines, placed);
  const toXY = geo?.toXY ?? (() => [MAP.x + MAP.w / 2, MAP.y + MAP.h / 2] as [number, number]);
  const metresPerUnit = geo?.metresPerUnit ?? 1;
  // Scale bar: a round length about a sixth of the map.
  const target = (MAP.w / 6) * metresPerUnit;
  const step = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((value) => value >= target) ?? 10000;
  const barW = step / metresPerUnit;
  const sizes = Object.keys(NETWORK_COLOURS) as MdpePipeSize[];
  const metresOf = (list: MdpeLine[]) => list.reduce((acc, line) => acc + pathMetres(line.graph!.route!.points), 0);
  const legendSizes = [
    ...sizes.map((size) => ({ key: size, label: `${size} MM MDPE`, colour: NETWORK_COLOURS[size], metres: metresOf(routed.filter((line) => line.pipeSize === size)) })),
    ...(routed.some((line) => !sizes.includes(line.pipeSize as MdpePipeSize))
      ? [{ key: "none", label: "SIZE NOT SET", colour: UNKNOWN_SIZE_COLOUR, metres: metresOf(routed.filter((line) => !sizes.includes(line.pipeSize as MdpePipeSize))) }]
      : []),
  ].filter((item) => item.metres > 0);
  const markGroups = [
    ...placed
      .reduce((map, mark) => {
        const size = mark.kind === "valve" ? mark.size : null;
        const key = `${mark.kind}:${size ?? ""}`;
        const entry = map.get(key) ?? { key, kind: mark.kind, size, count: 0 };
        entry.count += 1;
        return map.set(key, entry);
      }, new Map<string, { key: string; kind: ProjectMarker["kind"]; size: string | null; count: number }>())
      .values(),
  ].sort((a, b) => a.kind.localeCompare(b.kind) || Number(a.size ?? 0) - Number(b.size ?? 0));
  const pins = routed.flatMap((line) => line.graph?.pins ?? []);
  const notes = placed.filter((mark) => mark.kind === "note" && mark.remarks?.trim());

  // Legend rows, top to bottom.
  const marksHeaderY = legendSizes.length * 20 + 30;
  const afterMarks = markGroups.length ? marksHeaderY + markGroups.length * 22 : legendSizes.length * 20;
  const pinY = afterMarks + 22;
  const linesHeaderY = (pins.length ? pinY : afterMarks) + 32;

  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${W} ${H}`} className={className} fontFamily="Arial, Helvetica, sans-serif">
      <defs>
        <clipPath id="network-map-area">
          <rect x={MAP.x} y={MAP.y} width={MAP.w} height={MAP.h} />
        </clipPath>
      </defs>
      <rect width={W} height={H} fill="#fff" />
      <rect x={M / 2} y={M / 2} width={W - M} height={H - M} fill="none" stroke="#111" strokeWidth={1.5} />
      <text x={M} y={44} fontSize={20} fontWeight={700}>
        {title}
      </text>
      {subtitle ? (
        <text x={M} y={62} fontSize={11} fill="#444">
          {subtitle}
        </text>
      ) : null}
      <rect x={MAP.x} y={MAP.y} width={MAP.w} height={MAP.h} fill="#f8fafc" />
      <g clipPath="url(#network-map-area)">
        {tiles.map((tile) => (
          <image key={`${tile.x}:${tile.y}`} href={tile.href} x={tile.x} y={tile.y} width={tile.size + 0.5} height={tile.size + 0.5} preserveAspectRatio="none" />
        ))}
        {/* Soften the map so the network stands out. */}
        {tiles.length ? <rect x={MAP.x} y={MAP.y} width={MAP.w} height={MAP.h} fill="#fff" opacity={0.25} /> : null}
        {routed.map((line) => (
          <polyline
            key={line.id}
            points={line.graph!.route!.points.map((point) => toXY(point).join(",")).join(" ")}
            fill="none"
            stroke={networkColour(line.pipeSize)}
            strokeWidth={4}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {pins.map((pin) => {
          const [x, y] = toXY([pin.lat, pin.lng]);
          return <circle key={pin.id} cx={x} cy={y} r={4} fill="#0f766e" stroke="#fff" strokeWidth={1.2} />;
        })}
        {/* Line names along their longest stretch. */}
        {routed.map((line) => {
          const label = lineLabel(line, toXY);
          return (
            <text
              key={`${line.id}-name`}
              x={label.x}
              y={label.y - 6}
              transform={`rotate(${label.angle} ${label.x} ${label.y})`}
              textAnchor="middle"
              fontSize={11}
              fontWeight={700}
              fill={networkColour(line.pipeSize)}
              stroke="#fff"
              strokeWidth={3}
              paintOrder="stroke"
            >
              {line.name.toUpperCase()}
            </text>
          );
        })}
        {placed.map((mark) => {
          const [x, y] = toXY(markPoint(mark)!);
          return <MarkGlyph key={mark.id} mark={mark} x={x} y={mark.kind === "note" ? y - 9 : y} size={18} />;
        })}
        {/* Notes keep their text beside the pin. */}
        {notes.map((mark) => {
          const [x, y] = toXY(markPoint(mark)!);
          return (
            <text key={`${mark.id}-note`} x={x + 10} y={y - 12} fontSize={10} fill="#0b5cad" fontWeight={700} stroke="#fff" strokeWidth={3} paintOrder="stroke">
              {mark.remarks!.trim().slice(0, 40)}
            </text>
          );
        })}
      </g>
      <rect x={MAP.x} y={MAP.y} width={MAP.w} height={MAP.h} fill="none" stroke="#475569" strokeWidth={1} />
      {/* North arrow and scale bar. */}
      <g transform={`translate(${MAP.x + MAP.w - 34} ${MAP.y + 38})`}>
        <circle r={22} fill="#fff" opacity={0.85} />
        <polygon points="0,-16 7,6 0,1 -7,6" fill="#111" />
        <text y={18} textAnchor="middle" fontSize={11} fontWeight={700}>
          N
        </text>
      </g>
      <g transform={`translate(${MAP.x + 16} ${MAP.y + MAP.h - 18})`}>
        <rect x={-8} y={-18} width={barW + 16} height={30} fill="#fff" opacity={0.85} rx={3} />
        <rect width={barW} height={5} fill="#111" />
        <rect width={barW / 2} height={5} fill="#fff" stroke="#111" strokeWidth={0.8} />
        <text y={-4} fontSize={9}>
          0
        </text>
        <text x={barW} y={-4} fontSize={9} textAnchor="end">
          {step >= 1000 ? `${step / 1000} km` : `${step} m`}
        </text>
      </g>
      {tiles.length && credit ? (
        <text x={MAP.x + MAP.w - 6} y={MAP.y + MAP.h - 6} fontSize={8} textAnchor="end" fill="#333" stroke="#fff" strokeWidth={2} paintOrder="stroke">
          {credit}
        </text>
      ) : null}
      {/* Legend: sizes with their length, marks with their count, then the lines. */}
      <g transform={`translate(${SIDE.x} ${SIDE.y})`} fontSize={11}>
        <text fontWeight={700}>LEGEND</text>
        {legendSizes.map((item, index) => (
          <g key={item.key} transform={`translate(0 ${(index + 1) * 20})`}>
            <line x1={0} x2={30} y1={-4} y2={-4} stroke={item.colour} strokeWidth={4} strokeLinecap="round" />
            <text x={40}>{item.label}</text>
            <text x={SIDE.w} textAnchor="end" fill="#444">{`${Math.round(item.metres)} m`}</text>
          </g>
        ))}
        {markGroups.length ? (
          <text y={marksHeaderY} fontWeight={700}>
            MARKS
          </text>
        ) : null}
        {markGroups.map((group, index) => {
          const y = marksHeaderY + (index + 1) * 22;
          return (
            <g key={group.key}>
              <MarkGlyph mark={group} x={15} y={y - 4} size={18} />
              <text x={40} y={y}>
                {markLabel(group.kind, group.size).toUpperCase()}
              </text>
              <text x={SIDE.w} y={y} textAnchor="end" fill="#444">
                {group.count}
              </text>
            </g>
          );
        })}
        {pins.length ? (
          <g transform={`translate(0 ${pinY})`}>
            <circle cx={15} cy={-4} r={4} fill="#0f766e" stroke="#fff" />
            <text x={40}>PIN</text>
            <text x={SIDE.w} textAnchor="end" fill="#444">
              {pins.length}
            </text>
          </g>
        ) : null}
        <text y={linesHeaderY} fontWeight={700}>
          LINES
        </text>
        {routed.slice(0, 36).map((line, index) => (
          <g key={line.id} transform={`translate(0 ${linesHeaderY + (index + 1) * 16})`} fontSize={10}>
            <rect y={-7} width={12} height={4} fill={networkColour(line.pipeSize)} />
            <text x={18}>{line.name.length > 26 ? `${line.name.slice(0, 25).toUpperCase()}…` : line.name.toUpperCase()}</text>
            <text x={SIDE.w} textAnchor="end" fill="#444">{`${Math.round(pathMetres(line.graph!.route!.points))} m`}</text>
          </g>
        ))}
        {routed.length > 36 ? (
          <text y={linesHeaderY + 37 * 16} fontSize={9} fill="#444">{`+ ${routed.length - 36} more`}</text>
        ) : null}
      </g>
    </svg>
  );
}

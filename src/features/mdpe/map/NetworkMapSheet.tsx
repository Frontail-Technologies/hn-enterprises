import type { Ref } from "react";
import { A3_LANDSCAPE } from "@/features/drawing/sheet-export";
import { NETWORK_COLOURS, networkColour } from "../colours";
import { boundsOf, pathMetres, type LatLng } from "../geo";
import type { MdpeLine, MdpePipeSize } from "../types";

const { width: W, height: H } = A3_LANDSCAPE;
const M = 28;
const MAP = { x: M, y: 70, w: W - 2 * M - 230, h: H - 70 - M };
const SIDE = { x: MAP.x + MAP.w + 16, y: 70, w: 214 };

/** Web-Mercator x / y of a point (units: radians). */
const project = ([lat, lng]: LatLng) => [(lng * Math.PI) / 180, Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))] as const;

/**
 * The network map for print (A3 landscape): every line with a route in its size colour, pins and
 * pits, drawn from the coordinates (no map tiles), with the title, legend, list, north arrow and a
 * scale bar.
 */
export function NetworkMapSheet({ title, subtitle, lines, svgRef, className }: { title: string; subtitle?: string; lines: MdpeLine[]; svgRef?: Ref<SVGSVGElement>; className?: string }) {
  const routed = lines.filter((line) => (line.graph?.route?.points.length ?? 0) > 1);
  const points = routed.flatMap((line) => [...line.graph!.route!.points, ...(line.graph?.pins ?? []).map((pin) => [pin.lat, pin.lng] as LatLng)]);
  const bounds = boundsOf(points);
  let toXY: (point: LatLng) => [number, number] = () => [MAP.x + MAP.w / 2, MAP.y + MAP.h / 2];
  let metresPerUnit = 1;
  if (bounds) {
    const [sw, ne] = bounds.map(project);
    const spanX = Math.max(ne[0] - sw[0], 1e-9);
    const spanY = Math.max(ne[1] - sw[1], 1e-9);
    const scale = Math.min((MAP.w - 40) / spanX, (MAP.h - 40) / spanY);
    const ox = MAP.x + (MAP.w - spanX * scale) / 2;
    const oy = MAP.y + (MAP.h - spanY * scale) / 2;
    toXY = (point) => {
      const [x, y] = project(point);
      return [ox + (x - sw[0]) * scale, oy + (ne[1] - y) * scale];
    };
    // Metres per sheet unit at the middle latitude.
    const midLat = (bounds[0][0] + bounds[1][0]) / 2;
    metresPerUnit = (6371008.8 * Math.cos((midLat * Math.PI) / 180)) / scale;
  }
  // Scale bar: a round length about a sixth of the map.
  const target = (MAP.w / 6) * metresPerUnit;
  const step = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((value) => value >= target) ?? 10000;
  const barW = step / metresPerUnit;
  const sizes = Object.keys(NETWORK_COLOURS) as MdpePipeSize[];
  const totals = sizes.map((size) => ({ size, metres: routed.filter((line) => line.pipeSize === size).reduce((acc, line) => acc + pathMetres(line.graph!.route!.points), 0) }));

  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${W} ${H}`} className={className} fontFamily="Arial, Helvetica, sans-serif">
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
      <rect x={MAP.x} y={MAP.y} width={MAP.w} height={MAP.h} fill="#f8fafc" stroke="#94a3b8" strokeWidth={0.8} />
      {routed.map((line) => (
        <polyline
          key={line.id}
          points={line.graph!.route!.points.map((point) => toXY(point).join(",")).join(" ")}
          fill="none"
          stroke={networkColour(line.pipeSize)}
          strokeWidth={3}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ))}
      {routed.flatMap((line) =>
        (line.graph?.pins ?? []).map((pin) => {
          const [x, y] = toXY([pin.lat, pin.lng]);
          return <circle key={pin.id} cx={x} cy={y} r={3.5} fill="#0f766e" stroke="#fff" strokeWidth={1} />;
        }),
      )}
      {/* Line names at the middle of their route. */}
      {routed.map((line) => {
        const route = line.graph!.route!.points;
        const [x, y] = toXY(route[Math.floor(route.length / 2)]);
        return (
          <text key={`${line.id}-name`} x={x + 4} y={y - 4} fontSize={7} fill="#111" stroke="#fff" strokeWidth={2} paintOrder="stroke">
            {line.name}
          </text>
        );
      })}
      {/* North arrow and scale bar. */}
      <g transform={`translate(${MAP.x + MAP.w - 30} ${MAP.y + 34})`}>
        <polygon points="0,-18 7,6 0,1 -7,6" fill="#111" />
        <text y={20} textAnchor="middle" fontSize={11} fontWeight={700}>
          N
        </text>
      </g>
      <g transform={`translate(${MAP.x + 16} ${MAP.y + MAP.h - 18})`}>
        <rect width={barW} height={5} fill="#111" />
        <rect width={barW / 2} height={5} fill="#fff" stroke="#111" strokeWidth={0.8} />
        <text y={-4} fontSize={9}>
          0
        </text>
        <text x={barW} y={-4} fontSize={9} textAnchor="end">
          {step >= 1000 ? `${step / 1000} km` : `${step} m`}
        </text>
      </g>
      {/* Legend with each size's length. */}
      <g transform={`translate(${SIDE.x} ${SIDE.y})`} fontSize={11}>
        <text fontWeight={700}>LEGEND</text>
        {totals.map((total, index) => (
          <g key={total.size} transform={`translate(0 ${20 + index * 20})`}>
            <line x1={0} x2={34} y1={-4} y2={-4} stroke={NETWORK_COLOURS[total.size]} strokeWidth={4} strokeLinecap="round" />
            <text x={42}>{`${total.size} MM MDPE`}</text>
            <text x={SIDE.w} textAnchor="end" fill="#444">
              {total.metres ? `${Math.round(total.metres)} m` : "-"}
            </text>
          </g>
        ))}
        <g transform={`translate(0 ${20 + sizes.length * 20})`}>
          <circle cx={17} cy={-4} r={4} fill="#0f766e" stroke="#fff" />
          <text x={42}>VALVE / PIN</text>
        </g>
        <text y={40 + sizes.length * 20} fontWeight={700}>
          LINES
        </text>
        {routed.slice(0, 40).map((line, index) => (
          <g key={line.id} transform={`translate(0 ${58 + sizes.length * 20 + index * 15})`} fontSize={9}>
            <rect y={-7} width={10} height={4} fill={networkColour(line.pipeSize)} />
            <text x={16}>{line.name.length > 26 ? `${line.name.slice(0, 25)}…` : line.name}</text>
            <text x={SIDE.w} textAnchor="end" fill="#444">{`${Math.round(pathMetres(line.graph!.route!.points))} m`}</text>
          </g>
        ))}
        {routed.length > 40 ? (
          <text y={58 + sizes.length * 20 + 40 * 15} fontSize={9} fill="#444">{`+ ${routed.length - 40} more`}</text>
        ) : null}
      </g>
    </svg>
  );
}

"use client";

import { Circle, G, Image, Line, Path, Polygon, Rect, Svg, Text, type ImageProps } from "@react-pdf/renderer";
import {
  AXIS,
  DIRECTIONS,
  PIPE_SIZES,
  formatMetres,
  layoutSteps,
  ITEM_COLORS,
  labelNormal,
  pipeColor,
  type IsometricDrawing,
  type LaidItem,
  type Point,
} from "@/features/customers/isometric/isometric";
import type { CustomerSignature } from "@/features/customers/types/customer.types";
import { itemSymbol, type SymbolShape } from "@/features/customers/isometric/symbols";

const INK = "#111827";
const GRID = "#c9d3df";
const C = Math.cos(Math.PI / 6);

/**
 * The customer's isometric drawing drawn straight into the PDF (react-pdf Svg), scaled to
 * fit the box, on an isometric grid like the paper job card. Same geometry as the web
 * sheet (isometric.ts).
 */
export function IsometricPdf({
  drawing,
  width,
  height,
  grid = true,
  compass = false,
  legend = "compass",
  caption,
}: {
  drawing?: IsometricDrawing | null;
  width: number;
  height: number;
  grid?: boolean;
  /** Direction marks and the pipe size colours, top right like the paper card. */
  compass?: boolean;
  /** "left": colour names top-left, compass alone top-right (the Excel job card). */
  legend?: "compass" | "left";
  caption?: string;
}) {
  const steps = drawing?.steps ?? [];
  const { pipes, items, branches } = layoutSteps(steps);
  const points: Point[] = [[0, 0], ...pipes.flatMap((pipe) => [pipe.from, pipe.to]), ...items.flatMap((item) => item.box ?? [item.at])];
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pad = 46;
  const fit = (top: number, areaW: number) => {
    const scale = Math.min((areaW - 2 * pad) / Math.max(maxX - minX, 0.01), (height - top - pad) / Math.max(maxY - minY, 0.01), 36);
    const offsetX = areaW / 2 - ((minX + maxX) / 2) * scale;
    const offsetY = (top + height - pad) / 2 - ((minY + maxY) / 2) * scale;
    return { scale, offsetX, offsetY };
  };
  // With the compass, the drawing either keeps the left part (compass on the right, under the
  // notes) or the full width below it - whichever lets the drawing be bigger.
  let layout = fit(pad, width);
  let compassAt: Point | null = null;
  if (compass && legend === "left") {
    // Compass top-right (with its caption), colour names top-left.
    const beside = fit(56, width - 150);
    const below = fit(112, width);
    [layout, compassAt] = beside.scale >= below.scale ? [beside, [width - 62, 46]] : [below, [width - 62, 46]];
  } else if (compass) {
    const beside = fit(pad, width - 170);
    const below = fit(104, width);
    [layout, compassAt] = beside.scale >= below.scale ? [beside, [width - 112, 112]] : [below, [width * 0.56, 56]];
  }
  const { scale, offsetX, offsetY } = layout;
  const place = ([x, y]: Point): Point => [offsetX + x * scale, offsetY + y * scale];
  // Symbols shrink a little on crowded (small-scale) drawings so they don't sit on the lengths.
  const k = Math.max(0.65, Math.min(1, scale / 40));

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {grid ? <IsoGrid width={width} height={height} cell={scale / 4} origin={place([0, 0])} /> : null}
      {pipes.map((pipe) => {
        const [x1, y1] = place(pipe.from);
        const [x2, y2] = place(pipe.to);
        return <Line key={pipe.step.id} x1={x1} y1={y1} x2={x2} y2={y2} stroke={pipeColor(pipe.step.size)} strokeWidth={1.8} strokeLinecap="round" />;
      })}
      {pipes.length ? <Circle cx={place([0, 0])[0]} cy={place([0, 0])[1]} r={2.6} fill={INK} /> : null}
      {/* Tees: a dot where a second line leaves the first. */}
      {branches.map((branch) => (
        <Circle key={branch.step.id} cx={place(branch.at)[0]} cy={place(branch.at)[1]} r={2.4} fill={INK} />
      ))}
      {items.map((item) => (
        <PdfItem key={item.step.id} item={item} place={place} k={k} />
      ))}
      {/* Lengths last, so a regulator / meter / stove never hides them (no white patch: it would cut the pipes). */}
      {pipes.map((pipe) => {
        const [x1, y1] = place(pipe.from);
        const [x2, y2] = place(pipe.to);
        const [dx, dy] = AXIS[pipe.step.dir];
        // Straight out from the pipe, clear of it (as on the sheet).
        const [nx, ny] = labelNormal(dx, dy);
        const mx = (x1 + x2) / 2 + nx * 8.5;
        const my = (y1 + y2) / 2 + ny * 8.5;
        const text = formatMetres(Number(pipe.step.length) || 0);
        return (
          <G key={`length-${pipe.step.id}`} transform={`rotate(${angleOf(pipe.step.dir)}, ${mx}, ${my})`}>
            <Text x={mx} y={my + 2.6} textAnchor="middle" style={{ fontSize: 7, fontFamily: "Helvetica-Bold" }} fill={pipeColor(pipe.step.size)}>
              {text}
            </Text>
          </G>
        );
      })}
      {compassAt ? <CompassPdf cx={compassAt[0]} cy={compassAt[1]} sizes={legend !== "left"} caption={caption} /> : null}
      {compass && legend === "left"
        ? PIPE_SIZES.map((size, index) => (
            <Text key={size.value} x={6} y={12 + index * 9} style={{ fontSize: 7, fontFamily: "Helvetica-Bold" }} fill={size.color}>
              {`${size.colorName}-${size.label}`}
            </Text>
          ))
        : null}
    </Svg>
  );
}

/** Text along a pipe, turned so it never reads upside down. */
function angleOf(dir: keyof typeof AXIS) {
  const [dx, dy] = AXIS[dir];
  let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angle > 90) angle -= 180;
  if (angle <= -90) angle += 180;
  return angle;
}

function PdfItem({ item, place, k }: { item: LaidItem; place: (point: Point) => Point; k: number }) {
  const tint = ITEM_COLORS[item.step.kind];
  const [x, y] = place(item.at);
  const label = item.step.label?.trim();
  switch (item.step.kind) {
    case "meter": {
      const corners = (item.box ?? []).map(place);
      const text = label || "METER";
      return (
        <G>
          <Polygon points={corners.map((point) => point.join(",")).join(" ")} fill={tint.fill} stroke={tint.stroke} strokeWidth={1} />
          {/* Written along the box, like the meter number on the paper card. */}
          <G transform={`rotate(${angleOf(item.along ?? "right")}, ${x}, ${y})`}>
            <Text x={x} y={y + 2.5} textAnchor="middle" style={{ fontSize: 7.5, fontFamily: "Helvetica-Bold" }} fill={tint.stroke}>{text}</Text>
          </G>
        </G>
      );
    }
    default: {
      // Valves, fittings, guard...: the item's symbol, turned along the pipe where it sits on one.
      const symbol = itemSymbol(item.step.kind, item.step.variant);
      const angle = symbol.turns ? angleOf(item.along ?? "right") : 0;
      return (
        <G transform={`translate(${x}, ${y}) rotate(${angle}) scale(${0.72 * k})`}>
          <PdfSymbolShapes shapes={symbol.shapes} stroke={tint.stroke} fill={tint.fill} />
        </G>
      );
    }
  }
}

const ACCENT = "#b91c1c";

/** Axis marks (Up / Down / Right / Left / Back / Front) and which colour is which pipe size. */
function CompassPdf({ cx, cy, sizes = true, caption }: { cx: number; cy: number; sizes?: boolean; caption?: string }) {
  return (
    <G>
      {DIRECTIONS.map(({ value, label }) => {
        const [dx, dy] = AXIS[value];
        const text = label.toUpperCase();
        return (
          <G key={value}>
            <Line x1={cx} y1={cy} x2={cx + dx * 26} y2={cy + dy * 26} stroke={ACCENT} strokeWidth={1.2} />
            <Text x={cx + dx * 37 - text.length * 2.1} y={cy + dy * 37 + 2.5} style={{ fontSize: 6.5, fontFamily: "Helvetica-Bold" }} fill={INK}>
              {text}
            </Text>
          </G>
        );
      })}
      <Circle cx={cx} cy={cy} r={2} fill={ACCENT} />
      {caption ? (
        <G>
          <Rect x={cx - 40} y={cy + 46} width={80} height={12} fill="#ffffff" stroke={INK} strokeWidth={0.6} />
          <Text x={cx} y={cy + 54.5} textAnchor="middle" style={{ fontSize: 6.5, fontFamily: "Helvetica-Bold" }} fill={INK}>
            {caption}
          </Text>
        </G>
      ) : null}
      {(sizes ? PIPE_SIZES : []).map((size, index) => (
        <G key={size.value}>
          <Line x1={cx + 60} y1={cy - 14 + index * 13} x2={cx + 76} y2={cy - 14 + index * 13} stroke={size.color} strokeWidth={2} />
          <Text x={cx + 80} y={cy - 11.5 + index * 13} style={{ fontSize: 7, fontFamily: "Helvetica-Bold" }} fill={size.color}>
            {size.label}
          </Text>
        </G>
      ))}
    </G>
  );
}

/** Isometric paper grid: vertical lines and lines at ±30°. */
function IsoGrid({ width, height, cell, origin }: { width: number; height: number; cell: number; origin: Point }) {
  // Quarter-unit triangles through the drawing's start, so pipe ends and the meter sit on grid
  // corners (a "column" is a quarter unit along Right, as on the editor's grid).
  const [ox, oy] = origin;
  const step = C * cell;
  const lines: { x1: number; y1: number; x2: number; y2: number }[] = [];
  for (let x = ox - Math.floor(ox / step) * step; x <= width; x += step) lines.push({ x1: x, y1: 0, x2: x, y2: height });
  // Slanted lines y = oy + j·cell ± tan(30°)·(x - ox).
  const slope = Math.tan(Math.PI / 6);
  for (const sign of [1, -1]) {
    const atLeft = oy - sign * slope * ox;
    const reach = width * slope;
    const first = Math.floor((-reach - atLeft) / cell);
    const last = Math.ceil((height + reach - atLeft) / cell);
    for (let j = first; j <= last; j += 1) {
      const y1 = atLeft + j * cell;
      lines.push({ x1: 0, y1, x2: width, y2: y1 + sign * reach });
    }
  }
  return (
    <G>
      {lines.map((line, index) => (
        <Line key={index} {...line} stroke={GRID} strokeWidth={0.35} />
      ))}
    </G>
  );
}

/** The customer's signature from the mobile app (strokes as SVG paths), fitted to the box. */
export function SignaturePdf({ signature, width, height }: { signature: CustomerSignature; width: number; height: number }) {
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${signature.width} ${signature.height}`} preserveAspectRatio="xMidYMid meet">
      {signature.paths.map((d, index) => (
        <Path key={index} d={d} stroke="#1f3270" strokeWidth={Math.max(1.5, signature.width / 160)} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </Svg>
  );
}

/** A symbol's shapes (see symbols.ts) as react-pdf primitives. */
function PdfSymbolShapes({ shapes, stroke, fill }: { shapes: SymbolShape[]; stroke: string; fill: string }) {
  const paint = (kind: "tint" | "ink" | "none") => (kind === "tint" ? fill : kind === "ink" ? stroke : "none");
  return (
    <>
      {shapes.map((shape, index) => {
        switch (shape.type) {
          case "line":
            return <Line key={index} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} stroke={stroke} strokeWidth={shape.width ?? 1.3} />;
          case "poly": {
            const d = shape.points.map(([px, py], at) => `${at ? "L" : "M"}${px} ${py}`).join(" ") + (shape.closed ? " Z" : "");
            return <Path key={index} d={d} fill={paint(shape.fill)} stroke={stroke} strokeWidth={shape.width ?? 1.3} />;
          }
          case "circle":
            return <Circle key={index} cx={shape.cx} cy={shape.cy} r={shape.r} fill={paint(shape.fill)} stroke={stroke} strokeWidth={1.3} />;
          case "rect":
            return <Rect key={index} x={shape.x} y={shape.y} width={shape.w} height={shape.h} fill={paint(shape.fill)} stroke={stroke} strokeWidth={1.3} />;
          case "text":
            return (
              <Text key={index} x={shape.x} y={shape.y} textAnchor="middle" style={{ fontSize: shape.size, fontFamily: "Helvetica-Bold" }} fill={stroke}>
                {shape.text}
              </Text>
            );
          case "image": {
            // An uploaded symbol (PNG data URL). Inside an Svg the PDF writer places an image by its
            // x / y props and style size, which its types don't list.
            const props = { src: shape.href, x: -shape.size / 2, y: -shape.size / 2, style: { width: shape.size, height: shape.size } };
            // eslint-disable-next-line jsx-a11y/alt-text -- a PDF drawing has no alt text
            return <Image key={index} {...(props as unknown as ImageProps)} />;
          }
        }
      })}
    </>
  );
}

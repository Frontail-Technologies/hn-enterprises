import type { CatalogueKind } from "./catalogue";
import { itemSymbol, type SymbolShape } from "./symbols";

/** Draws a symbol's shapes (SVG, in the symbol's own units) with the given colours. */
export function SymbolShapes({ shapes, stroke, fill, ink = stroke }: { shapes: SymbolShape[]; stroke: string; fill: string; ink?: string }) {
  const paint = (kind: "tint" | "ink" | "none") => (kind === "tint" ? fill : kind === "ink" ? ink : "none");
  return (
    <>
      {shapes.map((shape, index) => {
        switch (shape.type) {
          case "line":
            return <line key={index} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} stroke={stroke} strokeWidth={shape.width ?? 1.3} strokeLinecap="round" />;
          case "poly": {
            const points = shape.points.map((point) => point.join(",")).join(" ");
            return shape.closed ? (
              <polygon key={index} points={points} fill={paint(shape.fill)} stroke={stroke} strokeWidth={shape.width ?? 1.3} strokeLinejoin="round" />
            ) : (
              <polyline key={index} points={points} fill={paint(shape.fill)} stroke={stroke} strokeWidth={shape.width ?? 1.3} strokeLinejoin="round" strokeLinecap="round" />
            );
          }
          case "circle":
            return <circle key={index} cx={shape.cx} cy={shape.cy} r={shape.r} fill={paint(shape.fill)} stroke={stroke} strokeWidth={1.3} />;
          case "rect":
            return <rect key={index} x={shape.x} y={shape.y} width={shape.w} height={shape.h} fill={paint(shape.fill)} stroke={stroke} strokeWidth={1.3} />;
          case "text":
            return (
              <text key={index} x={shape.x} y={shape.y} textAnchor="middle" fontSize={shape.size} fontWeight={700} fill={stroke} stroke="none">
                {shape.text}
              </text>
            );
          case "image":
            return <image key={index} href={shape.href} x={-shape.size / 2} y={-shape.size / 2} width={shape.size} height={shape.size} preserveAspectRatio="xMidYMid meet" />;
        }
      })}
    </>
  );
}

/** Small version of the symbol a tool draws on the sheet, for the tool buttons and the picker. Uses the text colour. */
export function ToolMark({ kind, code, size = 18 }: { kind: CatalogueKind | "pipe" | "select" | "item"; code?: string; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", "aria-hidden": true } as const;
  switch (kind) {
    case "select":
      // The plain mouse pointer.
      return (
        <svg {...common} strokeWidth={1.5} strokeLinejoin="round">
          <path d="M4 2.5v13.5l3.6-3.4 2.5 5.6 2.4-1.1-2.5-5.5h5z" fill="currentColor" fillOpacity={0.15} />
        </svg>
      );
    case "pipe":
      // A run going right, then up: like the pipe on the sheet.
      return (
        <svg {...common} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <polyline points="2,16 11,11 11,3 18,0" transform="translate(0 2)" />
        </svg>
      );
    case "item":
      // The item tool: a valve with a "+".
      return (
        <svg {...common} strokeWidth={1.5} strokeLinejoin="round">
          <polygon points="9,11 3,7 3,15" />
          <polygon points="9,11 15,7 15,15" />
          <path d="M15 1v6M12 4h6" strokeLinecap="round" />
        </svg>
      );
    default: {
      const symbol = itemSymbol(kind, code);
      return (
        <svg {...common}>
          {/* Symbols are drawn about ±11 units; scaled into the 20 px box. */}
          <g transform="translate(10 10) scale(0.8)">
            {symbol.turns ? <line x1={-11} y1={0} x2={11} y2={0} stroke="currentColor" strokeWidth={1.4} /> : null}
            <SymbolShapes shapes={symbol.shapes} stroke="currentColor" fill="var(--background, #fff)" />
          </g>
        </svg>
      );
    }
  }
}

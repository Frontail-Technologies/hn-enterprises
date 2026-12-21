import { layoutLaneSketch, type LaneShape, type LaneSketchView } from "./lane-sketch";

/** The lane sketch on screen (same shapes as the PDF). */
/**
 * `grid`: light cell lines behind the drawing (the editor's screen only, never printed), `w` x `h`
 * units each: Excel's cells on the client's GC sheet (wide, short, light grey).
 */
export function LaneSketchSvg({ view, width, height, className, shapes: given, grid }: { view: LaneSketchView; width: number; height: number; className?: string; shapes?: LaneShape[]; grid?: { w: number; h: number } }) {
  const shapes = given ?? layoutLaneSketch(view, width, height);
  const gridPath = grid
    ? [
        ...Array.from({ length: Math.floor(width / grid.w) }, (_, index) => `M${(index + 1) * grid.w} 0V${height}`),
        ...Array.from({ length: Math.floor(height / grid.h) }, (_, index) => `M0 ${(index + 1) * grid.h}H${width}`),
      ].join("")
    : "";
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className} role="img" aria-label="Lane sketch" fontFamily="Helvetica, Arial, sans-serif">
      <rect width={width} height={height} fill="#ffffff" />
      {grid ? <path d={gridPath} stroke="#d9d9d9" strokeWidth={0.5} fill="none" /> : null}
      {shapes.map((shape, index) => {
        switch (shape.type) {
          case "line":
            return <line key={index} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} stroke={shape.stroke} strokeWidth={shape.width} strokeDasharray={shape.dash} />;
          case "rect":
            return <rect key={index} x={shape.x} y={shape.y} width={shape.w} height={shape.h} fill={shape.fill} stroke={shape.stroke} strokeWidth={shape.width} />;
          case "polygon":
            return <polygon key={index} points={shape.points.map((point) => point.join(",")).join(" ")} fill={shape.fill} stroke={shape.stroke} strokeWidth={shape.width} />;
          case "circle":
            return <circle key={index} cx={shape.cx} cy={shape.cy} r={shape.r} fill={shape.fill} />;
          case "text":
            return (
              <text key={index} x={shape.x} y={shape.y} fontSize={shape.size} fill={shape.fill} textAnchor={shape.anchor} fontWeight={shape.bold ? 700 : 400} transform={shape.rotate ? `rotate(${shape.rotate} ${shape.x} ${shape.y})` : undefined}>
                {shape.text}
              </text>
            );
          case "image":
            return <image key={index} href={shape.href} x={shape.x} y={shape.y} width={shape.w} height={shape.h} preserveAspectRatio={shape.stretch ? "none" : "xMidYMid meet"} />;
        }
      })}
    </svg>
  );
}

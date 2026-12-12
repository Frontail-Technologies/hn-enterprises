import { Circle, Line, Polygon, Rect, Svg, Text } from "@react-pdf/renderer";
import { layoutLaneSketch, type LaneSketchView } from "./lane-sketch";

/** The lane sketch in the PDF (same shapes as the screen). */
export function LaneSketchPdf({ view, width, height }: { view: LaneSketchView; width: number; height: number }) {
  const shapes = layoutLaneSketch(view, width, height);
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {shapes.map((shape, index) => {
        switch (shape.type) {
          case "line":
            return <Line key={index} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} stroke={shape.stroke} strokeWidth={shape.width} strokeDasharray={shape.dash} />;
          case "rect":
            return <Rect key={index} x={shape.x} y={shape.y} width={shape.w} height={shape.h} fill={shape.fill} stroke={shape.stroke} strokeWidth={shape.width} />;
          case "polygon":
            return <Polygon key={index} points={shape.points.map((point) => point.join(",")).join(" ")} fill={shape.fill} stroke={shape.stroke} strokeWidth={shape.width} />;
          case "circle":
            return <Circle key={index} cx={shape.cx} cy={shape.cy} r={shape.r} fill={shape.fill} />;
          case "text":
            return (
              <Text
                key={index}
                x={shape.x}
                y={shape.y}
                fill={shape.fill}
                textAnchor={shape.anchor}
                style={{ fontSize: shape.size, fontFamily: shape.bold ? "Helvetica-Bold" : "Helvetica" }}
              >
                {shape.text}
              </Text>
            );
        }
      })}
    </Svg>
  );
}

import { Circle, G, Image, Line, Polygon, Rect, Svg, Text, type ImageProps } from "@react-pdf/renderer";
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
          case "image": {
            // react-pdf's Image inside an Svg takes x / y (its types don't say so).
            const props = { src: shape.href, x: shape.x, y: shape.y, style: { width: shape.w, height: shape.h, objectFit: shape.stretch ? "fill" : "contain" } } as unknown as ImageProps;
            // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt.
            return <Image key={index} {...props} />;
          }
          case "text":
            return (
              <G key={index} transform={shape.rotate ? `rotate(${shape.rotate} ${shape.x} ${shape.y})` : undefined}>
              <Text
                x={shape.x}
                y={shape.y}
                fill={shape.fill}
                textAnchor={shape.anchor}
                style={{ fontSize: shape.size, fontFamily: shape.bold ? "Helvetica-Bold" : "Helvetica" }}
              >
                {shape.text}
              </Text>
              </G>
            );
        }
      })}
    </Svg>
  );
}

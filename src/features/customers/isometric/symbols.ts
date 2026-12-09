import { fittingTag, type CatalogueKind } from "./catalogue";

/**
 * Drawing symbols of the items, as piping isometric sheets draw them. Each is a few shapes in its
 * own units (about ±10), with the pipe running along x through 0,0; the sheet turns the symbol to
 * the pipe's direction (`turns`), so the same data draws the sheet, the PDF and the tool icons.
 */
export type SymbolShape =
  | { type: "line"; x1: number; y1: number; x2: number; y2: number; width?: number }
  | { type: "poly"; points: [number, number][]; fill: "tint" | "ink" | "none"; closed?: boolean; width?: number }
  | { type: "circle"; cx: number; cy: number; r: number; fill: "tint" | "ink" | "none" }
  | { type: "rect"; x: number; y: number; w: number; h: number; fill: "tint" | "ink" | "none" }
  | { type: "text"; x: number; y: number; text: string; size: number };

export type ItemSymbol = { shapes: SymbolShape[]; turns: boolean };

export function itemSymbol(kind: CatalogueKind, code?: string): ItemSymbol {
  switch (kind) {
    case "valve":
      // Ball valve: two triangles point to point, the ball, and its stem.
      return {
        turns: true,
        shapes: [
          { type: "poly", points: [[-9, -6], [0, 0], [-9, 6]], fill: "tint", closed: true },
          { type: "poly", points: [[9, -6], [0, 0], [9, 6]], fill: "tint", closed: true },
          { type: "circle", cx: 0, cy: 0, r: 2.4, fill: "ink" },
          { type: "line", x1: 0, y1: 0, x2: 0, y2: -9 },
          { type: "line", x1: -3.5, y1: -9, x2: 3.5, y2: -9, width: 1.6 },
        ],
      };
    case "appliance":
      // Appliance valve (gas tap): a small valve with a lever handle.
      return {
        turns: true,
        shapes: [
          { type: "poly", points: [[-8, -5], [0, 0], [-8, 5]], fill: "tint", closed: true },
          { type: "poly", points: [[8, -5], [0, 0], [8, 5]], fill: "tint", closed: true },
          { type: "line", x1: 0, y1: 0, x2: 0, y2: -8 },
          { type: "line", x1: 0, y1: -8, x2: 8, y2: -8, width: 1.8 },
        ],
      };
    case "socket":
      // Coupling: two short bars across the pipe.
      return {
        turns: true,
        shapes: [
          { type: "rect", x: -4, y: -4, w: 8, h: 8, fill: "tint" },
          { type: "line", x1: -4, y1: -6, x2: -4, y2: 6, width: 1.6 },
          { type: "line", x1: 4, y1: -6, x2: 4, y2: 6, width: 1.6 },
        ],
      };
    case "union":
      // Union: two bars with the nut between them.
      return {
        turns: true,
        shapes: [
          { type: "line", x1: -5, y1: -5, x2: -5, y2: 5, width: 1.6 },
          { type: "line", x1: 5, y1: -5, x2: 5, y2: 5, width: 1.6 },
          { type: "rect", x: -2, y: -7, w: 4, h: 14, fill: "ink" },
        ],
      };
    case "plug":
      // Plug: the cap closing the pipe's end.
      return {
        turns: true,
        shapes: [
          { type: "line", x1: -6, y1: 0, x2: 0, y2: 0 },
          { type: "poly", points: [[0, -6], [5, -6], [7, -3], [7, 3], [5, 6], [0, 6]], fill: "ink", closed: true },
        ],
      };
    case "clamp":
      // Clamp: a U round the pipe, fixed to the wall.
      return {
        turns: true,
        shapes: [
          { type: "poly", points: [[-5, -3], [-5, 4], [5, 4], [5, -3]], fill: "none", width: 1.6 },
          { type: "line", x1: -8, y1: -3, x2: -5, y2: -3, width: 1.6 },
          { type: "line", x1: 5, y1: -3, x2: 8, y2: -3, width: 1.6 },
        ],
      };
    case "nipple":
      // Nipple: a short thick length of pipe threaded both ends.
      return {
        turns: true,
        shapes: [
          { type: "rect", x: -7, y: -3.5, w: 14, h: 7, fill: "tint" },
          { type: "line", x1: -5, y1: -3.5, x2: -5, y2: 3.5 },
          { type: "line", x1: 5, y1: -3.5, x2: 5, y2: 3.5 },
        ],
      };
    case "fitting":
      // Joint fitting (M/F elbow, reducer...): a tag with its short name.
      return {
        turns: false,
        shapes: [
          { type: "rect", x: -8, y: -6, w: 16, h: 12, fill: "tint" },
          { type: "text", x: 0, y: 3, text: fittingTag(code), size: 7.5 },
        ],
      };
    case "gutka":
      // Gutka: the wooden / PVC block the pipe rests on.
      return {
        turns: true,
        shapes: [
          { type: "rect", x: -6, y: 2, w: 12, h: 7, fill: "tint" },
          { type: "line", x1: -6, y1: 5.5, x2: 6, y2: 5.5 },
        ],
      };
    case "rccGuard":
      // RCC guard: the "M" round the riser where it leaves the ground.
      return {
        turns: false,
        shapes: [{ type: "poly", points: [[-11, 9], [-11, -8], [0, 2], [11, -8], [11, 9]], fill: "none", width: 2.2 }],
      };
    case "accessory":
      // Bushing / adaptor: a small hexagon.
      return {
        turns: true,
        shapes: [{ type: "poly", points: [[-6, 0], [-3, -5.2], [3, -5.2], [6, 0], [3, 5.2], [-3, 5.2]], fill: "tint", closed: true }],
      };
    case "regulator":
      return { turns: false, shapes: [{ type: "circle", cx: 0, cy: 0, r: 9, fill: "tint" }, { type: "text", x: 0, y: 3.8, text: "R", size: 11 }] };
    case "meter":
      return { turns: false, shapes: [{ type: "poly", points: [[-9, -1], [7, -9], [7, 1], [-9, 9]], fill: "tint", closed: true }] };
  }
}

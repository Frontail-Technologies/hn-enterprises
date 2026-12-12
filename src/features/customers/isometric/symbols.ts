import { fittingTag, type CatalogueKind } from "./catalogue";
import { builtinOf, registryMaterial, uploadedSymbol } from "./drawing-registry";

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
  | { type: "text"; x: number; y: number; text: string; size: number }
  /** An uploaded symbol's picture (data URL), centred on 0,0. */
  | { type: "image"; href: string; size: number };

export type ItemSymbol = { shapes: SymbolShape[]; turns: boolean };

/** A screwed (threaded) joint: a short tick across the pipe, as ASME Y32.2.3 draws screwed fittings. */
const tick = (x: number, half = 5, width = 1.4): SymbolShape => ({ type: "line", x1: x, y1: -half, x2: x, y2: half, width });

/**
 * Symbols as the piping standards draw them: valves as ISA-5.1 / P&ID valves (two triangles point
 * to point, a circle for a ball valve, a filled block for a plug valve / gas cock, a diaphragm dome
 * for a self-acting regulator), screwed fittings as ASME Y32.2.3's single-line screwed column
 * (ticks at the joints: coupling, union, nipple, cap, bushing), a trapezoid for a reducer.
 */
export function itemSymbol(kind: CatalogueKind, code?: string): ItemSymbol {
  // A stock material: the symbol it was given (built-in, or an uploaded picture).
  const material = registryMaterial(code);
  if (material?.drawing) {
    const builtin = builtinOf(material.drawing.symbol);
    if (builtin) return itemSymbol(builtin.kind, builtin.code);
    const upload = material.drawing.symbol.startsWith("upload:") ? uploadedSymbol(material.drawing.symbol.slice("upload:".length)) : undefined;
    if (upload) return { turns: upload.turns, shapes: [{ type: "image", href: upload.fileUrl, size: 22 * (Number(upload.scale) || 1) }] };
  }
  switch (kind) {
    case "valve":
      // Ball valve: two triangles point to point with the ball (a circle) between them.
      return {
        turns: true,
        shapes: [
          { type: "poly", points: [[-9, -6], [0, 0], [-9, 6]], fill: "tint", closed: true },
          { type: "poly", points: [[9, -6], [0, 0], [9, 6]], fill: "tint", closed: true },
          { type: "circle", cx: 0, cy: 0, r: 3, fill: "tint" },
        ],
      };
    case "appliance":
      // Appliance valve (gas tap) as the client's sheets mark it: a down arrow with "A" in it, always
      // upright (the gas going down to the appliance), whatever way the pipe runs.
      return {
        turns: false,
        shapes: [
          { type: "poly", points: [[-4, -11], [4, -11], [4, 1], [9.5, 1], [0, 11], [-9.5, 1], [-4, 1]], fill: "tint", closed: true, width: 1.2 },
          { type: "text", x: 0, y: -1.5, text: "A", size: 8 },
        ],
      };
    case "regulator":
      // Self-acting pressure regulator: a valve with a diaphragm (dome) on a stem, sensing downstream.
      return {
        turns: true,
        shapes: [
          { type: "poly", points: [[-9, -6], [0, 0], [-9, 6]], fill: "tint", closed: true },
          { type: "poly", points: [[9, -6], [0, 0], [9, 6]], fill: "tint", closed: true },
          { type: "line", x1: 0, y1: 0, x2: 0, y2: -8 },
          { type: "poly", points: [[-6, -8], [-5, -11], [-2.5, -13], [0, -13.5], [2.5, -13], [5, -11], [6, -8]], fill: "tint", closed: true },
          { type: "poly", points: [[3.5, -11.5], [12, -11.5], [12, 0]], fill: "none", width: 0.9 },
        ],
      };
    case "socket":
      // Coupling (screwed): the sleeve between two screwed joints.
      return {
        turns: true,
        shapes: [{ type: "rect", x: -4, y: -3.5, w: 8, h: 7, fill: "tint" }, tick(-4, 5.5), tick(4, 5.5)],
      };
    case "union":
      // Union (screwed): the screwed joints either side and the union's nut, a longer bar in the middle.
      return {
        turns: true,
        shapes: [tick(-5, 4.5), tick(5, 4.5), { type: "line", x1: 0, y1: -7.5, x2: 0, y2: 7.5, width: 2.6 }],
      };
    case "plug":
      // Plug (screwed) closing the end: the pipe into the screwed joint, the plug as a closed end ("]").
      return {
        turns: true,
        shapes: [
          { type: "line", x1: -7, y1: 0, x2: 0, y2: 0 },
          { type: "poly", points: [[0, -5.5], [4, -5.5], [4, 5.5], [0, 5.5]], fill: "none", width: 2 },
          { type: "rect", x: 4, y: -3, w: 2.5, h: 6, fill: "ink" },
        ],
      };
    case "clamp":
      // Pipe clamp / support: the strap round the pipe, screwed to the wall on both sides.
      return {
        turns: true,
        shapes: [
          { type: "poly", points: [[-5, 5], [-5, -2], [-3, -5], [3, -5], [5, -2], [5, 5]], fill: "none", width: 1.6 },
          { type: "line", x1: -9, y1: 5, x2: -5, y2: 5, width: 1.6 },
          { type: "line", x1: 5, y1: 5, x2: 9, y2: 5, width: 1.6 },
          { type: "line", x1: -9, y1: 7.5, x2: 9, y2: 7.5, width: 0.8 },
        ],
      };
    case "nipple":
      // Nipple: a short length of pipe threaded both ends, a screwed joint at each.
      return {
        turns: true,
        shapes: [{ type: "rect", x: -6, y: -2.5, w: 12, h: 5, fill: "tint" }, tick(-6, 5), tick(6, 5)],
      };
    case "fitting": {
      const tag = fittingTag(code);
      if (tag === "RC" || tag === "RS") {
        // Reducer coupler / socket: a concentric reducer (trapezoid) between screwed joints.
        return {
          turns: true,
          shapes: [{ type: "poly", points: [[-5, -6], [5, -3], [5, 3], [-5, 6]], fill: "tint", closed: true }, tick(-5, 7), tick(5, 4.5)],
        };
      }
      // M/F elbow, reducer elbow / tee at a joint: a tag with its short name.
      return {
        turns: false,
        shapes: [
          { type: "rect", x: -8, y: -6, w: 16, h: 12, fill: "tint" },
          { type: "text", x: 0, y: 3, text: tag, size: 7.5 },
        ],
      };
    }
    case "gutka":
      // Gutka: the block the pipe rests on (a support), hatched.
      return {
        turns: true,
        shapes: [
          { type: "rect", x: -6, y: 2, w: 12, h: 6, fill: "tint" },
          { type: "line", x1: -4, y1: 8, x2: -1, y2: 2, width: 0.8 },
          { type: "line", x1: 0, y1: 8, x2: 3, y2: 2, width: 0.8 },
          { type: "line", x1: 4, y1: 8, x2: 6, y2: 4, width: 0.8 },
        ],
      };
    case "rccGuard":
      // RCC guard: the "M" round the riser where it leaves the ground.
      return {
        turns: false,
        shapes: [{ type: "poly", points: [[-11, 9], [-11, -8], [0, 2], [11, -8], [11, 9]], fill: "none", width: 2.2 }],
      };
    case "accessory":
      // Bushing / adaptor (screwed): a reducing piece, a small trapezoid with its screwed joint.
      return {
        turns: true,
        shapes: [{ type: "poly", points: [[-4, -5], [4, -3], [4, 3], [-4, 5]], fill: "tint", closed: true }, tick(-4, 6.5), tick(4, 4)],
      };
    case "meter":
      return { turns: false, shapes: [{ type: "poly", points: [[-9, -1], [7, -9], [7, 1], [-9, 9]], fill: "tint", closed: true }, { type: "text", x: -1, y: 3, text: "M", size: 8 }] };
  }
}

/**
 * An on-screen SVG sheet as an AutoCAD R12 (AC1009) ASCII DXF, at real paper size in millimetres.
 *
 * Runs in the browser on a rendered <svg>: it walks the DOM, composes each element's transform,
 * reads the computed style (so attributes inherited from <g> count) and writes LINE / POLYLINE /
 * CIRCLE / SOLID / TEXT entities. Images, clip paths, masks and <defs> are left out.
 */

type Point = { x: number; y: number };
type Style = { colour: number; dashed: boolean };

const SKIP = new Set(["defs", "clippath", "mask", "pattern", "marker", "symbol", "style", "title", "desc", "image", "foreignobject", "lineargradient", "radialgradient", "filter", "script", "use"]);

/** ACI colour for a CSS colour, or null when it is none / transparent / (near) white (not drawn on white paper). */
export function aciColour(css: string | null | undefined): number | null {
  const rgb = parseColour(css);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 2;
  const sat = max === min ? 0 : (max - min) / (1 - Math.abs(2 * light - 1));
  if (sat < 0.25 || max - min < 0.12) {
    if (light > 0.93) return null;
    if (light > 0.7) return 9;
    if (light > 0.4) return 8;
    return 7;
  }
  let hue = 0;
  if (max === r) hue = ((g - b) / (max - min) + 6) % 6;
  else if (max === g) hue = (b - r) / (max - min) + 2;
  else hue = (r - g) / (max - min) + 4;
  hue *= 60;
  if (hue < 15 || hue >= 345) return 1;
  if (hue < 45) return 30;
  if (hue < 70) return 2;
  if (hue < 160) return 3;
  if (hue < 200) return 4;
  if (hue < 260) return 5;
  return 6;
}

function parseColour(css: string | null | undefined): [number, number, number] | null {
  if (!css) return null;
  const value = css.trim().toLowerCase();
  if (!value || value === "none" || value === "transparent") return null;
  const rgba = value.match(/^rgba?\(([^)]+)\)$/);
  if (rgba) {
    const parts = rgba[1].split(/[\s,/]+/).filter(Boolean).map(Number.parseFloat);
    if (parts.length >= 4 && parts[3] === 0) return null;
    return [parts[0], parts[1], parts[2]];
  }
  const hex = value.match(/^#([0-9a-f]{3,8})$/);
  if (hex) {
    const digits = hex[1].length <= 4 ? hex[1].split("").map((d) => d + d) : hex[1].match(/../g)!;
    if (digits.length === 4 && digits[3] === "00") return null;
    return [0, 1, 2].map((at) => Number.parseInt(digits[at], 16)) as [number, number, number];
  }
  if (value === "black") return [0, 0, 0];
  if (value === "white") return [255, 255, 255];
  if (value === "red") return [255, 0, 0];
  return [0, 0, 0];
}

/** Text DXF R12 can hold: degree / diameter / plus-minus as control codes, other non-ASCII dropped. */
export function dxfText(text: string) {
  return text
    .replace(/%/g, "%%%")
    .replace(/°/g, "%%d")
    .replace(/[Øø⌀∅]/g, "%%c")
    .replace(/±/g, "%%p")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7e]/g, "");
}

const num = (value: number) => {
  const fixed = (Math.abs(value) < 1e-9 ? 0 : value).toFixed(4);
  return fixed.includes(".") ? fixed.replace(/0+$/, "").replace(/\.$/, ".0") : fixed;
};

class DxfWriter {
  readonly out: string[] = [];
  pair(code: number, value: string | number) {
    this.out.push(String(code), typeof value === "number" ? (Number.isInteger(value) && code >= 60 && code < 100 ? String(value) : num(value)) : value);
  }
  head(type: string, layer: string, style: Style) {
    this.pair(0, type);
    this.pair(8, layer);
    if (style.dashed) this.pair(6, "DASHED");
    this.pair(62, style.colour);
  }
  line(a: Point, b: Point, layer: string, style: Style) {
    this.head("LINE", layer, style);
    this.pair(10, a.x);
    this.pair(20, a.y);
    this.pair(30, 0);
    this.pair(11, b.x);
    this.pair(21, b.y);
    this.pair(31, 0);
  }
  polyline(points: Point[], closed: boolean, layer: string, style: Style) {
    const pts = points.filter((p, at) => at === 0 || Math.hypot(p.x - points[at - 1].x, p.y - points[at - 1].y) > 1e-6);
    if (closed && pts.length > 2 && Math.hypot(pts[0].x - pts.at(-1)!.x, pts[0].y - pts.at(-1)!.y) < 1e-6) pts.pop();
    if (pts.length < 2) return;
    if (pts.length === 2 && !closed) return this.line(pts[0], pts[1], layer, style);
    this.head("POLYLINE", layer, style);
    this.pair(66, 1);
    this.pair(10, 0);
    this.pair(20, 0);
    this.pair(30, 0);
    this.pair(70, closed ? 1 : 0);
    for (const p of pts) {
      this.pair(0, "VERTEX");
      this.pair(8, layer);
      this.pair(10, p.x);
      this.pair(20, p.y);
      this.pair(30, 0);
    }
    this.pair(0, "SEQEND");
    this.pair(8, layer);
  }
  circle(centre: Point, radius: number, layer: string, style: Style) {
    this.head("CIRCLE", layer, style);
    this.pair(10, centre.x);
    this.pair(20, centre.y);
    this.pair(30, 0);
    this.pair(40, radius);
  }
  /** SOLID takes its corners in "Z" order: 1, 2, 4, 3. */
  solid(points: Point[], layer: string, colour: number) {
    const [a, b, c, d = points[2]] = points;
    this.head("SOLID", layer, { colour, dashed: false });
    [a, b, d, c].forEach((p, at) => {
      this.pair(10 + at, p.x);
      this.pair(20 + at, p.y);
      this.pair(30 + at, 0);
    });
  }
  text(at: Point, height: number, rotation: number, justify: 0 | 1 | 2, value: string, colour: number) {
    this.head("TEXT", "TEXT", { colour, dashed: false });
    this.pair(10, at.x);
    this.pair(20, at.y);
    this.pair(30, 0);
    this.pair(40, height);
    this.pair(1, value);
    if (Math.abs(rotation) > 1e-6) this.pair(50, rotation);
    this.pair(7, "STANDARD");
    if (justify) {
      this.pair(72, justify);
      this.pair(11, at.x);
      this.pair(21, at.y);
      this.pair(31, 0);
    }
  }
}

const apply = (m: DOMMatrix, x: number, y: number): Point => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f });

function ellipsePoints(cx: number, cy: number, rx: number, ry: number, segments = 48) {
  return Array.from({ length: segments }, (_, at) => {
    const t = (at / segments) * Math.PI * 2;
    return { x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) };
  });
}

function rectPoints(x: number, y: number, w: number, h: number, rx: number, ry: number): Point[] {
  rx = Math.min(rx, w / 2);
  ry = Math.min(ry, h / 2);
  if (rx <= 0 || ry <= 0) return [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
  const corner = (cx: number, cy: number, from: number) =>
    Array.from({ length: 7 }, (_, at) => {
      const t = ((from + (at / 6) * 90) * Math.PI) / 180;
      return { x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) };
    });
  return [...corner(x + w - rx, y + ry, -90), ...corner(x + w - rx, y + h - ry, 0), ...corner(x + rx, y + h - ry, 90), ...corner(x + rx, y + ry, 180)];
}

/** An SVG elliptical arc (endpoint form) as points after the start, per SVG 1.1 F.6.5. */
function arcPoints(from: Point, rx: number, ry: number, angle: number, large: boolean, sweep: boolean, to: Point): Point[] {
  if (!rx || !ry) return [to];
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  const phi = (angle * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (from.x - to.x) / 2;
  const dy = (from.y - to.y) / 2;
  const x1 = cos * dx + sin * dy;
  const y1 = -sin * dx + cos * dy;
  const scale = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (scale > 1) {
    rx *= Math.sqrt(scale);
    ry *= Math.sqrt(scale);
  }
  const num2 = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num2 / (rx * rx * y1 * y1 + ry * ry * x1 * x1)));
  const cx1 = (factor * rx * y1) / ry;
  const cy1 = (-factor * ry * x1) / rx;
  const cx = cos * cx1 - sin * cy1 + (from.x + to.x) / 2;
  const cy = sin * cx1 + cos * cy1 + (from.y + to.y) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const start = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
  let delta = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
  if (!sweep && delta > 0) delta -= Math.PI * 2;
  if (sweep && delta < 0) delta += Math.PI * 2;
  const steps = Math.max(4, Math.ceil(Math.abs(delta) / (Math.PI / 16)));
  return Array.from({ length: steps }, (_, at) => {
    const t = start + (delta * (at + 1)) / steps;
    const ex = rx * Math.cos(t);
    const ey = ry * Math.sin(t);
    return { x: cos * ex - sin * ey + cx, y: sin * ex + cos * ey + cy };
  });
}

/** A path's subpaths as point lists (curves and arcs sampled), in the path's own coordinates. */
export function pathSubpaths(d: string): { points: Point[]; closed: boolean }[] {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? [];
  const result: { points: Point[]; closed: boolean }[] = [];
  let current: { points: Point[]; closed: boolean } | null = null;
  let pos: Point = { x: 0, y: 0 };
  let start: Point = { x: 0, y: 0 };
  let control: Point | null = null;
  let command = "";
  let at = 0;
  const next = () => Number.parseFloat(tokens[at++]);
  const flag = () => {
    // Arc flags may be written without separators ("a5 5 0 011 1"); the tokenizer then glues them.
    const token = tokens[at];
    if (token && token.length > 1 && /^[01]/.test(token)) {
      tokens[at] = token.slice(1);
      return token[0] === "1";
    }
    at++;
    return token === "1";
  };
  const push = (...points: Point[]) => {
    if (!current) {
      current = { points: [pos], closed: false };
      result.push(current);
    }
    current.points.push(...points);
    pos = points.at(-1) ?? pos;
  };
  const sample = (fn: (t: number) => Point, steps = 12) => push(...Array.from({ length: steps }, (_, i) => fn((i + 1) / steps)));
  while (at < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[at])) command = tokens[at++];
    else if (!command) break;
    const rel = command === command.toLowerCase();
    const base = rel ? pos : { x: 0, y: 0 };
    switch (command.toUpperCase()) {
      case "M": {
        pos = { x: base.x + next(), y: base.y + next() };
        start = pos;
        current = null;
        command = rel ? "l" : "L";
        control = null;
        break;
      }
      case "L":
        push({ x: base.x + next(), y: base.y + next() });
        control = null;
        break;
      case "H":
        push({ x: (rel ? pos.x : 0) + next(), y: pos.y });
        control = null;
        break;
      case "V":
        push({ x: pos.x, y: (rel ? pos.y : 0) + next() });
        control = null;
        break;
      case "Z":
        if (current) (current as { closed: boolean }).closed = true;
        current = null;
        pos = start;
        control = null;
        break;
      case "C":
      case "S": {
        const p0 = pos;
        const c1: Point =
          command.toUpperCase() === "C" ? { x: base.x + next(), y: base.y + next() } : control ? { x: 2 * p0.x - control.x, y: 2 * p0.y - control.y } : p0;
        const c2 = { x: base.x + next(), y: base.y + next() };
        const p3 = { x: base.x + next(), y: base.y + next() };
        sample((t) => {
          const u = 1 - t;
          return { x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p3.x, y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p3.y };
        });
        control = c2;
        break;
      }
      case "Q":
      case "T": {
        const p0 = pos;
        const c: Point = command.toUpperCase() === "Q" ? { x: base.x + next(), y: base.y + next() } : control ? { x: 2 * p0.x - control.x, y: 2 * p0.y - control.y } : p0;
        const p2 = { x: base.x + next(), y: base.y + next() };
        sample((t) => {
          const u = 1 - t;
          return { x: u * u * p0.x + 2 * u * t * c.x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * c.y + t * t * p2.y };
        });
        control = c;
        break;
      }
      case "A": {
        const rx = next();
        const ry = next();
        const angle = next();
        const large = flag();
        const sweep = flag();
        const to = { x: base.x + next(), y: base.y + next() };
        push(...arcPoints(pos, rx, ry, angle, large, sweep, to));
        control = null;
        break;
      }
      default:
        at++;
    }
    if (Number.isNaN(pos.x) || Number.isNaN(pos.y)) break;
  }
  return result.filter((sub) => sub.points.length > 1 && sub.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
}

export type SvgToDxfOptions = {
  /** Width of the paper the sheet is drawn on, in mm (A1 = 841). The DXF is at that real size. */
  paperWidthMm?: number;
};

/** The sheet as an ASCII DXF (AutoCAD R12) string, in millimetres, Y up, origin at the sheet's bottom-left. */
export function svgToDxf(svg: SVGSVGElement, options: SvgToDxfOptions = {}): string {
  const box = svg.viewBox?.baseVal;
  const vb = box && box.width > 0 ? { x: box.x, y: box.y, width: box.width, height: box.height } : { x: 0, y: 0, width: svg.width.baseVal.value, height: svg.height.baseVal.value };
  const k = (options.paperWidthMm ?? 841) / vb.width;
  const widthMm = vb.width * k;
  const heightMm = vb.height * k;
  // Sheet units -> mm with Y flipped: (x, y) -> ((x - vbx) k, (vbh - (y - vby)) k).
  const root = new DOMMatrix([k, 0, 0, -k, -vb.x * k, (vb.height + vb.y) * k]);
  const w = new DxfWriter();

  const walk = (el: Element, parent: DOMMatrix) => {
    const tag = el.tagName.toLowerCase().replace(/^svg:/, "");
    if (SKIP.has(tag)) return;
    const css = getComputedStyle(el);
    if (css.display === "none") return;
    if (Number.parseFloat(css.opacity) === 0) return;
    let m = parent;
    const transform = (el as SVGGraphicsElement).transform?.baseVal?.consolidate?.();
    if (transform) m = parent.multiply(DOMMatrix.fromMatrix(transform.matrix));
    if (tag === "g" || tag === "a" || (tag === "svg" && el === svg)) {
      for (const child of Array.from(el.children)) walk(child, m);
      return;
    }
    if (css.visibility === "hidden" || css.visibility === "collapse") return;
    if (tag === "text") return drawText(el as SVGTextElement, css, m);
    drawShape(el, tag, css, m);
  };

  const drawShape = (el: Element, tag: string, css: CSSStyleDeclaration, m: DOMMatrix) => {
    const strokeColour = css.strokeWidth && Number.parseFloat(css.strokeWidth) === 0 ? null : aciColour(css.stroke);
    const fillColour = tag === "line" || tag === "polyline" ? null : aciColour(css.fill);
    const colour = strokeColour ?? fillColour;
    if (colour === null) return;
    const dashed = strokeColour !== null && !!css.strokeDasharray && css.strokeDasharray !== "none";
    const layer = strokeColour !== null && ![7, 8, 9].includes(strokeColour) ? "PIPE" : "DRAWING";
    const style: Style = { colour, dashed };
    const map = (points: Point[]) => points.map((p) => apply(m, p.x, p.y));
    const shape = (points: Point[], closed: boolean) => {
      const mapped = map(points);
      if (closed && fillColour !== null && ![8, 9].includes(fillColour) && mapped.length >= 3 && mapped.length <= 4) w.solid(mapped, layer, fillColour);
      w.polyline(mapped, closed, layer, style);
    };
    const len = (name: string) => (el as unknown as Record<string, SVGAnimatedLength | undefined>)[name]?.baseVal.value ?? 0;
    switch (tag) {
      case "line":
        w.line(apply(m, len("x1"), len("y1")), apply(m, len("x2"), len("y2")), layer, style);
        return;
      case "polyline":
      case "polygon": {
        const list = (el as SVGPolylineElement).points;
        const points = Array.from({ length: list.numberOfItems }, (_, at) => list.getItem(at)).map((p) => ({ x: p.x, y: p.y }));
        shape(points, tag === "polygon");
        return;
      }
      case "rect": {
        const width = len("width");
        const height = len("height");
        if (width <= 0 || height <= 0) return;
        let rx = len("rx");
        let ry = len("ry");
        if (!el.hasAttribute("rx")) rx = ry;
        if (!el.hasAttribute("ry")) ry = rx;
        shape(rectPoints(len("x"), len("y"), width, height, rx, ry), true);
        return;
      }
      case "circle":
      case "ellipse": {
        const cx = len("cx");
        const cy = len("cy");
        const rx = tag === "circle" ? len("r") : len("rx");
        const ry = tag === "circle" ? len("r") : len("ry");
        if (rx <= 0 || ry <= 0) return;
        const sx = Math.hypot(m.a, m.b);
        const sy = Math.hypot(m.c, m.d);
        const uniform = Math.abs(sx - sy) < 1e-6 * Math.max(sx, sy) && Math.abs(m.a * m.c + m.b * m.d) < 1e-9 * sx * sy;
        if (uniform && Math.abs(rx - ry) < 1e-9) {
          w.circle(apply(m, cx, cy), rx * sx, layer, style);
        } else {
          w.polyline(map(ellipsePoints(cx, cy, rx, ry)), true, layer, style);
        }
        return;
      }
      case "path":
        for (const sub of pathSubpaths(el.getAttribute("d") ?? "")) shape(sub.points, sub.closed);
        return;
      default:
        return;
    }
  };

  const drawText = (el: SVGTextElement, css: CSSStyleDeclaration, m: DOMMatrix) => {
    const raw = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    if (!raw) return;
    const colour = aciColour(css.fill) ?? aciColour(css.stroke);
    if (colour === null) return;
    const first = (list: SVGAnimatedLengthList) => (list.baseVal.numberOfItems ? list.baseVal.getItem(0).value : 0);
    const dx = first(el.dx);
    const dy = first(el.dy);
    const at = apply(m, first(el.x) + dx, first(el.y) + dy);
    const fontSize = Number.parseFloat(css.fontSize) || 16;
    const height = fontSize * 0.7 * Math.hypot(m.c, m.d);
    const rotation = (Math.atan2(m.b, m.a) * 180) / Math.PI;
    const anchor = css.textAnchor;
    const justify = anchor === "middle" ? 1 : anchor === "end" ? 2 : 0;
    const underline = /underline/.test(css.textDecorationLine || css.textDecoration || el.getAttribute("text-decoration") || "");
    const value = (underline ? "%%u" : "") + dxfText(raw);
    if (!value) return;
    w.text(at, height, rotation, justify, value, colour);
  };

  walk(svg, root);

  const d = new DxfWriter();
  const section = (name: string) => {
    d.pair(0, "SECTION");
    d.pair(2, name);
  };
  const endsec = () => d.pair(0, "ENDSEC");
  section("HEADER");
  d.pair(9, "$ACADVER");
  d.pair(1, "AC1009");
  d.pair(9, "$INSBASE");
  [10, 20, 30].forEach((code) => d.pair(code, 0));
  d.pair(9, "$EXTMIN");
  [10, 20, 30].forEach((code) => d.pair(code, 0));
  d.pair(9, "$EXTMAX");
  d.pair(10, widthMm);
  d.pair(20, heightMm);
  d.pair(30, 0);
  d.pair(9, "$LIMMIN");
  d.pair(10, 0);
  d.pair(20, 0);
  d.pair(9, "$LIMMAX");
  d.pair(10, widthMm);
  d.pair(20, heightMm);
  d.pair(9, "$LTSCALE");
  d.pair(40, 1);
  endsec();

  section("TABLES");
  d.pair(0, "TABLE");
  d.pair(2, "LTYPE");
  d.pair(70, 2);
  for (const [name, text, pattern] of [
    ["CONTINUOUS", "Solid line", [] as number[]],
    ["DASHED", "__ __ __ __", [2, -1]],
  ] as const) {
    d.pair(0, "LTYPE");
    d.pair(2, name);
    d.pair(70, 0);
    d.pair(3, text);
    d.pair(72, 65);
    d.pair(73, pattern.length);
    d.pair(40, pattern.reduce((acc, v) => acc + Math.abs(v), 0));
    for (const v of pattern) d.pair(49, v);
  }
  d.pair(0, "ENDTAB");
  const layers: [string, number][] = [
    ["0", 7],
    ["DRAWING", 7],
    ["PIPE", 5],
    ["TEXT", 7],
  ];
  d.pair(0, "TABLE");
  d.pair(2, "LAYER");
  d.pair(70, layers.length);
  for (const [name, colour] of layers) {
    d.pair(0, "LAYER");
    d.pair(2, name);
    d.pair(70, 0);
    d.pair(62, colour);
    d.pair(6, "CONTINUOUS");
  }
  d.pair(0, "ENDTAB");
  d.pair(0, "TABLE");
  d.pair(2, "STYLE");
  d.pair(70, 1);
  d.pair(0, "STYLE");
  d.pair(2, "STANDARD");
  d.pair(70, 0);
  d.pair(40, 0);
  d.pair(41, 1);
  d.pair(50, 0);
  d.pair(71, 0);
  d.pair(42, 2.5);
  d.pair(3, "txt");
  d.pair(4, "");
  d.pair(0, "ENDTAB");
  endsec();

  section("BLOCKS");
  endsec();

  section("ENTITIES");
  d.out.push(...w.out);
  endsec();
  d.pair(0, "EOF");
  return d.out.join("\r\n") + "\r\n";
}

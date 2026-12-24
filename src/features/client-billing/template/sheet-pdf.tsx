import { Document, Font, Image, Page, Text, View } from "@react-pdf/renderer";
import FormulaParser from "fast-formula-parser";
import type { Borders, Cell, CellValue, Workbook, Worksheet } from "exceljs";
import { cellPlain } from "./recalc";

/**
 * A worksheet printed as Excel prints it: its print area, column widths, row heights, merged cells,
 * fonts, borders, fills, number formats, pictures and page setup (paper, orientation, margins, scale
 * or fit-to-page, repeated title rows). Used for the client's own bill sheets, so the PDF is their
 * sheet. Fonts: Calibri / Arial / Times New Roman are drawn with their metric-compatible twins
 * (Carlito / Arimo / Tinos), so text takes the same room.
 */

/**
 * Fonts. In the desktop app (Windows) the sheets print in the real fonts the client's Excel uses
 * (Calibri, Arial, Arial Narrow, Times New Roman, read from the Windows fonts folder); elsewhere in
 * metric-compatible ones (Carlito, Arimo, Tinos) shipped with the app.
 */
type DesktopBridge = { systemFont?: (file: string) => Promise<Uint8Array | ArrayBuffer | null> };
const SYSTEM_FONTS: Record<string, [string, string, string, string]> = {
  SheetCalibri: ["calibri.ttf", "calibrib.ttf", "calibrii.ttf", "calibriz.ttf"],
  SheetArial: ["arial.ttf", "arialbd.ttf", "ariali.ttf", "arialbi.ttf"],
  SheetArialNarrow: ["ARIALN.TTF", "ARIALNB.TTF", "ARIALNI.TTF", "ARIALNBI.TTF"],
  SheetTimes: ["times.ttf", "timesbd.ttf", "timesi.ttf", "timesbi.ttf"],
};
const FALLBACK_FONTS: Record<string, string> = { SheetCalibri: "carlito", SheetArial: "arimo", SheetArialNarrow: "carlito", SheetTimes: "tinos" };
const STYLES = [{}, { fontWeight: 700 }, { fontStyle: "italic" as const }, { fontWeight: 700, fontStyle: "italic" as const }];

let fontsLoading: Promise<void> | null = null;
let fontsReady = false;

function registerFallback(family: string, file: string, subset = "latin") {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const names = ["400-normal", "700-normal", "400-italic", "700-italic"];
  Font.register({ family, fonts: names.map((name, index) => ({ src: `${origin}/fonts/sheet/${file}-${subset}-${name}.woff`, ...STYLES[index] })) });
}

function registerExtras() {
  // Rupee sign and other characters past basic Latin: the shipped fonts' latin-ext files.
  for (const [family, file] of Object.entries(FALLBACK_FONTS)) registerFallback(`${family}-ext`, file, "latin-ext");
  Font.registerHyphenationCallback((word) => [word]);
}

/** Loads the fonts (the real Windows ones in the desktop app). Call before drawing a sheet. */
export function loadSheetFonts() {
  if (!fontsLoading)
    fontsLoading = (async () => {
      const bridge = typeof window === "undefined" ? undefined : (window as unknown as { hnDesktop?: DesktopBridge }).hnDesktop;
      for (const [family, files] of Object.entries(SYSTEM_FONTS)) {
        let urls: string[] | null = null;
        if (bridge?.systemFont) {
          try {
            const bytes = await Promise.all(files.map((file) => bridge.systemFont!(file)));
            if (bytes.every(Boolean)) urls = bytes.map((data) => URL.createObjectURL(new Blob([data as BlobPart], { type: "font/ttf" })));
          } catch {
            urls = null;
          }
        }
        if (urls) Font.register({ family, fonts: urls.map((src, index) => ({ src, ...STYLES[index] })) });
        else registerFallback(family, FALLBACK_FONTS[family]);
      }
      registerExtras();
      fontsReady = true;
    })();
  return fontsLoading;
}

/** Drawing without loadSheetFonts(): the shipped fonts. */
function registerFonts() {
  if (fontsReady || fontsLoading) return;
  fontsReady = true;
  for (const [family, file] of Object.entries(FALLBACK_FONTS)) registerFallback(family, file);
  registerExtras();
}

const fontFamily = (name?: string) => {
  const font = (name ?? "Calibri").toLowerCase();
  if (font.includes("times") || font.includes("cambria") || font.includes("georgia")) return "SheetTimes";
  if (font.includes("narrow")) return "SheetArialNarrow";
  if (font.includes("calibri") || font.includes("carlito")) return "SheetCalibri";
  return "SheetArial";
};

// ---------------------------------------------------------------- geometry

const colLetters = (letters: string) => letters.split("").reduce((total, char) => total * 26 + (char.charCodeAt(0) - 64), 0);
function parseRange(text?: string): { top: number; left: number; bottom: number; right: number } | null {
  if (!text) return null;
  const first = text.split(",")[0].replace(/^.*!/, "").replace(/\$/g, "").trim();
  const match = first.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i);
  if (!match) return null;
  return { left: colLetters(match[1].toUpperCase()), top: Number(match[2]), right: colLetters(match[3].toUpperCase()), bottom: Number(match[4]) };
}

/** Excel's column width (characters of the default font) in points. */
const widthPt = (chars: number) => Math.trunc(((256 * chars + Math.trunc(128 / 7)) / 256) * 7) * 0.75;

type Merge = { top: number; left: number; bottom: number; right: number };

function areaOf(sheet: Worksheet): Merge {
  const given = parseRange(sheet.pageSetup.printArea);
  if (given) return given;
  let bottom = 1;
  let right = 1;
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      if (cell.value !== null && cell.value !== undefined && String(cellPlain(cell) ?? "").trim() !== "") {
        bottom = Math.max(bottom, rowNumber);
        right = Math.max(right, colNumber);
      }
    });
  });
  return { top: 1, left: 1, bottom, right };
}

// ---------------------------------------------------------------- cell text

/**
 * Excel groups thousands as Windows' region does: in India 12,34,567.80, not 1,234,567.80. A format
 * with a thousands comma ("#,##0.00") is regrouped that way.
 */
function indianGrouping(text: string, format: string) {
  if (!/#,##/.test(format) || /#,##,##/.test(format)) return text;
  return text.replace(/\d{1,3}(?:,\d{3})+(?=\.|\b|$)/g, (group) => {
    const digits = group.replace(/,/g, "");
    if (digits.length <= 3) return digits;
    const last = digits.slice(-3);
    const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    return `${rest},${last}`;
  });
}

/** Text split into runs: basic Latin in the sheet font, other characters (₹...) in its latin-ext file. */
function runs(text: string) {
  const out: { text: string; ext: boolean }[] = [];
  for (const char of text) {
    const ext = char.codePointAt(0)! > 0x24f;
    const last = out.at(-1);
    if (last && last.ext === ext) last.text += char;
    else out.push({ text: char, ext });
  }
  return out;
}

/** The text Excel shows for the value with its number format. */
export function shownText(cell: Cell): string {
  const raw = cell.value as CellValue;
  const value = raw instanceof Date ? raw : cellPlain(cell);
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  const format = cell.numFmt || "General";
  try {
    const number = value instanceof Date ? value.getTime() / 86_400_000 + 25_569 : value;
    return indianGrouping(FormulaParser.SSF.format(format, number), format);
  } catch {
    return String(value);
  }
}

const argb = (color?: { argb?: string; theme?: number }) => {
  const value = color?.argb;
  if (!value || value.length < 6) return undefined;
  return `#${value.slice(-6)}`;
};

const BORDER_WIDTH: Record<string, number> = { hair: 0.3, thin: 0.6, dotted: 0.6, dashed: 0.6, dashDot: 0.6, dashDotDot: 0.6, medium: 1.2, mediumDashed: 1.2, mediumDashDot: 1.2, slantDashDot: 1.2, thick: 1.8, double: 1.8 };
const side = (border?: Partial<Borders[keyof Borders]>) => {
  if (!border || !("style" in border) || !border.style) return null;
  return { width: BORDER_WIDTH[border.style] ?? 0.6, color: argb((border as { color?: { argb?: string } }).color) ?? "#000000", dashed: /dash|dot/i.test(border.style) };
};

// ---------------------------------------------------------------- the PDF

type Layout = {
  area: Merge;
  colX: number[]; // left edge of each column (index = column number)
  colW: number[];
  rowH: number[];
  merges: Merge[];
  covered: Set<string>;
  masters: Map<string, Merge>;
};

function layoutOf(sheet: Worksheet): Layout {
  const area = areaOf(sheet);
  const defaultWidth = sheet.properties.defaultColWidth ?? 8.43;
  const defaultHeight = sheet.properties.defaultRowHeight ?? 15;
  const colX: number[] = [];
  const colW: number[] = [];
  let x = 0;
  for (let col = area.left; col <= area.right; col++) {
    const column = sheet.getColumn(col);
    const width = column.hidden ? 0 : widthPt(column.width ?? defaultWidth);
    colX[col] = x;
    colW[col] = width;
    x += width;
  }
  const rowH: number[] = [];
  for (let row = area.top; row <= area.bottom; row++) {
    const excelRow = sheet.getRow(row);
    rowH[row] = excelRow.hidden ? 0 : (excelRow.height ?? defaultHeight);
  }
  const merges: Merge[] = [];
  const covered = new Set<string>();
  const masters = new Map<string, Merge>();
  for (const range of (sheet.model as { merges?: string[] }).merges ?? []) {
    const merge = parseRange(range);
    if (!merge) continue;
    merges.push(merge);
    masters.set(`${merge.top}:${merge.left}`, merge);
    for (let row = merge.top; row <= merge.bottom; row++) for (let col = merge.left; col <= merge.right; col++) if (row !== merge.top || col !== merge.left) covered.add(`${row}:${col}`);
  }
  return { area, colX, colW, rowH, merges, covered, masters };
}

const isEmpty = (sheet: Worksheet, layout: Layout, row: number, col: number) =>
  !layout.covered.has(`${row}:${col}`) && !layout.masters.has(`${row}:${col}`) && shownText(sheet.getCell(row, col)) === "";

/** About how many lines a wrapped text takes in a box (a generous average letter width, so a tight fit counts as taller). */
const wrappedLines = (text: string, size: number, width: number) =>
  text.split(/\r?\n/).reduce((sum, paragraph) => sum + Math.max(1, Math.ceil((paragraph.length * size * 0.52) / Math.max(width, 1))), 0);

function CellBox({ sheet, layout, row, col, top, height, k }: { sheet: Worksheet; layout: Layout; row: number; col: number; top: number; height: number; k: number }) {
  const merge = layout.masters.get(`${row}:${col}`);
  const right = Math.min(merge?.right ?? col, layout.area.right);
  const width = layout.colX[right] + layout.colW[right] - layout.colX[col];
  if (width <= 0 || height <= 0) return null;
  const cell = sheet.getCell(row, col);
  const text = shownText(cell);
  const border = cell.border ?? {};
  const edge = (r: number, c: number) => sheet.getCell(r, c).border ?? {};
  const topSide = side(border.top);
  const leftSide = side(border.left);
  const rightSide = side(merge ? edge(merge.top, right).right : border.right);
  const bottomSide = side(merge ? edge(Math.min(merge.bottom, layout.area.bottom), col).bottom : border.bottom);
  const fill = cell.fill && cell.fill.type === "pattern" && cell.fill.pattern === "solid" ? argb(cell.fill.fgColor) : undefined;
  const font = cell.font ?? {};
  const align = cell.alignment ?? {};
  const value = cellPlain(cell);
  const horizontal = align.horizontal && (align.horizontal as string) !== "general" && align.horizontal !== "fill" ? align.horizontal : typeof value === "number" ? "right" : typeof value === "boolean" ? "center" : "left";
  const textAlign = horizontal === "centerContinuous" ? "center" : horizontal === "justify" || horizontal === "distributed" ? "justify" : (horizontal as "left" | "center" | "right");
  const vertical = align.vertical === "top" ? "flex-start" : align.vertical === "middle" ? "center" : align.vertical === "justify" || align.vertical === "distributed" ? "center" : "flex-end";
  const wrap = Boolean(align.wrapText) || Boolean(merge && merge.bottom > merge.top);
  // Unwrapped text runs over empty neighbours, as in Excel.
  let textLeft = 0;
  let textWidth = width;
  if (text && !wrap) {
    const size = (font.size ?? 11) * 0.55;
    const need = text.length * size;
    if (need > width) {
      if (textAlign === "left" || textAlign === "justify") {
        for (let next = right + 1; next <= layout.area.right && textWidth < need && isEmpty(sheet, layout, row, next); next++) textWidth += layout.colW[next];
      } else if (textAlign === "right") {
        for (let prev = col - 1; prev >= layout.area.left && textWidth < need && isEmpty(sheet, layout, row, prev); prev--) {
          textWidth += layout.colW[prev];
          textLeft -= layout.colW[prev];
        }
      } else {
        let grow = 0;
        for (let step = 1; textWidth + grow * 2 < need && col - step >= layout.area.left && right + step <= layout.area.right && isEmpty(sheet, layout, row, col - step) && isEmpty(sheet, layout, row, right + step); step++) grow += Math.min(layout.colW[col - step], layout.colW[right + step]);
        textLeft -= grow;
        textWidth += grow * 2;
      }
    }
  }
  const wrappedHeight = wrap && text ? wrappedLines(text, font.size ?? 11, textWidth - 3.2) * (font.size ?? 11) * 1.18 : 0;
  const textStyle = {
    fontFamily: fontFamily(font.name),
    fontSize: (font.size ?? 11) * k,
    fontWeight: font.bold ? 700 : 400,
    fontStyle: font.italic ? ("italic" as const) : ("normal" as const),
    textDecoration: font.underline ? ("underline" as const) : undefined,
    color: argb(font.color) ?? "#000000",
    lineHeight: 1.18,
  };
  const renderRuns = (value: string) =>
    runs(value).map((run, index) =>
      run.ext ? (
        <Text key={index} style={{ fontFamily: `${fontFamily(font.name)}-ext` }}>
          {run.text}
        </Text>
      ) : (
        run.text
      ),
    );
  const accountingMatch = /\*/.test(cell.numFmt ?? "") && typeof value === "number" ? text.match(/^\s*([^\d\s(-]*)\s*(.*?)\s*$/) : null;
  const accounting = accountingMatch && accountingMatch[1] ? { symbol: accountingMatch[1], number: accountingMatch[2] } : null;
  const line = (s: ReturnType<typeof side>) => (s ? { width: s.width, color: s.color, style: s.dashed ? ("dashed" as const) : ("solid" as const) } : null);
  const [t, l, r, b] = [line(topSide), line(leftSide), line(rightSide), line(bottomSide)];
  return (
    <>
      <View
        style={{
          position: "absolute",
          left: layout.colX[col] * k,
          top: top * k,
          width: width * k,
          height: height * k,
          backgroundColor: fill,
          borderTopWidth: (t?.width ?? 0) * k,
          borderTopColor: t?.color,
          borderTopStyle: t?.style,
          borderLeftWidth: (l?.width ?? 0) * k,
          borderLeftColor: l?.color,
          borderLeftStyle: l?.style,
          borderRightWidth: (r?.width ?? 0) * k,
          borderRightColor: r?.color,
          borderRightStyle: r?.style,
          borderBottomWidth: (b?.width ?? 0) * k,
          borderBottomColor: b?.color,
          borderBottomStyle: b?.style,
        }}
      />
      {text ? (
        <View
          style={{
            position: "absolute",
            left: (layout.colX[col] + textLeft) * k,
            top: top * k,
            width: textWidth * k,
            height: height * k,
            paddingLeft: (1.6 + (align.indent ?? 0) * 6) * k,
            paddingRight: 1.6 * k,
            display: "flex",
            flexDirection: "column",
            justifyContent: vertical,
            // One line, cut where the next filled cell starts (as Excel); wrapped text stays in its box.
            overflow: "hidden",
          }}
        >
          {accounting ? (
            // Accounting format ("₹ * #,##0"): the symbol at the left edge, the number at the right.
            <View style={{ display: "flex", flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={textStyle}>{renderRuns(accounting.symbol)}</Text>
              <Text style={textStyle}>{renderRuns(accounting.number)}</Text>
            </View>
          ) : wrap ? (
            // Wrapped text taller than its box: placed by its alignment and cut by the box, as Excel shows it
            // (in the flow react-pdf would cut it with "...").
            wrappedHeight > height ? (
              <Text style={{ ...textStyle, textAlign, position: "absolute", top: (vertical === "center" ? (height - wrappedHeight) / 2 : vertical === "flex-end" ? height - wrappedHeight : 0) * k, left: (1.6 + (align.indent ?? 0) * 6) * k, width: (textWidth - 3.2 - (align.indent ?? 0) * 6) * k }}>{renderRuns(text)}</Text>
            ) : (
              <Text style={{ ...textStyle, textAlign }}>{renderRuns(text)}</Text>
            )
          ) : (
            // One line: an absolutely placed text box (react-pdf would otherwise wrap and cut it with "..."), cut by the cell's box.
            <View style={{ position: "relative", height: (font.size ?? 11) * k * 1.18 }}>
              <Text
                style={{
                  ...textStyle,
                  position: "absolute",
                  top: 0,
                  width: 4000,
                  textAlign,
                  ...(textAlign === "right" ? { right: 0 } : textAlign === "center" ? { left: (textWidth * k - 3.2 * k - 4000) / 2 } : { left: 0 }),
                }}
              >
                {renderRuns(text)}
              </Text>
            </View>
          )}
        </View>
      ) : null}
    </>
  );
}

type PageSpec = { width: number; height: number; margin: { left: number; right: number; top: number; bottom: number }; scale: number; centred: boolean };

function pageSpec(sheet: Worksheet, layout: Layout): PageSpec {
  const setup = sheet.pageSetup;
  const a4 = { width: 595.28, height: 841.89 };
  const letter = { width: 612, height: 792 };
  const paper = (setup.paperSize as number | undefined) === 1 ? letter : a4;
  const landscape = setup.orientation === "landscape";
  const width = landscape ? paper.height : paper.width;
  const height = landscape ? paper.width : paper.height;
  const m = setup.margins ?? { left: 0.7, right: 0.7, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 };
  const margin = { left: m.left * 72, right: m.right * 72, top: m.top * 72, bottom: m.bottom * 72 };
  const contentW = layout.colX[layout.area.right] + layout.colW[layout.area.right];
  const contentH = layout.rowH.slice(layout.area.top, layout.area.bottom + 1).reduce((sum, h) => sum + (h ?? 0), 0);
  const printableW = width - margin.left - margin.right;
  const printableH = height - margin.top - margin.bottom;
  let scale = (setup.scale ?? 100) / 100;
  if (setup.fitToPage) {
    const fitW = setup.fitToWidth ?? 1;
    const fitH = setup.fitToHeight ?? 1;
    scale = 1;
    if (fitW > 0) scale = Math.min(scale, (printableW * fitW) / contentW);
    if (fitH > 0) scale = Math.min(scale, (printableH * fitH) / contentH);
  }
  return { width, height, margin, scale, centred: Boolean(setup.horizontalCentered) };
}

/** The rows of each page: the sheet's rows split by height (title rows repeated at the top). */
function pagesOf(sheet: Worksheet, layout: Layout, spec: PageSpec) {
  const room = (spec.height - spec.margin.top - spec.margin.bottom) / spec.scale;
  const titles = parseRange(sheet.pageSetup.printTitlesRow ? `A${sheet.pageSetup.printTitlesRow.replace(/\$/g, "").split(":")[0]}:A${sheet.pageSetup.printTitlesRow.replace(/\$/g, "").split(":")[1]}` : undefined);
  const titleRows = titles ? Array.from({ length: titles.bottom - titles.top + 1 }, (_, index) => titles.top + index) : [];
  const titleH = titleRows.reduce((sum, row) => sum + (layout.rowH[row] ?? 15), 0);
  const breaks = new Set(((sheet as unknown as { rowBreaks?: { id: number }[] }).rowBreaks ?? []).map((brk) => brk.id));
  const pages: number[][] = [];
  let current: number[] = [];
  let used = 0;
  for (let row = layout.area.top; row <= layout.area.bottom; row++) {
    const h = layout.rowH[row] ?? 15;
    const extra = pages.length && titleRows.length && !current.length ? titleH : 0;
    if (current.length && used + h + extra > room) {
      pages.push(current);
      current = [];
      used = titleRows.length ? titleH : 0;
    }
    current.push(row);
    used += h;
    if (breaks.has(row)) {
      pages.push(current);
      current = [];
      used = titleRows.length ? titleH : 0;
    }
  }
  if (current.length) pages.push(current);
  return pages.map((rows, index) => (index > 0 && titleRows.length ? [...titleRows.filter((row) => !rows.includes(row)), ...rows] : rows));
}

function pictures(sheet: Worksheet, workbook: Workbook, layout: Layout) {
  const out: { src: string; x: number; y: number; w: number; h: number; row: number }[] = [];
  const rowTop = (row: number) => {
    let y = 0;
    for (let r = layout.area.top; r < row; r++) y += layout.rowH[r] ?? 15;
    return y;
  };
  for (const image of sheet.getImages()) {
    const media = workbook.getImage(Number(image.imageId)) as { buffer?: ArrayBuffer | Uint8Array; base64?: string; extension?: string };
    const ext = (media.extension ?? "png").toLowerCase();
    if (!/png|jpe?g|gif/.test(ext)) continue; // EMF / WMF can't be drawn in a PDF here
    const base64 = media.base64 ?? (media.buffer ? btoa(String.fromCharCode(...new Uint8Array(media.buffer as ArrayBuffer))) : "");
    if (!base64) continue;
    // Anchors as Excel stores them: a cell plus an offset in EMU (12,700 per point). An offset past its
    // cell's edge is held at the edge, as Excel draws it.
    type Anchor = { nativeCol: number; nativeColOff: number; nativeRow: number; nativeRowOff: number; col: number; row: number };
    const range = image.range as unknown as { tl: Anchor; br?: Anchor; ext?: { width: number; height: number } };
    const at = (anchor: Anchor) => {
      const col = (anchor.nativeCol ?? Math.floor(anchor.col)) + 1;
      const row = (anchor.nativeRow ?? Math.floor(anchor.row)) + 1;
      const colOff = anchor.nativeColOff !== undefined ? anchor.nativeColOff / 12700 : (anchor.col % 1) * (layout.colW[col] ?? 0);
      const rowOff = anchor.nativeRowOff !== undefined ? anchor.nativeRowOff / 12700 : (anchor.row % 1) * (layout.rowH[row] ?? 15);
      const x = (layout.colX[col] ?? 0) + Math.min(colOff, layout.colW[col] ?? colOff);
      const y = rowTop(row) + Math.min(rowOff, layout.rowH[row] ?? rowOff);
      return { x, y, row };
    };
    const tl = at(range.tl);
    const br = range.br ? at(range.br) : null;
    const w = br ? br.x - tl.x : (range.ext?.width ?? 100) * 0.75;
    const h = br ? br.y - tl.y : (range.ext?.height ?? 50) * 0.75;
    out.push({ src: `data:image/${ext === "jpg" ? "jpeg" : ext};base64,${base64}`, x: tl.x, y: tl.y, w, h, row: tl.row });
  }
  return out;
}

/** One worksheet as PDF pages (for a Document). */
export function SheetPages({ workbook, sheet }: { workbook: Workbook; sheet: Worksheet }) {
  registerFonts();
  const layout = layoutOf(sheet);
  const spec = pageSpec(sheet, layout);
  const pages = pagesOf(sheet, layout, spec);
  const images = pictures(sheet, workbook, layout);
  const contentW = layout.colX[layout.area.right] + layout.colW[layout.area.right];
  const offsetX = spec.centred ? (spec.width - spec.margin.left - spec.margin.right - contentW * spec.scale) / 2 : 0;
  return (
    <>
      {pages.map((rows, index) => {
        let y = 0;
        const placed = rows.map((row) => {
          const top = y;
          y += layout.rowH[row] ?? 15;
          return { row, top };
        });
        const topOf = new Map(placed.map((item) => [item.row, item.top]));
        return (
          <Page key={index} size={[spec.width, spec.height]} style={{ backgroundColor: "#ffffff" }}>
            <View style={{ position: "absolute", left: spec.margin.left + offsetX, top: spec.margin.top, width: contentW * spec.scale, height: y * spec.scale }}>
              {placed.flatMap(({ row, top }) =>
                Array.from({ length: layout.area.right - layout.area.left + 1 }, (_, i) => layout.area.left + i).map((col) => {
                  if (layout.covered.has(`${row}:${col}`)) return null;
                  const merge = layout.masters.get(`${row}:${col}`);
                  // A merged cell spans the rows of it that are on this page.
                  let height = layout.rowH[row] ?? 15;
                  if (merge) for (let r = row + 1; r <= merge.bottom && topOf.has(r); r++) height += layout.rowH[r] ?? 15;
                  return <CellBox key={`${row}:${col}`} sheet={sheet} layout={layout} row={row} col={col} top={top} height={height} k={spec.scale} />;
                }),
              )}
              {images
                .filter((image) => topOf.has(image.row))
                .map((image, i) => {
                  // Its offset inside its row, placed on that row's spot on this page.
                  let rowTop = 0;
                  for (let r = layout.area.top; r < image.row; r++) rowTop += layout.rowH[r] ?? 15;
                  // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt
                  return <Image key={i} src={image.src} style={{ position: "absolute", left: image.x * spec.scale, top: (topOf.get(image.row)! + (image.y - rowTop)) * spec.scale, width: image.w * spec.scale, height: image.h * spec.scale }} />;
                })}
            </View>
          </Page>
        );
      })}
    </>
  );
}

/** A Document of one or more worksheets of the workbook, in order. */
export function SheetsDocument({ workbook, sheets, title }: { workbook: Workbook; sheets: Worksheet[]; title?: string }) {
  return (
    <Document title={title}>
      {sheets.map((sheet) => (
        <SheetPages key={sheet.name} workbook={workbook} sheet={sheet} />
      ))}
    </Document>
  );
}

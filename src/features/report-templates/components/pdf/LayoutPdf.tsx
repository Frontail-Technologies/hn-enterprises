"use client";

import { LaneSketchPdf } from "../../lane-sketch/LaneSketchPdf";
import { Document, Font, Image, Page, Text, View } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/types";
import type { ImageSlot, LayoutBlock, LayoutCell, LayoutPage, ReportData, ReportLayout } from "../../layout/types";
import { IsometricPdf, SignaturePdf } from "./IsometricPdf";

// Paper forms never hyphenate ("PRES-SURE"): words wrap whole.
Font.registerHyphenationCallback((word) => [word]);

const LINE = 0.75;
const INK = "#111111";
const HAND = "#1f3270";
const FILL = "#eeeeee";

/**
 * `{{field}}` refs replaced by their values (missing ones print blank, like an unfilled form).
 * `{{field|text}}` prints `text` when the field is empty (e.g. "Yes / No" to tick by hand).
 */
function fill(text: string, data: ReportData) {
  return text.replace(/\{\{\s*([\w.]+)\s*(?:\|([^}]*))?\}\}/g, (_match, key: string, fallback?: string) => data.values[key] || (fallback ?? ""));
}

function cellText(cell: LayoutCell, data: ReportData) {
  if (cell.field) return data.values[cell.field] ?? "";
  return cell.text ? fill(cell.text, data) : "";
}

/** A label the admin renamed (by field ref), else the layout's own. */
function labelOf(cell: LayoutCell, data: ReportData) {
  if (!cell.label) return "";
  return (cell.field && data.fieldLabels?.[cell.field]) || cell.label;
}

function imageSrc(slot: ImageSlot | "sketch", data: ReportData) {
  return data.images[slot];
}

/** Page content width in points (A4 minus margins). */
const contentWidth = (landscape?: boolean) => (landscape ? 842 : 595) - 2 * 22;

type CellProps = { cell: LayoutCell; data: ReportData; plain?: boolean; height?: number; renamed?: string; pad?: number; rowH?: number };

/** A cell holding its own rows (spans several rows of its neighbours, like a merged Excel cell). */
function StackCell({ cell, data, pad, rowH }: CellProps) {
  const rows = cell.stack ?? [];
  return (
    <View style={{ width: `${cell.w}%`, flexDirection: "column" }}>
      {rows.map((row, index) => (
        <View key={index} style={{ flexDirection: "row", minHeight: row.h ?? rowH ?? 15, flexGrow: index === rows.length - 1 ? 1 : 0 }}>
          {row.cells.map((inner, cellIndex) => (
            <CellView key={cellIndex} cell={inner} data={data} height={row.h} pad={pad} rowH={rowH} />
          ))}
        </View>
      ))}
    </View>
  );
}

function CellView({ cell, data, plain, height, renamed, pad = 2.5, rowH }: CellProps) {
  if (cell.stack) return <StackCell cell={cell} data={data} pad={pad} rowH={rowH} />;
  const style: Style = {
    width: `${cell.w}%`,
    paddingHorizontal: pad,
    paddingVertical: Math.min(pad, 2.5),
    justifyContent: cell.valign === "top" ? "flex-start" : "center",
    ...(plain ? {} : { borderRightWidth: LINE, borderBottomWidth: LINE, borderColor: INK }),
    ...(cell.fill ? { backgroundColor: FILL } : {}),
  };
  if (cell.image) {
    if (cell.image === "customerSignature") {
      return (
        <View style={{ ...style, alignItems: "center" }}>
          {data.signature ? <SignaturePdf signature={data.signature} width={90} height={Math.max(20, (height ?? 40) - 6)} /> : null}
        </View>
      );
    }
    const src = imageSrc(cell.image, data);
    return (
      <View style={{ ...style, alignItems: "center" }}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt. */}
        {src ? <Image src={src} style={{ maxWidth: "100%", maxHeight: (height ?? 40) - 6, objectFit: "contain" }} /> : null}
      </View>
    );
  }
  const value = renamed || cellText(cell, data);
  const label = labelOf(cell, data);
  const textStyle: Style = {
    fontFamily: cell.bold ? "Helvetica-Bold" : "Helvetica",
    textAlign: cell.align ?? "left",
    ...(cell.size ? { fontSize: cell.size } : {}),
    ...(cell.upper ? { textTransform: "uppercase" } : {}),
    ...(cell.underline ? { textDecoration: "underline" } : {}),
    color: cell.color ?? (cell.hand ? HAND : INK),
  };
  return (
    <View style={style}>
      <Text style={textStyle}>
        {label ? <Text style={{ fontFamily: "Helvetica-Bold", color: INK }}>{label} </Text> : null}
        {value}
      </Text>
      {cell.sub ? <Text style={{ textAlign: cell.align ?? "left", fontSize: 7, marginTop: 2 }}>{fill(cell.sub, data)}</Text> : null}
    </View>
  );
}

function Grid({ block, data, topBorder, rowH, pad }: { block: Extract<LayoutBlock, { type: "grid" }>; data: ReportData; topBorder: boolean; rowH?: number; pad?: number }) {
  return (
    <View style={block.plain ? {} : { borderLeftWidth: LINE, borderColor: INK, ...(topBorder ? { borderTopWidth: LINE } : {}) }}>
      {block.rows.map((row, index) => (
        <View key={index} wrap={false} style={{ flexDirection: "row", minHeight: row.h ?? rowH ?? (block.plain ? 14 : 15) }}>
          {row.cells.map((cell, cellIndex) => {
            // A label cell before a value cell prints the admin's wording for that value, if saved.
            const next = row.cells[cellIndex + 1];
            const renamed = cell.text && !cell.field && next?.field ? data.fieldLabels?.[next.field] : undefined;
            return <CellView key={cellIndex} cell={cell} data={data} plain={block.plain} height={row.h} renamed={renamed} pad={pad} rowH={rowH} />;
          })}
        </View>
      ))}
    </View>
  );
}

const box = (topBorder: boolean): Style => ({ borderLeftWidth: LINE, borderRightWidth: LINE, borderBottomWidth: LINE, borderColor: INK, ...(topBorder ? { borderTopWidth: LINE } : {}) });

function Block({ block, data, topBorder, page }: { block: LayoutBlock; data: ReportData; topBorder: boolean; page: LayoutPage }) {
  switch (block.type) {
    case "grid":
      return <Grid block={block} data={data} topBorder={topBorder} rowH={page.rowH} pad={page.cellPad} />;
    case "title":
      return (
        <Text
          style={{
            textAlign: block.align ?? "center",
            fontSize: block.size ?? 10,
            fontFamily: block.bold === false ? "Helvetica" : "Helvetica-Bold",
            ...(block.underline ? { textDecoration: "underline" } : {}),
            marginBottom: block.space ?? 4,
          }}
        >
          {fill(block.text, data)}
        </Text>
      );
    case "spacer":
      return <View style={{ height: block.h }} />;
    case "table": {
      const rows = [...(data.lists[block.source] ?? [])];
      while (rows.length < (block.minRows ?? 0)) rows.push(block.columns.map(() => ""));
      return (
        <Grid
          topBorder={topBorder}
          rowH={page.rowH}
          data={data}
          block={{
            type: "grid",
            rows: [
              { h: block.headH, cells: block.columns.map((column) => ({ w: column.w, text: column.text, bold: true, align: "center" as const, size: block.headSize })) },
              ...rows.map((cells, rowIndex) => {
                const total = Boolean(block.totalRow) && rowIndex === rows.length - 1;
                const cellsOf = block.columns.map((column, index) => ({
                  w: column.w,
                  text: (cells[index] ?? "").replace(/\{\{/g, ""),
                  align: total ? ("center" as const) : column.align,
                  bold: total,
                  size: total ? block.totalSize : undefined,
                }));
                const span = total ? block.totalSpan ?? 0 : 0;
                // The TOTAL label over the first `span` columns, as one merged cell.
                const merged = span > 1 ? [{ ...cellsOf[0], w: cellsOf.slice(0, span).reduce((acc, cell) => acc + cell.w, 0) }, ...cellsOf.slice(span)] : cellsOf;
                return { h: total ? block.totalH ?? block.rowH : block.rowH, cells: merged };
              }),
            ],
          }}
        />
      );
    }
    case "checklist": {
      const labelW = block.labelW ?? 65;
      return (
        <Grid
          topBorder={topBorder}
          rowH={page.rowH}
          data={data}
          block={{
            type: "grid",
            rows: block.items.map((item, index) => {
              // Item text, then its answer after the first "|" (the answer may hold a `{{field|fallback}}`).
              const cut = item.indexOf("|");
              const [text, answer] = cut < 0 ? [item, undefined] : [item.slice(0, cut), item.slice(cut + 1)];
              const number = block.numbering === "letter" ? `${String.fromCharCode(97 + index)})` : `${index + 1}.`;
              return {
                h: block.rowH,
                cells:
                  block.colon === false
                    ? [
                        { w: 6, text: number, align: "center" as const },
                        { w: labelW - 6, text, bold: true },
                        { w: 100 - labelW, text: answer ?? block.answer, align: block.answerAlign ?? "center" },
                      ]
                    : [
                        { w: 6, text: number, align: "center" as const },
                        { w: labelW - 6, text },
                        { w: 4, text: ":", align: "center" as const },
                        { w: 100 - labelW - 4, text: answer ?? block.answer, align: block.answerAlign ?? "center" },
                      ],
              };
            }),
          }}
        />
      );
    }
    case "remarks":
      return (
        <View wrap={false} style={{ ...box(topBorder), minHeight: block.h, padding: 3 }}>
          <Text style={{ fontFamily: "Helvetica-Bold" }}>{block.label}</Text>
          {block.field ? <Text style={{ marginTop: 3, color: HAND }}>{data.values[block.field] ?? ""}</Text> : null}
        </View>
      );
    case "signatures": {
      const width = 100 / block.parties.length;
      if (block.style === "plain") {
        // Names only, room above for sign + stamp (no boxes, like the paper form).
        return (
          <View wrap={false} style={{ flexDirection: "row", minHeight: block.h ?? 60, alignItems: "flex-end" }}>
            {block.parties.map((party, index) => (
              <Text key={index} style={{ width: `${width}%`, textAlign: "center", fontFamily: "Helvetica-Bold" }}>
                {fill(party, data)}
              </Text>
            ))}
          </View>
        );
      }
      return (
        <View wrap={false} style={{ flexDirection: "row", borderLeftWidth: LINE, borderColor: INK, ...(topBorder ? { borderTopWidth: LINE } : {}) }}>
          {block.parties.map((party, index) => {
            const image = block.images?.[index];
            return (
              <View key={index} style={{ width: `${width}%`, minHeight: block.h ?? 60, borderRightWidth: LINE, borderBottomWidth: LINE, borderColor: INK, padding: 3 }}>
                <Text style={{ fontFamily: "Helvetica-Bold", textAlign: block.style === "signNameDate" ? "left" : "center" }}>{fill(party, data)}</Text>
                {image === "customerSignature" && data.signature ? (
                  <View style={{ alignItems: "center", marginTop: 4 }}>
                    <SignaturePdf signature={data.signature} width={100} height={(block.h ?? 60) - 22} />
                  </View>
                ) : null}
                {block.style === "signNameDate" ? (
                  <View style={{ marginTop: 10, gap: 14 }}>
                    <Text>Sign.</Text>
                    <Text>Name</Text>
                    <Text>Date</Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      );
    }
    case "drawing": {
      const width = contentWidth(page.landscape);
      const notes = (lines: string[] | undefined, align: "left" | "right") =>
        lines?.length ? (
          <View style={{ position: "absolute", [block.notesAt === "bottom" ? "bottom" : "top"]: 6, [align]: 8, gap: 3 }}>
            {lines.map((line, index) => (
              <Text key={index} style={{ color: HAND, fontSize: 8, textAlign: align }}>{fill(line, data)}</Text>
            ))}
          </View>
        ) : null;
      return (
        <View wrap={false} style={{ ...box(topBorder), height: block.h, overflow: "hidden" }}>
          {block.source === "isometric" ? (
            <IsometricPdf
              drawing={data.drawing}
              width={width - 2}
              height={block.h - 2}
              grid={block.grid}
              compass={block.compass}
              legend={block.legend}
              caption={block.caption}
            />
          ) : block.source === "sketch" && data.laneSketch ? (
            <LaneSketchPdf view={data.laneSketch} width={width - 2} height={block.h - 2} />
          ) : block.source === "sketch" && data.images.sketch ? (
            // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt.
            <Image src={data.images.sketch} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
          ) : null}
          {notes(block.notesLeft, "left")}
          {notes(block.notesRight, "right")}
        </View>
      );
    }
  }
}

/** Blocks that draw their own top line; the next one shares it instead of doubling it. */
const BORDERED = new Set<LayoutBlock["type"]>(["grid", "table", "checklist", "remarks", "signatures", "drawing"]);

/** The layout's defaults fill whatever the project / customer left empty. */
function withDefaults(layout: ReportLayout, data: ReportData): ReportData {
  if (!layout.defaults && !layout.defaultImages) return data;
  const values = { ...data.values };
  for (const [key, value] of Object.entries(layout.defaults ?? {})) if (!values[key]) values[key] = value;
  const images = { ...data.images };
  for (const [key, value] of Object.entries(layout.defaultImages ?? {})) {
    const slot = key as keyof typeof images;
    if (!images[slot]) images[slot] = value;
  }
  return { ...data, values, images };
}

function LayoutPages({ layout, data: raw }: { layout: ReportLayout; data: ReportData }) {
  const data = withDefaults(layout, raw);
  return (
    <>
      {layout.pages.map((page, pageIndex) => (
        <Page
          key={pageIndex}
          size="A4"
          orientation={page.landscape ? "landscape" : "portrait"}
          style={{ padding: 22, fontSize: page.fontSize ?? 7.5, fontFamily: "Helvetica", color: INK }}
        >
          {page.blocks.map((block, index) => {
            const previous = page.blocks[index - 1];
            const bordered = (candidate?: LayoutBlock) => Boolean(candidate && BORDERED.has(candidate.type) && !(candidate.type === "grid" && candidate.plain) && !(candidate.type === "signatures" && candidate.style === "plain"));
            return <Block key={index} block={block} data={data} page={page} topBorder={!bordered(previous)} />;
          })}
        </Page>
      ))}
    </>
  );
}

/** One report as a PDF document. */
export function LayoutPdfDocument({ layout, data, title }: { layout: ReportLayout; data: ReportData; title?: string }) {
  return (
    <Document title={title ?? "Report"}>
      <LayoutPages layout={layout} data={data} />
    </Document>
  );
}

/** The same report for many customers, one after another (ready to print). */
export function LayoutPdfBundle({ layout, items, title }: { layout: ReportLayout; items: ReportData[]; title?: string }) {
  return (
    <Document title={title ?? "Reports"}>
      {items.map((data, index) => (
        <LayoutPages key={index} layout={layout} data={data} />
      ))}
    </Document>
  );
}

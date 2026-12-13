import { svgToDxf } from "./svg-to-dxf";

/** A sheet's paper: its size in px at 96 dpi and how the print dialog should set the page. */
export type SheetPaper = { width: number; height: number; page: string; css: { width: string; height: string } };

export const A4_PORTRAIT: SheetPaper = { width: 794, height: 1123, page: "A4", css: { width: "210mm", height: "297mm" } };
export const A4_LANDSCAPE: SheetPaper = { width: 1123, height: 794, page: "A4 landscape", css: { width: "297mm", height: "210mm" } };
export const A3_LANDSCAPE: SheetPaper = { width: 1587, height: 1123, page: "A3 landscape", css: { width: "420mm", height: "297mm" } };
export const A0_LANDSCAPE: SheetPaper = { width: 4494, height: 3179, page: "A0 landscape", css: { width: "1189mm", height: "841mm" } };
export const A1_LANDSCAPE: SheetPaper = { width: 3179, height: 2245, page: "A1 landscape", css: { width: "841mm", height: "594mm" } };

function svgMarkup(svg: SVGSVGElement, paper: SheetPaper) {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.removeAttribute("class");
  copy.setAttribute("width", String(paper.width));
  copy.setAttribute("height", String(paper.height));
  return new XMLSerializer().serializeToString(copy);
}

/** The sheet as a PNG data URL (2x, sharp enough to print and to put in a report). */
export async function sheetToPngDataUrl(svg: SVGSVGElement, paper: SheetPaper = A4_PORTRAIT, pixelRatio = 2) {
  const blob = new Blob([svgMarkup(svg, paper)], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Couldn't draw the sheet"));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = paper.width * pixelRatio;
    canvas.height = paper.height * pixelRatio;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Couldn't draw the sheet");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function downloadSheetPng(svg: SVGSVGElement, fileName: string, paper: SheetPaper = A4_PORTRAIT) {
  const link = document.createElement("a");
  link.href = await sheetToPngDataUrl(svg, paper);
  link.download = fileName;
  link.click();
}

/** Downloads the sheet as an AutoCAD DXF (R12, millimetres at the paper's real size) to open and edit in CAD. */
export function downloadSheetDxf(svg: SVGSVGElement, fileName: string, paper: SheetPaper = A1_LANDSCAPE) {
  const dxf = svgToDxf(svg, { paperWidthMm: Number.parseFloat(paper.css.width) });
  const url = URL.createObjectURL(new Blob([dxf], { type: "application/dxf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName.endsWith(".dxf") ? fileName : `${fileName}.dxf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Prints the sheet (or several, one page each) alone on its page (Save as PDF works from the print dialog). */
export function printSheet(svg: SVGSVGElement | SVGSVGElement[], title: string, paper: SheetPaper = A4_PORTRAIT) {
  const pages = (Array.isArray(svg) ? svg : [svg]).map((sheet) => svgMarkup(sheet, paper)).join("");
  const frame = document.createElement("iframe");
  frame.style.position = "fixed";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) return;
  doc.open();
  doc.write(
    `<!doctype html><html><head><title>${title.replace(/</g, "")}</title><style>@page{size:${paper.page};margin:0}html,body{margin:0}svg{width:${paper.css.width};height:${paper.css.height};display:block;page-break-after:always}</style></head><body>${pages}</body></html>`,
  );
  doc.close();
  setTimeout(() => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 1000);
  }, 200);
}

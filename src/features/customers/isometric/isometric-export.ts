import { SHEET_HEIGHT, SHEET_WIDTH } from "./IsometricSheet";

function svgMarkup(svg: SVGSVGElement) {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.removeAttribute("class");
  copy.setAttribute("width", String(SHEET_WIDTH));
  copy.setAttribute("height", String(SHEET_HEIGHT));
  return new XMLSerializer().serializeToString(copy);
}

/** The sheet as a PNG data URL (2x, sharp enough to print and to put in a report). */
export async function sheetToPngDataUrl(svg: SVGSVGElement, pixelRatio = 2) {
  const blob = new Blob([svgMarkup(svg)], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Couldn't draw the sheet"));
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = SHEET_WIDTH * pixelRatio;
    canvas.height = SHEET_HEIGHT * pixelRatio;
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

export async function downloadSheetPng(svg: SVGSVGElement, fileName: string) {
  const link = document.createElement("a");
  link.href = await sheetToPngDataUrl(svg);
  link.download = fileName;
  link.click();
}

/** Prints the sheet alone on an A4 page (Save as PDF works from the print dialog). */
export function printSheet(svg: SVGSVGElement, title: string) {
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
    `<!doctype html><html><head><title>${title.replace(/</g, "")}</title><style>@page{size:A4;margin:0}html,body{margin:0}svg{width:210mm;height:297mm;display:block}</style></head><body>${svgMarkup(svg)}</body></html>`,
  );
  doc.close();
  setTimeout(() => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 1000);
  }, 200);
}

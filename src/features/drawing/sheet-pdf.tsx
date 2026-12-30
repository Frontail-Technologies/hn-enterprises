"use client";

import { sheetToPngDataUrl, type SheetPaper } from "./sheet-export";

/**
 * The sheet (or several sheets, one page each) as a PDF on its paper (each sheet drawn sharp at 3x
 * as a picture, so it looks exactly like the screen).
 */
export async function sheetPdfBlob(svg: SVGSVGElement | SVGSVGElement[], fileName: string, paper: SheetPaper) {
  const svgs = Array.isArray(svg) ? svg : [svg];
  const images: string[] = [];
  for (const sheet of svgs) images.push(await sheetToPngDataUrl(sheet, paper, 3));
  const { Document, Image, Page, pdf } = await import("@react-pdf/renderer");
  const landscape = paper.width > paper.height;
  const size = paper.page.split(" ")[0] as "A0" | "A1" | "A3" | "A4";
  return pdf(
    <Document title={fileName}>
      {images.map((image, index) => (
        <Page key={index} size={size} orientation={landscape ? "landscape" : "portrait"} style={{ padding: 0 }}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt */}
          <Image src={image} style={{ width: "100%", height: "100%" }} />
        </Page>
      ))}
    </Document>,
  ).toBlob();
}

/** Downloads the sheet (or several) as a PDF. */
export async function downloadSheetPdf(svg: SVGSVGElement | SVGSVGElement[], fileName: string, paper: SheetPaper) {
  const blob = await sheetPdfBlob(svg, fileName, paper);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName.endsWith(".pdf") ? fileName : `${fileName}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

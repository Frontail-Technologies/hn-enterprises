"use client";

import { sheetToPngDataUrl, type SheetPaper } from "./sheet-export";

/**
 * Downloads the sheet as a one-page PDF on its paper (the sheet drawn sharp at 3x as a picture,
 * so it looks exactly like the screen).
 */
export async function downloadSheetPdf(svg: SVGSVGElement, fileName: string, paper: SheetPaper) {
  const image = await sheetToPngDataUrl(svg, paper, 3);
  const { Document, Image, Page, pdf } = await import("@react-pdf/renderer");
  const landscape = paper.width > paper.height;
  const size = paper.page.split(" ")[0] as "A1" | "A3" | "A4";
  const blob = await pdf(
    <Document title={fileName}>
      <Page size={size} orientation={landscape ? "landscape" : "portrait"} style={{ padding: 0 }}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt */}
        <Image src={image} style={{ width: "100%", height: "100%" }} />
      </Page>
    </Document>,
  ).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName.endsWith(".pdf") ? fileName : `${fileName}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

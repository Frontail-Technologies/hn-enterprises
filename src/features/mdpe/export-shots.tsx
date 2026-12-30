import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { A4_LANDSCAPE } from "@/features/drawing/sheet-export";
import { sheetPdfBlob } from "@/features/drawing/sheet-pdf";
import { orderShots } from "./as-graph";
import { HddPbgSheet, loadSheetLogos, pbgSheetPages, type HddPbgSheetProps } from "./HddPbgSheet";
import { shotFileName, toDraft } from "./shot-draft";
import type { MdpeLineWithShots } from "./types";

/** A name Windows takes for a folder or file. */
const safeName = (value: string) => value.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 60).trim();

/** "<line> - <project>": the export's ZIP and the folder in it. */
export const shotsFolderName = (lineName: string, projectName: string | undefined) => [lineName, projectName ?? ""].map(safeName).filter(Boolean).join(" - ") || "HDD shots";

/**
 * Every shot of the line as its own PDF (the same sheet as the shot's PDF button), in one folder
 * named after the line and the project, downloaded as a ZIP.
 */
export async function exportLineShots(line: MdpeLineWithShots, project: HddPbgSheetProps["project"], onProgress: (done: number) => void) {
  const [{ default: JSZip }, logos] = await Promise.all([import("jszip"), loadSheetLogos(project)]);
  const folderName = shotsFolderName(line.name, project?.name);
  const zip = new JSZip();
  const folder = zip.folder(folderName)!;
  const used = new Set<string>();
  // The sheets are drawn out of the page, one shot at a time.
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    for (const [index, shot] of orderShots(line.shots).entries()) {
      const draft = toDraft(shot);
      flushSync(() =>
        root.render(
          pbgSheetPages(draft).map((_, page) => <HddPbgSheet key={`${shot.id}-${page}`} shot={draft} line={line} project={project} page={page} logos={logos} />),
        ),
      );
      const base = shotFileName(line.name, shot.shotNo);
      let name = base;
      for (let copy = 2; used.has(name.toLowerCase()); copy += 1) name = `${base}_${copy}`;
      used.add(name.toLowerCase());
      const svgs = [...host.children].filter((child): child is SVGSVGElement => child instanceof SVGSVGElement);
      const blob = await sheetPdfBlob(svgs, name, A4_LANDSCAPE);
      folder.file(`${name}.pdf`, await blob.arrayBuffer());
      onProgress(index + 1);
    }
  } finally {
    root.unmount();
  }
  const url = URL.createObjectURL(await zip.generateAsync({ type: "blob" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${folderName}.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

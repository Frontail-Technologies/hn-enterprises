import type { Workbook } from "exceljs";

/**
 * Excel keeps some logos as EMF (a Windows vector format a PDF can't hold). They are drawn here to
 * PNG in the browser (a wrapped bitmap is drawn as is, other drawings via rtf.js's EMFJS), so the printed sheet has them.
 */

type Media = { name?: string; extension?: string; buffer?: ArrayBuffer | Uint8Array; base64?: string };

const done = new Map<string, Promise<string | null>>();

const toBytes = (media: Media) => {
  if (media.buffer) return media.buffer instanceof Uint8Array ? media.buffer : new Uint8Array(media.buffer);
  if (media.base64) return Uint8Array.from(atob(media.base64), (char) => char.charCodeAt(0));
  return null;
};

const loadImage = async (blob: Blob) => {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("EMF picture couldn't be drawn"));
      image.src = url;
    });
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
};

/** The bitmaps an EMF draws (EMR_STRETCHDIBITS records), each as a BMP file and where it goes. */
function bitmapsOf(view: DataView, bytes: Uint8Array) {
  const out: { bmp: Blob; x: number; y: number; w: number; h: number }[] = [];
  let offset = view.getUint32(4, true);
  const others = new Set<number>();
  while (offset + 8 <= bytes.byteLength) {
    const type = view.getUint32(offset, true);
    const size = view.getUint32(offset + 4, true);
    if (!size) break;
    if (type === 81) {
      const at = (n: number) => view.getInt32(offset + n, true);
      const [offBmi, cbBmi, offBits, cbBits] = [at(48), at(52), at(56), at(60)];
      const header = new Uint8Array(14);
      const headerView = new DataView(header.buffer);
      header[0] = 0x42;
      header[1] = 0x4d;
      headerView.setUint32(2, 14 + cbBmi + cbBits, true);
      headerView.setUint32(10, 14 + cbBmi, true);
      const bmi = bytes.slice(offset + offBmi, offset + offBmi + cbBmi);
      const bits = bytes.slice(offset + offBits, offset + offBits + cbBits);
      out.push({ bmp: new Blob([header, bmi, bits], { type: "image/bmp" }), x: at(24), y: at(28), w: at(72), h: at(76) });
    } else if (type !== 1 && type !== 14) others.add(type);
    offset += size;
  }
  return { bitmaps: out, onlyBitmaps: others.size === 0 };
}

async function emfToPng(bytes: Uint8Array): Promise<string | null> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // EMR_HEADER: bounds (device units) at 8..24.
  const left = view.getInt32(8, true);
  const top = view.getInt32(12, true);
  const width = Math.max(1, view.getInt32(16, true) - left);
  const height = Math.max(1, view.getInt32(20, true) - top);
  const { bitmaps, onlyBitmaps } = bitmapsOf(view, bytes);
  // Drawn larger than its size for a sharp print.
  const scale = Math.min(4, 2400 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) return null;
  if (bitmaps.length && onlyBitmaps) {
    // Most Excel logos: a picture wrapped in an EMF.
    for (const bitmap of bitmaps) {
      const image = await loadImage(bitmap.bmp);
      context.drawImage(image, (bitmap.x - left) * scale, (bitmap.y - top) * scale, (bitmap.w || image.width) * scale, (bitmap.h || image.height) * scale);
    }
  } else {
    const { Renderer } = await import("rtf.js/dist/EMFJS.bundle");
    const svg = new Renderer(bytes.slice().buffer).render({ width: `${width}px`, height: `${height}px`, wExt: width, hExt: height, xExt: width, yExt: height, mapMode: 8 });
    svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const image = await loadImage(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
  }
  return canvas.toDataURL("image/png").split(",")[1] ?? null;
}

/** Replaces the workbook's EMF pictures by PNG ones (each file is drawn once per template). */
export async function rasterizeEmf(workbook: Workbook, key: string) {
  const media = ((workbook.model as unknown as { media?: Media[] }).media ?? []).filter((item) => (item.extension ?? "").toLowerCase() === "emf");
  await Promise.all(
    media.map(async (item, index) => {
      const id = `${key}|${item.name ?? index}`;
      if (!done.has(id)) {
        const bytes = toBytes(item);
        done.set(
          id,
          bytes
            ? emfToPng(bytes).catch((error: unknown) => {
                console.warn("EMF picture skipped", error);
                return null;
              })
            : Promise.resolve(null),
        );
      }
      const png = await done.get(id)!;
      if (!png) return;
      item.extension = "png";
      item.base64 = png;
      delete item.buffer;
    }),
  );
}

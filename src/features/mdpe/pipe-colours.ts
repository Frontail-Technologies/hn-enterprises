import type { MdpePipeSize } from "./types";

/**
 * One colour per MDPE pipe size for the whole app (PBG sheet, Road Layout (Map), AS GRAPH, Network
 * Map and its KML / A3 sheet, the GC lane sketch report), as the client's Excel sheets draw the pipe:
 * 32 mm purple, 63 mm green, 90 mm blue (the Excel's own colours). 20 mm light blue and 125 mm orange
 * are not in the client's sheets. Unknown size: grey.
 */
export const PIPE_COLOURS: Record<MdpePipeSize, string> = { "20": "#00b0f0", "32": "#7030a0", "63": "#00b050", "90": "#0070c0", "125": "#ffc000" };
export const UNKNOWN_SIZE_COLOUR = "#64748b";

/** The size's colour ("63", "63 mm", "Ø63"...), else `fallback`. */
export const pipeColourOf = (size: string | null | undefined, fallback = UNKNOWN_SIZE_COLOUR) => PIPE_COLOURS[String(size ?? "").replace(/\D/g, "") as MdpePipeSize] ?? fallback;

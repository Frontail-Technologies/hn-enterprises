import type { MdpePipeSize } from "./types";

/**
 * Pipe colours on the network map, as the client's Google My Maps: 32 mm purple, 63 mm green,
 * 90 mm blue, 125 mm red (20 mm orange, as the GC sheets). Unknown size: grey.
 */
export const NETWORK_COLOURS: Record<MdpePipeSize, string> = { "20": "#f79646", "32": "#7b2cbf", "63": "#16a34a", "90": "#1d4ed8", "125": "#dc2626" };
export const UNKNOWN_SIZE_COLOUR = "#64748b";
export const networkColour = (size: string | null | undefined) => NETWORK_COLOURS[String(size ?? "").replace(/\D/g, "") as MdpePipeSize] ?? UNKNOWN_SIZE_COLOUR;

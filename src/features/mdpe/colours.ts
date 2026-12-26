import { PIPE_COLOURS, UNKNOWN_SIZE_COLOUR, pipeColourOf } from "./pipe-colours";

/** Pipe colours on the network map: the app's one colour per size (pipe-colours.ts). */
export const NETWORK_COLOURS = PIPE_COLOURS;
export { UNKNOWN_SIZE_COLOUR };
export const networkColour = (size: string | null | undefined) => pipeColourOf(size);

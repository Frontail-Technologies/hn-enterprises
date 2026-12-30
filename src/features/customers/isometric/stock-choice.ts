/** The 20 mm MDPE pipe in the stock preview (from the server): `included` is its default tick. */
export type PipeChoice = { qty: number; entered: boolean; included: boolean; byHand: boolean };

/** Whether the pipe's tick shows on: the admin's tick, else the server's default; never at 0 m or hand-entered. */
export function pipeTicked(pipe: PipeChoice | null | undefined, tick: boolean | null) {
  if (!pipe) return false;
  return (tick ?? pipe.included) && !pipe.byHand && pipe.qty > 0;
}

/**
 * What the confirm sends as `includePipe`. At 0 m a pipe entered before must go: true, so the server
 * takes the entry back (false would leave it as it is). No pipe: nothing (the server's default).
 */
export function includePipeFlag(pipe: PipeChoice | null | undefined, tick: boolean | null): boolean | undefined {
  if (!pipe) return undefined;
  if (pipe.qty <= 0 && pipe.entered && !pipe.byHand) return true;
  return pipeTicked(pipe, tick);
}

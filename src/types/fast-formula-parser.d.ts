/** fast-formula-parser (MIT) ships no types: the parts the bill template uses. */
declare module "fast-formula-parser" {
  type Position = { sheet: string; row: number; col: number };
  type RangeRef = { sheet: string; from: { row: number; col: number }; to: { row: number; col: number } };
  type Value = number | string | boolean | null | undefined | unknown[][];
  export default class FormulaParser {
    constructor(config: {
      onCell?: (ref: Position) => Value;
      onRange?: (ref: RangeRef) => Value[][];
      onVariable?: (name: string, sheet: string) => Position | RangeRef | null;
      functions?: Record<string, (...args: unknown[]) => unknown>;
    });
    parse(formula: string, position: Position, allowReturnArray?: boolean): unknown;
    static SSF: { format: (fmt: string | number, value: unknown, options?: Record<string, unknown>) => string };
    static FormulaError: new (...args: unknown[]) => { _error?: string; error?: string };
  }
}

declare module "rtf.js/dist/EMFJS.bundle" {
  export class Renderer {
    constructor(blob: ArrayBuffer);
    render(info: { width: string; height: string; wExt: number; hExt: number; xExt: number; yExt: number; mapMode: number }): SVGElement;
  }
}

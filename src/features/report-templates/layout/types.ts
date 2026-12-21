import type { LaneSketchView } from "../lane-sketch/lane-sketch";
import type { IsometricDrawing } from "@/features/customers/isometric/isometric";
import type { CustomerSignature } from "@/features/customers/types/customer.types";

/**
 * A report is a stored layout (plain JSON, so a template builder can edit it later):
 * pages of blocks, and blocks of bordered rows and cells like the paper forms.
 * Cell text may hold `{{field}}` refs; `field` prints one value (see fields.ts).
 */

export type Align = "left" | "center" | "right";

/** Pictures a cell can hold. */
export type ImageSlot = "consultantLogo" | "clientLogo" | "contractorLogo" | "customerSignature";

export type LayoutCell = {
  /** Width in % of the row. */
  w: number;
  text?: string;
  field?: string;
  /** A smaller second line in the same cell (e.g. the client's sub-title under its name). */
  sub?: string;
  /** Printed before the value in the same cell ("LABEL: value"). */
  label?: string;
  image?: ImageSlot;
  bold?: boolean;
  align?: Align;
  /** Grey background (headings). */
  fill?: boolean;
  size?: number;
  upper?: boolean;
  underline?: boolean;
  /** Blue "filled in by hand" look for customer values. */
  hand?: boolean;
  color?: string;
  /** Text at the top of the cell (default: middle). */
  valign?: "top" | "middle";
  /**
   * Rows inside this cell (widths in % of the cell): a cell that spans several rows next to
   * cells that don't, like Excel's merged cells.
   */
  stack?: LayoutRow[];
};

export type LayoutRow = { cells: LayoutCell[]; h?: number };

export type LayoutBlock =
  /** Bordered rows of cells (`plain`: no borders, e.g. a letter-style info list). */
  | { type: "grid"; rows: LayoutRow[]; plain?: boolean }
  | { type: "title"; text: string; align?: Align; size?: number; underline?: boolean; bold?: boolean; space?: number }
  /** Rows from a list in the data (readings, customers...), padded to `minRows`. */
  | {
      type: "table";
      source: string;
      columns: { text: string; w: number; align?: Align }[];
      minRows?: number;
      rowH?: number;
      title?: string;
      /** The last row is a TOTAL row (bold). */
      totalRow?: boolean;
      /** Header font size (long column names). */
      headSize?: number;
      /** Header row height. */
      headH?: number;
      /** TOTAL row: its label spans the first N columns (Excel's merged "TOTAL=" cell), in this size. */
      totalSpan?: number;
      totalSize?: number;
      totalH?: number;
    }
  | {
      type: "checklist";
      /** "Item text" or "Item text|Its own answer choices". */
      items: string[];
      answer: string;
      /** "1." / "a)" numbering. */
      numbering?: "number" | "letter";
      labelW?: number;
      rowH?: number;
      /** Print a ":" column between item and answer (default yes). */
      colon?: boolean;
      answerAlign?: "left" | "center";
    }
  /** Isometric drawing (customer), uploaded sketch (batch) or an empty box, with notes in the corners. */
  | {
      type: "drawing";
      source: "isometric" | "sketch" | "blank";
      h: number;
      notesLeft?: string[];
      notesRight?: string[];
      grid?: boolean;
      compass?: boolean;
      /** "left": pipe size colours top-left and the compass alone top-right (Excel job card). */
      legend?: "compass" | "left";
      /** Small boxed caption under the compass (e.g. "ISOMETRIC"). */
      caption?: string;
      /** Where the notes go (default top corners). */
      notesAt?: "top" | "bottom";
    }
  | { type: "remarks"; label: string; field?: string; h: number }
  /** One box per party; `images` puts a picture (the customer's signature) in the matching box. */
  | { type: "signatures"; parties: string[]; style?: "box" | "signNameDate" | "plain"; h?: number; images?: (ImageSlot | null)[] }
  | { type: "spacer"; h: number };

export type LayoutPage = {
  blocks: LayoutBlock[];
  landscape?: boolean;
  fontSize?: number;
  /** Height of grid rows that don't set their own (the paper forms have roomy rows). */
  rowH?: number;
  /** Padding inside cells (default 2.5; dense Excel-like forms use less). */
  cellPad?: number;
};

export type ReportLayout = {
  pages: LayoutPage[];
  /** Printed when the project has no value of its own (the form's usual wording / values). */
  defaults?: Record<string, string>;
  /** Pictures used when the project has none (e.g. the client's logo). */
  defaultImages?: Partial<Record<ImageSlot, string>>;
};

/** Customer reports are made per customer; batch reports for a group (lane / section / area). */
export type ReportLevel = "customer" | "batch";

export type ReportKind = "job_card" | "jmr" | "conversion" | "testing" | "pre_commissioning" | "gc_pe" | "gi_summary";

/** Something typed when a batch report is made (dates, readings, counts...). */
export type ReportInput = {
  key: string;
  label: string;
  type: "text" | "date" | "number" | "readings" | "image" | "textarea";
  /** Default from the project's report settings (a settings key). */
  defaultFrom?: string;
  hint?: string;
};

export type ReportTemplateLayoutDefinition = {
  id: string;
  kind: ReportKind;
  level: ReportLevel;
  title: string;
  category: string;
  description: string;
  layout: ReportLayout;
  /** Batch reports: what is typed when the report is made. */
  inputs?: ReportInput[];
};

export type ReportTableRow = string[];

/** Everything a layout can print: flat values by field ref, row lists, pictures and the drawing. */
export type ReportData = {
  values: Record<string, string>;
  lists: Record<string, ReportTableRow[]>;
  images: Partial<Record<ImageSlot | "sketch", string>>;
  drawing?: IsometricDrawing | null;
  signature?: CustomerSignature | null;
  /** GCD PE: the lane sketch the system draws (absent when the report uses an uploaded picture). */
  laneSketch?: LaneSketchView;
  /** Admin label edits by field ref. */
  fieldLabels?: Record<string, string>;
};

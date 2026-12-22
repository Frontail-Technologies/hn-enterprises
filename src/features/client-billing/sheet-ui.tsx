import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const nf = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 12,34,567.5 (blank for 0 when `blankZero`). */
export const qty = (value: number, blankZero = false) => (blankZero && !value ? "" : nf.format(value));
/** 12,34,567.50 */
export const rupees = (value: number) => money.format(value);

export type SheetColumn = { key: string; label: ReactNode; align?: "left" | "right" | "center"; width?: string; className?: string };

/**
 * A read-only sheet of the bill as the client's Excel shows it: bordered cells, header row, total row.
 * Cell values are what the row gives for each column key.
 */
export function SheetTable({
  columns,
  rows,
  total,
  empty = "Nothing in this period.",
  className,
}: {
  columns: SheetColumn[];
  rows: Record<string, ReactNode>[];
  total?: Record<string, ReactNode>;
  empty?: string;
  className?: string;
}) {
  return (
    <div className={cn("overflow-x-auto rounded-lg border border-border", className)}>
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="bg-muted/60">
            {columns.map((column) => (
              <th
                key={column.key}
                style={column.width ? { width: column.width } : undefined}
                className={cn("border-b border-border px-2.5 py-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase", column.align === "right" ? "text-right" : column.align === "center" ? "text-center" : "text-left")}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((row, index) => (
              <tr key={index} className="border-b border-border/60 last:border-b-0 hover:bg-muted/30">
                {columns.map((column) => (
                  <td key={column.key} className={cn("px-2.5 py-1.5 align-top select-text", column.align === "right" ? "text-right tabular-nums" : column.align === "center" ? "text-center" : "", column.className)}>
                    {row[column.key]}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={columns.length} className="px-2.5 py-6 text-center text-muted-foreground">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
        {total ? (
          <tfoot>
            <tr className="border-t-2 border-border bg-muted/40 font-semibold">
              {columns.map((column) => (
                <td key={column.key} className={cn("px-2.5 py-1.5", column.align === "right" ? "text-right tabular-nums" : "")}>
                  {total[column.key]}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

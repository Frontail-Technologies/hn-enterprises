import type { ReactNode } from "react";
import { CaretRightIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { sortMaterials, sortMdpeMaterials } from "../../fittings/fittings";

export type ValueItem = { label: string; value: ReactNode };

const KEEP_CAPITAL = new Set(["GI", "GC", "TF", "PCC", "RCC"]);
/** The client's sheet names are in capitals ("GI TESTING DATE"); on a page they read "GI testing date". */
export function readableLabel(label: string) {
  if (label !== label.toUpperCase() && !/^[A-Z]{3,} [A-Z]{3,}/.test(label)) return label;
  const text = label.replace(/[A-Za-z]+/g, (word) => (KEEP_CAPITAL.has(word) ? word : word === "MTR" ? "m" : word.toLowerCase()));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const isBlank = (value: ReactNode) => value === null || value === undefined || value === false || (typeof value === "string" && ["", "-"].includes(value.trim()));

/** A long text (an address, a remark) gets more room than a number. */
const width = (value: ReactNode) => (typeof value !== "string" || value.length <= 36 ? "" : value.length <= 90 ? "sm:col-span-2" : "col-span-full");

/** What is filled in, a small label above each value; the blank fields are counted, and named on a click. */
export function FilledValues({ items, empty = "Nothing filled in yet." }: { items: ValueItem[]; empty?: string }) {
  const filled = items.filter((item) => !isBlank(item.value));
  const blank = items.filter((item) => isBlank(item.value));
  return (
    <div className="space-y-3">
      {filled.length ? (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3.5 sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]">
          {filled.map((item) => (
            <div key={item.label} className={cn("min-w-0", width(item.value))}>
              <dt className="text-meta break-words">{readableLabel(item.label)}</dt>
              <dd className="mt-0.5 text-sm font-medium break-words text-foreground">{item.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
      {blank.length ? (
        <details className="group text-meta">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 hover:text-foreground [&::-webkit-details-marker]:hidden">
            <CaretRightIcon className="transition-transform group-open:rotate-90" />
            {blank.length} {blank.length === 1 ? "field" : "fields"} left blank
          </summary>
          <p className="mt-1.5 pl-4">{blank.map((item) => readableLabel(item.label)).join(", ")}</p>
        </details>
      ) : null}
    </div>
  );
}

/** The fittings of a customer (stock material and how many) as values. */
export const materialItems = (materials: Record<string, string>, kind: "gi" | "mdpe" = "gi"): ValueItem[] =>
  (kind === "mdpe" ? sortMdpeMaterials : sortMaterials)(Object.entries(materials).map(([name, qty]) => ({ name, qty }))).map(({ name, qty }) => ({ label: name, value: qty }));

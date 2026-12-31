import { WarningIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { giTotalMismatch } from "../utils/gi-total";

/** Under the GI lengths: the typed 1/2" total isn't what TF + inlet + outlet give. `onFix`: a button puts the right one. */
export function GiTotalWarning({ gi, onFix }: { gi: object; onFix?: (total: string) => void }) {
  const values = gi as Record<string, unknown>;
  const expected = giTotalMismatch(values);
  if (expected === null) return null;
  return (
    <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
      <WarningIcon size={18} weight="fill" className="shrink-0" />
      <p className="min-w-0 flex-1">
        TOTAL GI PIPE 1/2&quot; is {String(values.totalGiPipeHalfInch)} m, but TF + inlet + outlet give {expected.toFixed(2)} m. Reports and billing use the total.
      </p>
      {onFix ? (
        <Button type="button" size="sm" variant="outline" onClick={() => onFix(String(expected))}>
          Use {expected.toFixed(2)}
        </Button>
      ) : null}
    </div>
  );
}

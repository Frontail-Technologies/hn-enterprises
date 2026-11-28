import type { ReactNode } from "react";

/** Key facts row at the top of a plan / DPR page. */
export function InfoStrip({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-2 rounded-card border border-border bg-card px-3 py-2 shadow-card">{children}</div>
  );
}

export function InfoItem({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className={accent ? "text-sm font-semibold text-primary" : "text-sm font-semibold text-foreground"}>{value}</p>
    </div>
  );
}

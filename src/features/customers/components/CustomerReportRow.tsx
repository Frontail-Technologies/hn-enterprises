import type { ReactNode } from "react";
import { FilePdfIcon } from "@phosphor-icons/react";

/** One report of a customer: its name, a line on where it stands, and its buttons. */
export function CustomerReportRow({ title, badge, note, children }: { title: string; badge?: ReactNode; note?: ReactNode; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <FilePdfIcon size={22} className="shrink-0 text-primary" />
      <div className="min-w-0 flex-1 basis-60">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          {badge}
        </div>
        {note ? <div className="mt-0.5 space-y-0.5 text-xs text-muted-foreground">{note}</div> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </li>
  );
}

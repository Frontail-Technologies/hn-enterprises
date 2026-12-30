"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { WarningIcon } from "@phosphor-icons/react";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { byReportNo, chosenShots, openShots, shotLengths, shotProblems, shotSizeOf } from "./bill-shots";
import { longDate, PIPE_SIZES } from "./ra-bill";
import { qty } from "./sheet-ui";
import type { BillData, BillShot } from "./types";

/**
 * The shots a draft bill bills: every shot of the project that is on no submitted bill, to tick. The
 * bill's sheets and quantities follow the ticks at once.
 */
export function ShotPicker({ data, onChange }: { data: BillData; onChange: (shotIds: string[]) => void }) {
  const [size, setSize] = useState("all");
  const [search, setSearch] = useState("");
  const rows = useMemo(
    () =>
      openShots(data)
        .map((shot) => ({ shot, size: shotSizeOf(shot) as string, reportNo: shot.laying?.reportNo?.trim() ?? "", date: shot.date ?? "", ...shotLengths(shot), problems: shotProblems(shot, data.bill) }))
        .sort((a, b) => Number(a.size || 999) - Number(b.size || 999) || byReportNo(a, b)),
    [data],
  );
  const chosen = useMemo(() => new Set(chosenShots(data).map((shot) => shot.id)), [data]);
  const billedCount = data.shots.length - rows.length;
  const text = search.trim().toLowerCase();
  const shown = rows.filter((row) => (size === "all" || (row.size || "none") === size) && (!text || `${row.reportNo} ${row.shot.lineName} ${row.shot.shotNo}`.toLowerCase().includes(text)));
  const shownChosen = shown.filter((row) => chosen.has(row.shot.id)).length;
  const sizes = [...PIPE_SIZES.filter((item) => rows.some((row) => row.size === item)), ...(rows.some((row) => !row.size) ? ["none"] : [])];
  const metres = rows.filter((row) => chosen.has(row.shot.id)).reduce((sum, row) => sum + row.openCut + row.hdd, 0);

  const set = (shots: BillShot[], on: boolean) => {
    const next = new Set(chosen);
    for (const shot of shots) {
      if (on) next.add(shot.id);
      else next.delete(shot.id);
    }
    onChange([...next]);
  };

  return (
    <SectionCard title="Shots on this bill">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm">
          <b>{chosen.size}</b> of {rows.length} unbilled shots ticked, <b>{qty(metres)} m</b>
          {billedCount ? <span className="text-muted-foreground">{` · ${billedCount} already billed, not listed`}</span> : null}
        </p>
        {["all", ...sizes].map((item) => (
          <Button key={item} type="button" size="sm" variant={size === item ? "default" : "outline"} aria-pressed={size === item} onClick={() => setSize(item)}>
            {item === "all" ? "All sizes" : item === "none" ? "No size" : `${item} mm`}
          </Button>
        ))}
        <Input className="h-8 w-56" placeholder="Search report no., road..." aria-label="Search shots" value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>
      <div className="max-h-96 overflow-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-muted text-xs text-muted-foreground">
            <tr>
              <th className="w-10 px-3 py-2">
                <Checkbox
                  aria-label="Tick every shot shown"
                  checked={shown.length > 0 && shownChosen === shown.length}
                  indeterminate={shownChosen > 0 && shownChosen < shown.length}
                  disabled={!shown.length}
                  onCheckedChange={(on) => set(shown.map((row) => row.shot), Boolean(on))}
                />
              </th>
              <th className="px-2 py-2 text-left font-medium">Laying report no.</th>
              <th className="px-2 py-2 text-left font-medium">Size</th>
              <th className="px-2 py-2 text-left font-medium">Date</th>
              <th className="px-2 py-2 text-left font-medium">Road / shot</th>
              <th className="px-2 py-2 text-right font-medium">Open cut (m)</th>
              <th className="px-2 py-2 text-right font-medium">HDD (m)</th>
              <th className="px-3 py-2 text-left font-medium">Check</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ shot, size: shotSize, reportNo, date, openCut, hdd, problems }) => (
              <tr key={shot.id} className={cn("border-t border-border", chosen.has(shot.id) ? "bg-primary/5" : "hover:bg-muted/40")}>
                <td className="px-3 py-1.5">
                  <Checkbox aria-label={`Bill shot ${reportNo || shot.shotNo}`} checked={chosen.has(shot.id)} onCheckedChange={(on) => set([shot], Boolean(on))} />
                </td>
                <td className="px-2 py-1.5 font-medium whitespace-nowrap">{reportNo || "—"}</td>
                <td className="px-2 py-1.5 whitespace-nowrap">{shotSize ? `${shotSize} mm` : "—"}</td>
                <td className="px-2 py-1.5 tabular-nums">{longDate(date) || "—"}</td>
                <td className="px-2 py-1.5">
                  <Link className="hover:underline" href={`/projects/${data.bill.projectId}/mdpe/${shot.lineId}/${shot.id}`}>
                    {shot.lineName} · shot {shot.shotNo}
                  </Link>
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums">{openCut ? qty(openCut) : "—"}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{hdd ? qty(hdd) : "—"}</td>
                <td className="px-3 py-1.5 text-xs text-warning-foreground">
                  {problems.length ? (
                    <span className="inline-flex items-center gap-1">
                      <WarningIcon className="shrink-0" /> {problems.join(", ")}
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
            {!shown.length ? (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">
                  {rows.length ? "No shot matches." : "Every shot of this project is billed."}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}

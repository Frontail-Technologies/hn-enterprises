"use client";

import { useMemo, useState, type ReactNode } from "react";
import { format, subMonths } from "date-fns";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { PageShell } from "@/components/shared/PageShell";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { WageDialog } from "@/features/commercial/components/billing/WageDialog";
import { WageRegister } from "@/features/commercial/components/billing/WageRegister";
import { useDownloadWageRegister } from "@/features/exports/hooks/useExports";

/** This month and the 11 before it. */
function monthOptions() {
  const now = new Date();
  return Array.from({ length: 12 }, (_, index) => {
    const date = subMonths(now, index);
    return { value: format(date, "yyyy-MM"), label: format(date, "MMMM yyyy") };
  });
}

/** Wage Register tab of the Attendance page. */
export function WageRegisterView({ tabs }: { tabs: ReactNode }) {
  const months = useMemo(() => monthOptions(), []);
  const [month, setMonth] = useState(months[0].value);
  const download = useDownloadWageRegister();

  function handleExport() {
    const [year, monthNumber] = month.split("-");
    download.mutate({ month: Number(monthNumber), year: Number(year) });
  }

  return (
    <PageShell
      title="Attendance"
      tabs={tabs}
      actions={
        <>
          <Select value={month} onValueChange={(value) => value && setMonth(value)}>
            <SelectTrigger className="w-full bg-card sm:w-37.5" size="sm">
              <SelectValue>{months.find((option) => option.value === month)?.label}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {months.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="grid grid-cols-2 gap-2 sm:contents">
            <WageDialog month={month} triggerLabel="Add Wage Entry" />
            <Button type="button" variant="outline" size="compact" disabled={download.isPending} onClick={handleExport}>
              <DownloadSimpleIcon size={12} />
              {download.isPending ? "Exporting..." : "Export Wage Register"}
            </Button>
          </div>
        </>
      }
    >
      <WageRegister month={month} />
    </PageShell>
  );
}

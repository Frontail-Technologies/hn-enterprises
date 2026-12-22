"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileXlsIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { DatePicker } from "@/components/shared/DatePicker";
import { EnterpriseDataGrid } from "@/components/shared/enterprise-grid/EnterpriseDataGrid";
import type { EnterpriseColumn } from "@/components/shared/enterprise-grid/types";
import { FormField } from "@/components/shared/FormField";
import { Button } from "@/components/ui/button";
import { useProjectQuery } from "@/features/projects/hooks/useProjects";
import { apiRequest } from "@/lib/api-client";
import { downloadGcSummarySheet } from "./gc-sheet-excel";
import { longDate } from "./ra-bill";

/** One customer's row of the client's "GC & Laying details" sheet (typed civil values; null = not typed). */
export type GcSummaryRow = {
  id: string;
  reportNo: string;
  trNo: string;
  name: string;
  locality: string;
  installationDate: string;
  testingDate: string;
  underGc: number;
  aboveGc: number;
  pipe32: number;
  tf: number;
  pcc: number | null;
  rcc: number | null;
  paver: number | null;
  hardRock: number | null;
};

/** The row's figures as the client's sheet works them out (their formulas where a value isn't typed). */
export function gcFigures(row: GcSummaryRow) {
  const total20 = row.underGc + row.aboveGc;
  return {
    underGc: row.underGc,
    aboveGc: row.aboveGc,
    total20,
    pipe32: row.pipe32,
    tf: row.tf,
    pcc: row.pcc ?? total20 + row.pipe32,
    rcc: row.rcc ?? row.tf,
    paver: row.paver ?? 0,
    hardRock: row.hardRock ?? 1.2 * 0.5 * total20,
  };
}
type FigureKey = keyof ReturnType<typeof gcFigures>;

const QUANTITIES: { key: FigureKey; label: string }[] = [
  { key: "underGc", label: "4MTR UNDER GC" },
  { key: "aboveGc", label: "4MTR ABOVE GC" },
  { key: "total20", label: "TOTAL 20MM LAYING" },
  { key: "pipe32", label: "32MM" },
  { key: "tf", label: 'TF (1/2" 1")' },
  { key: "pcc", label: "PCC" },
  { key: "rcc", label: "RCC/NALA CROSSING" },
  { key: "paver", label: "PAVER BLOCKS" },
  { key: "hardRock", label: "HARD ROCK" },
];

const two = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const COLUMNS: EnterpriseColumn<GcSummaryRow>[] = [
  { key: "reportNo", label: "REPORT NO", width: 150, pin: true, getValue: (row) => row.reportNo },
  { key: "trNo", label: "TR. NO.", width: 120, getValue: (row) => row.trNo },
  { key: "name", label: "CUSTOMER NAME", width: 200, getValue: (row) => row.name },
  { key: "locality", label: "LOCALITY", width: 300, grow: true, getValue: (row) => row.locality },
  { key: "installationDate", label: "INSTALLATION DATE", width: 185, getValue: (row) => longDate(row.installationDate) },
  { key: "testingDate", label: "TESTING/PURGING/COMMISSIONING DATE", width: 300, getValue: (row) => longDate(row.testingDate) },
  ...QUANTITIES.map(({ key, label }) => ({
    key,
    label,
    width: Math.max(120, label.length * 8 + 44),
    getValue: (row: GcSummaryRow) => gcFigures(row)[key],
    render: (row: GcSummaryRow) => <span className="block w-full text-right tabular-nums">{two.format(gcFigures(row)[key])}</span>,
  })),
];

/**
 * Client Billing → GC: the client's "GC & Laying details" sheet for the project, one row per customer
 * whose 20 mm service is laid (GC Work), totals kept at the bottom; Export gives their sheet.
 */
export function GcLayingPanel({ projectId }: { projectId: string }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { data: fetched, isLoading, isError, refetch } = useQuery({
    queryKey: ["client-billing", "gc-summary", projectId, from, to],
    queryFn: () => apiRequest<GcSummaryRow[]>(`/client-billing/projects/${projectId}/gc-summary?${new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString()}`),
    enabled: Boolean(projectId),
  });
  // Report no. order as in the sheet (GC-PKG-HN-9 before GC-PKG-HN-10).
  const rows = useMemo(() => [...(fetched ?? [])].sort((a, b) => a.reportNo.localeCompare(b.reportNo, undefined, { numeric: true }) || a.name.localeCompare(b.name)), [fetched]);
  const { data: project } = useProjectQuery(projectId);

  const footer = useMemo(
    () => (visible: GcSummaryRow[]) => ({
      reportNo: `TOTAL= (${visible.length})`,
      ...Object.fromEntries(QUANTITIES.map(({ key }) => [key, two.format(visible.reduce((sum, row) => sum + gcFigures(row)[key], 0))])),
    }),
    [],
  );

  const download = () =>
    downloadGcSummarySheet(rows, `${(project?.name ?? "project").replace(/[^\w.-]+/g, "_")}-GC-LAYING-DETAILS.xlsx`).catch((error: Error) => toast.error(error.message || "Couldn't make the Excel file"));

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-end justify-end gap-2">
        <FormField label="Installation from" className="w-40">
          <DatePicker value={from} onChange={setFrom} />
        </FormField>
        <FormField label="to" className="w-40">
          <DatePicker value={to} onChange={setTo} />
        </FormField>
        <Button type="button" variant="outline" disabled={!rows.length} onClick={() => void download()}>
          <FileXlsIcon /> Export
        </Button>
      </div>
      <EnterpriseDataGrid
        columns={COLUMNS}
        data={rows}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        itemLabel="customer"
        emptyTitle="No customer with GC laid in this project"
        maxHeightClassName="h-[calc(100vh-330px)] min-h-[360px]"
        footer={footer}
      />
    </div>
  );
}

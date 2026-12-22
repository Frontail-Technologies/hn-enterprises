"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileXlsIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { DatePicker } from "@/components/shared/DatePicker";
import { EnterpriseDataGrid } from "@/components/shared/enterprise-grid/EnterpriseDataGrid";
import type { EnterpriseColumn } from "@/components/shared/enterprise-grid/types";
import { FormField } from "@/components/shared/FormField";
import { Button } from "@/components/ui/button";
import { useProjectsQuery } from "@/features/projects/hooks/useProjects";
import { apiRequest } from "@/lib/api-client";
import { exportRowsToExcel } from "@/lib/export-excel";
import { longDate } from "./ra-bill";
import type { ProjectContract } from "./types";

/** One customer's row of the client's INDIVIDUAL SUMMARY SHEET (summary of laying & GI). */
export type GiSummaryRow = {
  id: string;
  reportNo: string;
  trNo: string;
  name: string;
  locality: string;
  meterNo: string;
  installationDate: string;
  giHalf: number;
  giThreeQuarter: number;
  giOne: number;
  isolationHalf: number;
  isolationThreeQuarter: number;
  isolationOne: number;
  applianceHalf: number;
  reg6to100: number;
  reg6to21: number;
  reg100to21: number;
  warningPlate: number;
};

type NumberKey = Exclude<keyof GiSummaryRow, "id" | "reportNo" | "trNo" | "name" | "locality" | "meterNo" | "installationDate">;

/** The sheet's quantity columns, in the client's order. */
const QUANTITIES: { key: NumberKey; label: string }[] = [
  { key: "giHalf", label: 'TOTAL GI PIPE 1/2"' },
  { key: "giThreeQuarter", label: 'GI PIPE 3/4"' },
  { key: "giOne", label: 'GI PIPE 1"' },
  { key: "isolationHalf", label: 'ISOLATION VALVE 1/2"' },
  { key: "isolationThreeQuarter", label: 'ISOLATION VALVE 3/4"' },
  { key: "isolationOne", label: 'ISOLATION VALVE 1"' },
  { key: "applianceHalf", label: "APPLIANCE VALVE 1/2" },
  { key: "reg6to100", label: "REGULATOR 6BAR-100MBAR" },
  { key: "reg6to21", label: "REGULATOR 6BAR-21MBAR" },
  { key: "reg100to21", label: "REGULATOR 100MBAR-21MBAR" },
  { key: "warningPlate", label: "WARNING PLATE" },
];

const two = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sum = (rows: GiSummaryRow[], key: NumberKey) => rows.reduce((total, row) => total + row[key], 0);

const COLUMNS: EnterpriseColumn<GiSummaryRow>[] = [
  { key: "reportNo", label: "REPORT NO", width: 150, pin: true, getValue: (row) => row.reportNo },
  { key: "trNo", label: "TR. NO.", width: 120, getValue: (row) => row.trNo },
  { key: "name", label: "CUSTOMER NAME", width: 200, getValue: (row) => row.name },
  { key: "locality", label: "LOCALITY", width: 300, grow: true, getValue: (row) => row.locality },
  { key: "meterNo", label: "METER NO", width: 110, getValue: (row) => row.meterNo },
  { key: "installationDate", label: "INSTALLATION DATE", width: 185, getValue: (row) => longDate(row.installationDate) },
  ...QUANTITIES.map(({ key, label }) => ({
    key,
    label,
    // Wide enough for the client's header text.
    width: Math.max(120, label.length * 8 + 44),
    getValue: (row: GiSummaryRow) => row[key],
    render: (row: GiSummaryRow) => <span className="block w-full text-right tabular-nums">{two.format(row[key])}</span>,
  })),
];

/**
 * Client Billing → GI & Laying: the client's INDIVIDUAL SUMMARY SHEET for the project, one row per
 * customer whose GI is measured, from the customers' GI pipe, GI material and meter details, with the
 * totals kept at the bottom (of the rows the column filters leave). Downloadable as Excel.
 */
export function GiLayingPanel({ projectId }: { projectId: string }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { data: fetched, isLoading, isError, refetch } = useQuery({
    queryKey: ["client-billing", "gi-summary", projectId, from, to],
    queryFn: () => apiRequest<GiSummaryRow[]>(`/client-billing/projects/${projectId}/gi-summary?${new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString()}`),
    enabled: Boolean(projectId),
  });
  // Report no. order as in the sheet (PKG/HN/9 before PKG/HN/10).
  const rows = useMemo(() => [...(fetched ?? [])].sort((a, b) => a.reportNo.localeCompare(b.reportNo, undefined, { numeric: true }) || a.name.localeCompare(b.name)), [fetched]);
  const { data: projects = [] } = useProjectsQuery();
  const project = projects.find((item) => item.id === projectId);
  const [contract, setContract] = useState<ProjectContract>({});
  useEffect(() => {
    let live = true;
    void apiRequest<{ contract?: ProjectContract | null }>(`/projects/${projectId}`).then((raw) => live && setContract(raw.contract ?? {}));
    return () => {
      live = false;
    };
  }, [projectId]);
  const loa = [contract.loaNo, contract.loaDate ? `DATED.-${longDate(contract.loaDate)}` : ""].filter(Boolean).join("  ");
  const ro = [contract.roNo, contract.roDate ? `DATED: ${longDate(contract.roDate)}` : ""].filter(Boolean).join("  ");

  const footer = useMemo(
    () => (visible: GiSummaryRow[]) => ({
      locality: "TOTAL=",
      installationDate: `${visible.length} customers`,
      ...Object.fromEntries(QUANTITIES.map(({ key }) => [key, two.format(sum(visible, key))])),
    }),
    [],
  );

  const download = () =>
    exportRowsToExcel(
      `${(project?.name ?? "project").replace(/[^\w.-]+/g, "_")}-GI-laying-summary.xlsx`,
      [
        { label: "REPORT NO", getValue: (row: GiSummaryRow) => row.reportNo },
        { label: "TR. NO.", getValue: (row: GiSummaryRow) => row.trNo },
        { label: "CUSTOMER NAME", getValue: (row: GiSummaryRow) => row.name },
        { label: "LOCALITY", getValue: (row: GiSummaryRow) => row.locality },
        { label: "METER NO", getValue: (row: GiSummaryRow) => row.meterNo },
        { label: "INSTALLATION DATE", getValue: (row: GiSummaryRow) => longDate(row.installationDate) },
        ...QUANTITIES.map(({ key, label }) => ({ label, getValue: (row: GiSummaryRow) => row[key] })),
      ],
      rows,
      { serial: false },
    ).catch((error: Error) => toast.error(error.message || "Couldn't make the Excel file"));

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div className="rounded-card border border-border bg-card shadow-card">
        <div className="grid gap-x-6 gap-y-0.5 px-4 py-3 text-[13px] font-semibold sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="space-y-0.5">
            <p>CLIENT : {project?.client || "—"}</p>
            <p>CONSULTANT : {project?.consultant || "—"}</p>
            <p>CONTRACTOR : {project?.contractor || "—"}</p>
            <p>LOA NO &amp; DATE : {loa || <span className="font-normal text-muted-foreground">— (Contract tab)</span>}</p>
            <p>RO NO &amp; DATE : {ro || <span className="font-normal text-muted-foreground">— (Contract tab)</span>}</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <FormField label="Installation from" className="w-40">
              <DatePicker value={from} onChange={setFrom} />
            </FormField>
            <FormField label="to" className="w-40">
              <DatePicker value={to} onChange={setTo} />
            </FormField>
            <Button type="button" variant="outline" disabled={!rows.length} onClick={() => void download()}>
              <FileXlsIcon /> Excel
            </Button>
          </div>
        </div>
        <div className="border-t border-border py-1.5 text-center">
          <p className="text-sm font-bold">INDIVIDUAL SUMMARY SHEET</p>
          <p className="text-xs font-semibold text-muted-foreground">SUMMARY OF LAYING &amp; GI - 1/2&quot;/3/4&quot;/1&quot; GI PIPE LINE</p>
        </div>
      </div>
      <EnterpriseDataGrid
        columns={COLUMNS}
        data={rows}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        itemLabel="customer"
        emptyTitle="No customer with GI measured in this project"
        maxHeightClassName="h-[calc(100vh-480px)] min-h-[360px]"
        footer={footer}
      />
    </div>
  );
}

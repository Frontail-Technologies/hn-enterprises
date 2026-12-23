"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DownloadSimpleIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { ListTable, useClientRows, useListState, type ListColumn, type ListFilter } from "@/components/shared/list";
import { Button } from "@/components/ui/button";
import { useIsSuperAdmin } from "@/features/auth/hooks/useIsSuperAdmin";
import { GcImportDialog } from "@/features/customers/import/GcImportDialog";
import { useProjectQuery } from "@/features/projects/hooks/useProjects";
import { downloadGiSheetRows } from "@/features/report-templates/layout/gi-excel";
import { paperDate } from "@/features/report-templates/layout/resolve";
import { apiRequest } from "@/lib/api-client";
import { longDate } from "./ra-bill";

/** One customer's row of the client's INDIVIDUAL SUMMARY SHEET (summary of laying & GI). */
export type GiSummaryRow = {
  id: string;
  reportNo: string;
  trNo: string;
  name: string;
  locality: string;
  meterNo: string;
  installationDate: string;
  commissioningDate: string;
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

type NumberKey = Exclude<keyof GiSummaryRow, "id" | "reportNo" | "trNo" | "name" | "locality" | "meterNo" | "installationDate" | "commissioningDate">;

/** The sheet's quantity columns, in the client's order. */
const QUANTITIES: { key: NumberKey; label: string }[] = [
  { key: "giHalf", label: 'Total GI pipe 1/2"' },
  { key: "giThreeQuarter", label: 'GI pipe 3/4"' },
  { key: "giOne", label: 'GI pipe 1"' },
  { key: "isolationHalf", label: 'Isolation valve 1/2"' },
  { key: "isolationThreeQuarter", label: 'Isolation valve 3/4"' },
  { key: "isolationOne", label: 'Isolation valve 1"' },
  { key: "applianceHalf", label: "Appliance valve 1/2" },
  { key: "reg6to100", label: "Regulator 6bar-100mbar" },
  { key: "reg6to21", label: "Regulator 6bar-21mbar" },
  { key: "reg100to21", label: "Regulator 100mbar-21mbar" },
  { key: "warningPlate", label: "Warning plate" },
];

const two = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const COLUMNS: ListColumn<GiSummaryRow>[] = [
  { id: "reportNo", header: "Report no", isTitle: true, width: 160, value: (row) => row.reportNo || null, sortable: true },
  { id: "trNo", header: "TR. no.", width: 130, value: (row) => row.trNo, sortable: true },
  { id: "name", header: "Customer name", width: 200, value: (row) => row.name, sortable: true },
  { id: "locality", header: "Locality", width: 300, grow: true, value: (row) => row.locality },
  { id: "meterNo", header: "Meter no", width: 120, value: (row) => row.meterNo || null },
  { id: "installationDate", header: "Installation date", width: 140, value: (row) => row.installationDate || null, cell: (row) => longDate(row.installationDate) || "—", sortable: true },
  ...QUANTITIES.map(({ key, label }) => ({
    id: key,
    header: label,
    align: "center" as const,
    width: Math.max(130, label.length * 8 + 30),
    value: (row: GiSummaryRow) => row[key],
    cell: (row: GiSummaryRow) => two.format(row[key]),
    sortable: true,
  })),
];

const FILTERS: ListFilter[] = [{ type: "dateRange", id: "installationDate", toId: "installationTo", label: "Installation date" }];

/**
 * Client Billing → GI & Laying: the client's INDIVIDUAL SUMMARY SHEET for the project, one row per
 * customer whose GI is measured, in the standard list (search, date filter, columns, export) with the
 * totals kept at the bottom. Export gives their sheet (logos, project header, TOTAL row).
 */
export function GiLayingPanel({ projectId }: { projectId: string }) {
  const { data: fetched, isLoading, isError, refetch } = useQuery({
    queryKey: ["client-billing", "gi-summary", projectId],
    queryFn: () => apiRequest<GiSummaryRow[]>(`/client-billing/projects/${projectId}/gi-summary`),
    enabled: Boolean(projectId),
  });
  // Report no. order as in the sheet (PKG/HN/9 before PKG/HN/10); customers without one after.
  const all = useMemo(() => [...(fetched ?? [])].sort((a, b) => Number(!a.reportNo) - Number(!b.reportNo) || a.reportNo.localeCompare(b.reportNo, undefined, { numeric: true }) || a.name.localeCompare(b.name)), [fetched]);
  const state = useListState({ pageSize: 100, storageKey: "client-billing-gi" });
  const { rows, pageRows, total } = useClientRows(all, state, { columns: COLUMNS, filters: FILTERS });
  const { data: project } = useProjectQuery(projectId);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const isSuperAdmin = useIsSuperAdmin();

  const footer = useMemo(
    () => ({ __serial__: "TOTAL=", ...Object.fromEntries(QUANTITIES.map(({ key }) => [key, two.format(rows.reduce((sum, row) => sum + row[key], 0))])) }),
    [rows],
  );

  /** The client's INDIVIDUAL SUMMARY SHEET of the rows the search / filters leave. */
  const download = async () => {
    setExporting(true);
    try {
      await downloadGiSheetRows({
        sheetNo: "01",
        project,
        fileName: `${(project?.name ?? "project").replace(/[^\w.-]+/g, "_")}-INDIVIDUAL-SUMMARY.xlsx`,
        rows: rows.map((row) => ({
          reportNo: row.reportNo,
          bpNo: row.trNo,
          name: row.name,
          locality: row.locality,
          meterNo: row.meterNo,
          installationDate: paperDate(row.installationDate),
          commissioningDate: paperDate(row.commissioningDate),
          gi12: row.giHalf,
          gi34: row.giThreeQuarter,
          gi1: row.giOne,
          iv12: row.isolationHalf,
          iv34: row.isolationThreeQuarter,
          iv1: row.isolationOne,
          av12: row.applianceHalf,
          reg6to100: row.reg6to100,
          reg6to21: row.reg6to21,
          reg100to21: row.reg100to21,
          warningPlate: row.warningPlate,
        })),
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make the Excel file");
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
    <ListTable
      wrapHeaders
      itemLabel="customer"
      rows={pageRows}
      total={total}
      columns={COLUMNS}
      state={state}
      filters={FILTERS}
      searchPlaceholder="Search report no, TR no, customer, locality..."
      isLoading={isLoading}
      isError={isError}
      onRetry={() => void refetch()}
      empty={{ title: "No customer with GI measured in this project", illustration: "records" }}
      maxHeightClassName="max-h-[calc(100vh-380px)]"
      footer={footer}
      actions={
        <div className="flex gap-2">
          {isSuperAdmin ? (
            <Button variant="outline" size="compact" onClick={() => setImporting(true)}>
              <UploadSimpleIcon size={14} /> Import
            </Button>
          ) : null}
          <Button variant="outline" size="compact" disabled={!rows.length || exporting} onClick={() => void download()}>
            <DownloadSimpleIcon size={14} /> {exporting ? "Exporting..." : "Export"}
          </Button>
        </div>
      }
    />
    {importing ? <GcImportDialog kind="gi" projectId={projectId} projectName={project?.name ?? "project"} open onOpenChange={setImporting} /> : null}
    </>
  );
}

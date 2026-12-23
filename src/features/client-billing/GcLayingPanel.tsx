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
  { key: "underGc", label: "4 mtr under GC" },
  { key: "aboveGc", label: "4 mtr above GC" },
  { key: "total20", label: "Total 20 mm laying" },
  { key: "pipe32", label: "32 mm" },
  { key: "tf", label: 'TF (1/2" 1")' },
  { key: "pcc", label: "PCC" },
  { key: "rcc", label: "RCC / nala crossing" },
  { key: "paver", label: "Paver blocks" },
  { key: "hardRock", label: "Hard rock" },
];

const two = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const COLUMNS: ListColumn<GcSummaryRow>[] = [
  { id: "reportNo", header: "Report no", isTitle: true, width: 160, value: (row) => row.reportNo || null, sortable: true },
  { id: "trNo", header: "TR. no.", width: 130, value: (row) => row.trNo, sortable: true },
  { id: "name", header: "Customer name", width: 200, value: (row) => row.name, sortable: true },
  { id: "locality", header: "Locality", width: 300, grow: true, value: (row) => row.locality },
  { id: "installationDate", header: "Installation date", width: 140, value: (row) => row.installationDate || null, cell: (row) => longDate(row.installationDate) || "—", sortable: true },
  { id: "testingDate", header: "Testing / purging / commissioning date", width: 260, value: (row) => row.testingDate || null, cell: (row) => longDate(row.testingDate) || "—", sortable: true },
  ...QUANTITIES.map(({ key, label }) => ({
    id: key,
    header: label,
    align: "center" as const,
    width: Math.max(120, label.length * 8 + 30),
    value: (row: GcSummaryRow) => gcFigures(row)[key],
    cell: (row: GcSummaryRow) => two.format(gcFigures(row)[key]),
    sortable: true,
  })),
];

const FILTERS: ListFilter[] = [{ type: "dateRange", id: "installationDate", toId: "installationTo", label: "Installation date" }];

/**
 * Client Billing → GC: the client's "GC & Laying details" sheet for the project, one row per customer
 * whose 20 mm service is laid (GC Work), in the standard list with the totals kept at the bottom;
 * Export gives their sheet with their formulas.
 */
export function GcLayingPanel({ projectId }: { projectId: string }) {
  const { data: fetched, isLoading, isError, refetch } = useQuery({
    queryKey: ["client-billing", "gc-summary", projectId],
    queryFn: () => apiRequest<GcSummaryRow[]>(`/client-billing/projects/${projectId}/gc-summary`),
    enabled: Boolean(projectId),
  });
  // Report no. order as in the sheet (GC-PKG-HN-9 before GC-PKG-HN-10).
  const all = useMemo(() => [...(fetched ?? [])].sort((a, b) => Number(!a.reportNo) - Number(!b.reportNo) || a.reportNo.localeCompare(b.reportNo, undefined, { numeric: true }) || a.name.localeCompare(b.name)), [fetched]);
  const state = useListState({ pageSize: 100, storageKey: "client-billing-gc" });
  const { rows, pageRows, total } = useClientRows(all, state, { columns: COLUMNS, filters: FILTERS });
  const { data: project } = useProjectQuery(projectId);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const isSuperAdmin = useIsSuperAdmin();

  const footer = useMemo(
    () => ({ __serial__: "TOTAL=", ...Object.fromEntries(QUANTITIES.map(({ key }) => [key, two.format(rows.reduce((sum, row) => sum + gcFigures(row)[key], 0))])) }),
    [rows],
  );

  const download = async () => {
    setExporting(true);
    try {
      await downloadGcSummarySheet(rows, `${(project?.name ?? "project").replace(/[^\w.-]+/g, "_")}-GC-LAYING-DETAILS.xlsx`);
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
      empty={{ title: "No customer with GC laid in this project", illustration: "records" }}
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
    {importing ? <GcImportDialog kind="gc" projectId={projectId} projectName={project?.name ?? "project"} open onOpenChange={setImporting} /> : null}
    </>
  );
}

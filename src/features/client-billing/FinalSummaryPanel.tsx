"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { ListTable, useClientRows, useListState, type ListColumn } from "@/components/shared/list";
import { DatePicker } from "@/components/shared/DatePicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProjectQuery } from "@/features/projects/hooks/useProjects";
import { apiRequest } from "@/lib/api-client";
import { buildFinalSummary, type FinalRow } from "./final-summary";
import { downloadFinalSummary } from "./final-summary-excel";
import type { ApiShot } from "./MdpeLayingPanel";
import { longDate } from "./ra-bill";
import { useMarkers, useRaBills, useSor } from "./useClientBilling";

const two = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ALL = "all";
const CUSTOM = "custom";

/**
 * Client Billing → Final Summary: the client's FINAL MEASUREMENT SUMMARY for an RA bill's measurement
 * period, worked out from the MDPE Laying and Markers tabs (the HDD shots), each column headed by the
 * SOR stage it is paid under. Pick the RA bill (period) at the top; Export gives their sheet.
 */
export function FinalSummaryPanel({ projectId }: { projectId: string }) {
  const { data: shots, isLoading, isError, refetch } = useQuery({
    queryKey: ["client-billing", "mdpe-laying", projectId],
    queryFn: () => apiRequest<ApiShot[]>(`/client-billing/projects/${projectId}/mdpe-laying`),
    enabled: Boolean(projectId),
  });
  const { data: sor = [] } = useSor(projectId);
  const { data: bills = [] } = useRaBills(projectId);
  const { data: project } = useProjectQuery(projectId);
  const [billId, setBillId] = useState<string | null>(null);
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [raNoTyped, setRaNoTyped] = useState("");
  const custom = billId === CUSTOM || (billId === null && !bills.length);
  const bill = billId === ALL || custom ? null : (bills.find((item) => item.id === billId) ?? (billId === null ? bills.find((item) => !item.snapshot?.imported) ?? bills[0] : null));
  const from = custom ? customFrom : (bill?.periodFrom.slice(0, 10) ?? "");
  const to = custom ? customTo : (bill?.periodTo.slice(0, 10) ?? "");
  const { data: marks = [] } = useMarkers(projectId);
  const summary = useMemo(() => buildFinalSummary(shots ?? [], sor, from, to, marks), [shots, sor, from, to, marks]);

  const columns = useMemo<ListColumn<FinalRow>[]>(
    () => [
      { id: "location", header: "Location", width: 240, isTitle: true, value: (row) => row.location, sortable: true },
      { id: "reportNo", header: "Report no", width: 240, value: (row) => row.reportNo || null },
      ...summary.columns.map((column) => ({
        id: column.key,
        header: `${column.group === column.label ? column.label : `${column.group} ${column.label}`.replace("TESTING,COMMISNING", "testing")}${column.sor ? ` · ${column.sor.replace("SOR ", "")}` : ""}`,
        align: "center" as const,
        width: 170,
        value: (row: FinalRow) => row.values[column.key] ?? 0,
        cell: (row: FinalRow) => ((row.values[column.key] ?? 0) ? two.format(row.values[column.key]) : "-"),
      })),
    ],
    [summary.columns],
  );
  const state = useListState({ pageSize: 100, storageKey: "client-billing-final-summary" });
  const { rows, pageRows, total } = useClientRows(summary.rows, state, { columns });
  const footer = useMemo(() => ({ __serial__: "TOTAL", ...Object.fromEntries(summary.columns.map((column) => [column.key, two.format(rows.reduce((sum, row) => sum + (row.values[column.key] ?? 0), 0))])) }), [rows, summary.columns]);
  const [exporting, setExporting] = useState(false);
  const period = from || to ? `${longDate(from)} TO ${longDate(to)}` : "ALL DATES";

  const download = async () => {
    setExporting(true);
    try {
      await downloadFinalSummary({ columns: summary.columns, rows, project, raNo: bill?.raNo ?? raNoTyped.trim(), period, fileName: `${(project?.name ?? "project").replace(/[^\w.-]+/g, "_")}-FINAL-SUMMARY${bill ? `-${bill.raNo.replace(/[^\w.-]+/g, "_")}` : ""}.xlsx` });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make the Excel file");
    } finally {
      setExporting(false);
    }
  };

  return (
    <ListTable
      wrapHeaders
      itemLabel="row"
      rows={pageRows}
      total={total}
      columns={columns}
      state={state}
      searchPlaceholder="Search location, report no..."
      isLoading={isLoading}
      isError={isError}
      onRetry={() => void refetch()}
      empty={{ title: from || to ? `No laying, testing or markers between ${longDate(from) || "the start"} and ${longDate(to) || "today"}` : "No HDD shots in this project yet", illustration: "records" }}
      maxHeightClassName="max-h-[calc(100vh-380px)]"
      footer={footer}
      actions={
        <>
          {custom ? (
            <>
              <div className="w-36">
                <DatePicker value={customFrom} onChange={setCustomFrom} placeholder="From" />
              </div>
              <div className="w-36">
                <DatePicker value={customTo} onChange={setCustomTo} placeholder="To" />
              </div>
              <Input className="h-8 w-40 text-[13px]" value={raNoTyped} placeholder="RA bill no. (export)" onChange={(event) => setRaNoTyped(event.target.value)} />
            </>
          ) : null}
          <Select value={custom ? CUSTOM : (bill?.id ?? ALL)} onValueChange={(value) => setBillId(String(value))}>
            <SelectTrigger className="h-8 w-56 text-[13px]">
              <SelectValue placeholder="Measurement period" />
            </SelectTrigger>
            <SelectContent>
              {bills.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.raNo} · {longDate(item.periodFrom)}–{longDate(item.periodTo)}
                </SelectItem>
              ))}
              <SelectItem value={CUSTOM}>Choose dates</SelectItem>
              <SelectItem value={ALL}>All dates</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="compact" disabled={!rows.length || exporting} onClick={() => void download()}>
            <DownloadSimpleIcon size={14} /> {exporting ? "Exporting..." : "Export"}
          </Button>
        </>
      }
    />
  );
}

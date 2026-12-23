"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CoinsIcon, DownloadSimpleIcon, HourglassIcon, ReceiptIcon, UploadSimpleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { CompactStatGrid } from "@/components/shared/CompactStatGrid";
import { DashboardStatCard } from "@/components/shared/DashboardStatCard";
import { ListTable, useListState, type ListColumn, type ListFilter } from "@/components/shared/list";
import { LockedMark } from "@/components/shared/RecordLock";
import { PageShell } from "@/components/shared/PageShell";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { UnderlineTabs } from "@/components/shared/UnderlineTabs";
import { Button, buttonVariants } from "@/components/ui/button";
import { exportRowsToExcel, type ExportColumn } from "@/lib/export-excel";
import { useProjectsQuery } from "@/features/projects/hooks/useProjects";
import { billingTabs } from "../data/bills.data";
import { ClientBillingView } from "@/features/client-billing/ClientBillingView";
import type { BillingView } from "../types/commercial.types";
import type { Bill, BillStatus, BillType } from "../types/bill.types";
import { useBillsPageQuery, useBillsSummaryQuery } from "../hooks/useBills";
import { billsApi } from "../services/bills.service";
import { formatDate } from "../utils/format";
import { getBillHref, pendingClass, receivedClass } from "../utils/billing.utils";
import { BillDialog } from "./billing/BillDialog";
import { BillingActions } from "./billing/BillingActions";
import { projectOption } from "@/features/projects/utils/project-option";
import { useUrlTab } from "@/hooks/useUrlTab";

const BILL_STATUSES: BillStatus[] = ["Draft", "Submitted", "Completed", "Overdue"];

/** Rupees with paise always shown (12,37,276.79 / 14,10,861.60), so the columns line up. */
const rupee2 = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);

function getBillColumns(basePath: string, royaltyMode: boolean): ListColumn<Bill>[] {
  return [
  {
    id: "billNumber",
    header: "Bill number",
    value: (row) => row.billNumber,
    isTitle: true,
    hideable: false,
    // Fits a full number such as "RA-07 OF RO-02 (PBGPL/PKG/10/26-27)" with the lock mark.
    width: 330,
    cell: (row) => (
      <span className="flex min-w-0 items-center gap-1.5">
        <LockedMark record={row} />
        <Link href={getBillHref(row, basePath)} className="truncate hover:text-primary hover:underline">
          {row.billNumber}
        </Link>
      </span>
    ),
  },
  { id: "project", header: "Project", value: (row) => row.projectName, width: 240, grow: true, cell: (row) => <span className="font-medium text-foreground">{row.projectName || "—"}</span> },
  { id: "billDate", header: "Bill date", value: (row) => row.billDate, width: 130, cell: (row) => formatDate(row.billDate) },
  { id: "totalAmount", header: "Bill amount", value: (row) => row.totalAmount, align: "center", width: 150, cell: (row) => rupee2(row.totalAmount) },
  { id: "tax", header: "Tax", value: (row) => row.tax, align: "center", width: 150, cell: (row) => rupee2(row.tax) },
  { id: "tds", header: royaltyMode ? "TDS / Royalty" : "TDS", value: (row) => row.tdsIncome + row.tdsGst, align: "center", width: 150, cell: (row) => rupee2(row.tdsIncome + row.tdsGst) },
  { id: "prs", header: "PRS", value: (row) => row.prs, align: "center", width: 150, cell: (row) => rupee2(row.prs) },
  { id: "bgHeld", header: "Bank guarantee", value: (row) => row.bgHeld, align: "center", width: 150, cell: (row) => rupee2(row.bgHeld) },
  { id: "holdHeld", header: "Hold", value: (row) => row.holdHeld, align: "center", width: 150, cell: (row) => rupee2(row.holdHeld) },
  { id: "netPayable", header: "Net", value: (row) => row.netPayable, align: "center", width: 150, cell: (row) => rupee2(row.netPayable) },
  { id: "paidAmount", header: "Received", value: (row) => row.paidAmount, align: "center", width: 150, cell: (row) => <span className={receivedClass(row)}>{rupee2(row.paidAmount)}</span> },
  {
    id: "pendingAmount",
    header: "Pending",
    value: (row) => row.pendingAmount,
    align: "center",
    width: 150,
    cell: (row) => <span className={pendingClass(row)}>{rupee2(row.pendingAmount)}</span>,
  },
  { id: "status", header: "Status", value: (row) => row.displayStatus, width: 120, cell: (row) => <StatusBadge status={row.displayStatus} /> },
  ];
}

function getExportColumns(royaltyMode: boolean): ExportColumn<Bill>[] {
  return [
  { label: "Bill Number", getValue: (row) => row.billNumber },
  { label: "Project", getValue: (row) => row.projectName || "-" },
  { label: "Bill Date", getValue: (row) => formatDate(row.billDate) },
  { label: "Bill Amount", getValue: (row) => row.totalAmount },
  { label: "Tax", getValue: (row) => row.tax },
  { label: "TDS (Income tax)", getValue: (row) => row.tdsIncome },
  { label: royaltyMode ? "Royalty" : "TDS (GST)", getValue: (row) => row.tdsGst },
  { label: "PRS", getValue: (row) => row.prs },
  { label: "Bank Guarantee", getValue: (row) => row.bankGuarantee },
  { label: "BG Released", getValue: (row) => row.bgReleased },
  { label: "Hold Amount", getValue: (row) => row.holdAmount },
  { label: "Hold Released", getValue: (row) => row.holdReleased },
  { label: "Net", getValue: (row) => row.netPayable },
  { label: "Received", getValue: (row) => row.paidAmount },
  { label: "Pending", getValue: (row) => row.pendingAmount },
  { label: "Status", getValue: (row) => row.displayStatus },
  ];
}

const BILLING_VIEWS: BillingView[] = billingTabs.map((tab) => tab.id);

/** Both kinds of bills, one tab each: the normal ones, and HN's own (with royalty instead of TDS on GST). */
export function BillingPage() {
  const [view, setView] = useUrlTab<BillingView>(BILLING_VIEWS, "bills");
  const topTabs = <UnderlineTabs items={billingTabs} active={view} onChange={(id) => setView(id as BillingView)} />;
  // Client Billing: RA bills in the client's format; its "Payments" tab is the ledger below.
  if (view === "client") return <ClientBillingView topTabs={topTabs} />;
  return (
    // Keyed: each tab has its own search, filters and page.
    <BillsView
      key={view}
      billType={view === "hn" ? "hn" : "standard"}
      tabs={topTabs}
    />
  );
}

/** The same bills screen for each kind: ours, HN's own (royalty instead of TDS on GST), the client's. */
function BillsView({ billType, tabs }: { billType: BillType; tabs: ReactNode }) {
  const royaltyMode = billType === "hn";
  const basePath = billType === "hn" ? "/billing/hn" : billType === "client" ? "/billing/client" : "/billing";
  const urlProjectId = useSearchParams().get("projectId");
  const list = useListState({ pageSize: 50, storageKey: billType === "hn" ? "hn-bills" : billType === "client" ? "client-bills" : "bills", initialFilters: urlProjectId ? { project: urlProjectId } : {} });
  const [isExporting, setIsExporting] = useState(false);

  const listParams = {
    search: list.debouncedSearch || undefined,
    status: (list.filters.status as BillStatus | undefined) || undefined,
    projectId: list.filters.project || undefined,
    billingType: billType,
  };

  const { data: pageResult, isLoading, isError, refetch } = useBillsPageQuery({ ...listParams, page: list.page, limit: list.pageSize });
  const bills = useMemo(() => pageResult?.data ?? [], [pageResult]);
  const total = pageResult?.pagination?.total ?? bills.length;

  const { data: totals } = useBillsSummaryQuery(listParams);
  const billColumns = useMemo(() => getBillColumns(basePath, royaltyMode), [basePath, royaltyMode]);
  const exportColumns = useMemo(() => getExportColumns(royaltyMode), [royaltyMode]);

  // Projects list is a bounded filter selector here (not a label map - the
  // bill row's project name is server-joined).
  const { data: projects = [] } = useProjectsQuery();
  const filters = useMemo<ListFilter[]>(
    () => [
      { id: "project", label: "Project", quick: true, options: projects.map(projectOption) },
      { id: "status", label: "Status", quick: true, options: BILL_STATUSES.map((s) => ({ value: s, label: s })) },
    ],
    [projects],
  );

  async function handleExportBills() {
    if (isExporting) return;
    setIsExporting(true);
    try {
      // Exports ALL bills matching the current filters, not just the loaded page.
      const { data: allRows } = await billsApi.listPage({ ...listParams, page: 1, limit: Math.max(total, 1) });
      await exportRowsToExcel(billType === "hn" ? "hn-bills.xlsx" : billType === "client" ? "client-bills.xlsx" : "bills.xlsx", exportColumns, allRows);
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <PageShell
      title="Billing"
      tabs={tabs}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link href={billType === "hn" ? "/billing/import?type=hn" : "/billing/import"} className={buttonVariants({ variant: "outline" })}>
            <UploadSimpleIcon size={15} /> Import
          </Link>
          <BillDialog
            triggerLabel="Create Bill"
            defaultProjectId={list.filters.project || undefined}
            tdsGstLabel={royaltyMode ? "Royalty" : "TDS (GST)"}
            billingType={billType}
          />
        </div>
      }
    >
      <CompactStatGrid columns={4}>
        <DashboardStatCard label="Total Billed (with tax)" value={rupee2(totals?.billed ?? 0)} icon={ReceiptIcon} tone="info" dense />
        <DashboardStatCard label="Received" value={rupee2(totals?.received ?? 0)} icon={CoinsIcon} tone="success" dense />
        <DashboardStatCard label="Pending" value={rupee2(totals?.pending ?? 0)} icon={HourglassIcon} tone="warning" dense />
        <DashboardStatCard label="Overdue" value={rupee2(totals?.overdue ?? 0)} icon={WarningCircleIcon} tone="danger" dense />
        <DashboardStatCard label={royaltyMode ? "TDS / Royalty deducted" : "TDS deducted"} value={rupee2(totals?.tds ?? 0)} icon={ReceiptIcon} tone="primary" dense />
        <DashboardStatCard label="PRS" value={rupee2(totals?.prs ?? 0)} icon={ReceiptIcon} tone="primary" dense />
        <DashboardStatCard label="Bank guarantee held" value={rupee2(totals?.bgHeld ?? 0)} icon={HourglassIcon} tone="warning" dense />
        <DashboardStatCard label="Hold amount held" value={rupee2(totals?.holdHeld ?? 0)} icon={HourglassIcon} tone="warning" dense />
      </CompactStatGrid>
      <ListTable
        wrapHeaders
        itemLabel="bill"
        rows={bills}
        total={total}
        columns={billColumns}
        state={list}
        filters={filters}
        searchPlaceholder="Search bill number..."
        isLoading={isLoading}
        isError={isError}
        onRetry={() => void refetch()}
        empty={{ illustration: "billing", title: "No bills yet", description: "Bills you create for projects will appear here." }}
        actions={
          <Button type="button" variant="outline" size="compact" disabled={isExporting || total === 0} onClick={handleExportBills}>
            <DownloadSimpleIcon size={14} />
            {isExporting ? "Exporting..." : "Export"}
          </Button>
        }
        rowActionsWidth={208}
        renderRowActions={(row) => (
          <BillingActions
            bill={row}
            basePath={basePath}
            tdsGstLabel={royaltyMode ? "Royalty" : "TDS (GST)"}
          />
        )}
      />
    </PageShell>
  );
}

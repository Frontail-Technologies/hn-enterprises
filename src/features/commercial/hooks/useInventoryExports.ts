import {
  useDownloadInventoryConsumptionLog,
  useDownloadInventoryPbgConsumption,
  useDownloadInventoryPbgIssue,
  useDownloadInventoryPlumberBalance,
  useDownloadInventoryPurchaseRegister,
  useDownloadInventoryStockSheet,
  useDownloadInventoryStoreIssueBook,
  useDownloadInventoryTotalIssue,
} from "@/features/exports/hooks/useExports";
import type { InventoryTab } from "../types/commercial.types";
import type { MaterialSource } from "../types/material.types";

export function useInventoryExports(params: {
  activeTab: InventoryTab;
  projectId?: string;
  source?: MaterialSource;
  plumberId?: string;
  from?: string;
  to?: string;
  /** The list's search box (Stock, Total Issue, Plumber Balance search on the page). */
  search?: string;
  /** Stock: archived materials too ("Show archived"). */
  includeArchived?: boolean;
}) {
  const { activeTab, projectId, source, plumberId, from, to, search, includeArchived } = params;

  const downloadStockSheet = useDownloadInventoryStockSheet();
  const downloadPurchaseRegister = useDownloadInventoryPurchaseRegister();
  const downloadPbgIssue = useDownloadInventoryPbgIssue();
  const downloadStoreIssueBook = useDownloadInventoryStoreIssueBook();
  const downloadConsumptionLog = useDownloadInventoryConsumptionLog();
  const downloadPbgConsumption = useDownloadInventoryPbgConsumption();
  const downloadTotalIssue = useDownloadInventoryTotalIssue();
  const downloadPlumberBalance = useDownloadInventoryPlumberBalance();

  const isExportPending =
    downloadStockSheet.isPending ||
    downloadPurchaseRegister.isPending ||
    downloadPbgIssue.isPending ||
    downloadStoreIssueBook.isPending ||
    downloadConsumptionLog.isPending ||
    downloadPbgConsumption.isPending ||
    downloadTotalIssue.isPending ||
    downloadPlumberBalance.isPending;

  function handleExport() {
    if (activeTab === "stock") {
      void downloadStockSheet.mutateAsync({ projectId, source, search, includeArchived });
    } else if (activeTab === "purchase") {
      void downloadPurchaseRegister.mutateAsync({ projectId, source, from, to });
    } else if (activeTab === "pbgIssue") {
      void downloadPbgIssue.mutateAsync({ projectId, source, from, to });
    } else if (activeTab === "pbgConsumption") {
      void downloadPbgConsumption.mutateAsync({ projectId, source, plumberId, from, to });
    } else if (activeTab === "storeIssue") {
      void downloadStoreIssueBook.mutateAsync({ projectId, source, plumberId, from, to });
    } else if (activeTab === "totalIssue") {
      void downloadTotalIssue.mutateAsync({ projectId, source, from, to, search });
    } else if (activeTab === "plumberBalance") {
      void downloadPlumberBalance.mutateAsync({ projectId, source, plumberId, search });
    } else if (activeTab === "plumberConsumption") {
      void downloadConsumptionLog.mutateAsync({ projectId, source, plumberId, from, to });
    }
  }

  return { isExportPending, handleExport };
}

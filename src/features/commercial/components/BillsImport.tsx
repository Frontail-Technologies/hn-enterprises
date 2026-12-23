"use client";

import { useSearchParams } from "next/navigation";
import { ImportWorkspace } from "@/components/shared/import-workspace";
import { useBillsImportConfig } from "../import/billsImportConfig";

/** Billing → Import (`?type=hn` for HN Billing). */
export function BillsImport() {
  const billType = useSearchParams().get("type") === "hn" ? "hn" : "standard";
  const config = useBillsImportConfig(billType);
  return <ImportWorkspace config={config} backHref={billType === "hn" ? "/billing?tab=hn" : "/billing"} backLabel="Back to Billing" />;
}

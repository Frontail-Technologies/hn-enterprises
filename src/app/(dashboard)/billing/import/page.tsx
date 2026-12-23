import { Suspense } from "react";
import type { Metadata } from "next";
import { PageLoading } from "@/components/shared/PageLoading";
import { BillsImport } from "@/features/commercial/components/BillsImport";

export const metadata: Metadata = { title: "Import Bills" };

export default function Page() {
  // BillsImport reads ?type=hn (import into HN Billing).
  return (
    <Suspense fallback={<PageLoading />}>
      <BillsImport />
    </Suspense>
  );
}

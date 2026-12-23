import { Suspense } from "react";
import type { Metadata } from "next";
import { PageLoading } from "@/components/shared/PageLoading";
import { ClientBillImport } from "@/features/client-billing/ClientBillImport";

export const metadata: Metadata = { title: "Import Client Bill" };

export default function Page() {
  // ClientBillImport reads ?projectId= (the project the bill belongs to).
  return (
    <Suspense fallback={<PageLoading />}>
      <ClientBillImport />
    </Suspense>
  );
}

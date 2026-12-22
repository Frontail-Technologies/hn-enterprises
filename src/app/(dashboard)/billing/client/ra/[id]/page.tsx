import type { Metadata } from "next";
import { Suspense } from "react";
import { RaBillPage } from "@/features/client-billing/RaBillPage";

export const metadata: Metadata = { title: "RA Bill" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <RaBillPage id={id} />
    </Suspense>
  );
}

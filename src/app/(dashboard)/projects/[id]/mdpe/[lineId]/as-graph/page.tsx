import type { Metadata } from "next";
import { AsGraphPage } from "@/features/mdpe/AsGraphPage";

export const metadata: Metadata = { title: "AS GRAPH" };

export default async function Page({ params }: { params: Promise<{ id: string; lineId: string }> }) {
  const { id, lineId } = await params;
  return <AsGraphPage projectId={id} lineId={lineId} />;
}

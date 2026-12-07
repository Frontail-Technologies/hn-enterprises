import type { Metadata } from "next";
import { MdpeLinePage } from "@/features/mdpe/MdpeLinePage";

export const metadata: Metadata = { title: "MDPE Line" };

export default async function Page({ params }: { params: Promise<{ id: string; lineId: string }> }) {
  const { id, lineId } = await params;
  return <MdpeLinePage projectId={id} lineId={lineId} />;
}

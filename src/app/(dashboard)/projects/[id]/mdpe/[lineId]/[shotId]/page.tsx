import type { Metadata } from "next";
import { HddShotEditor } from "@/features/mdpe/HddShotEditor";

export const metadata: Metadata = { title: "HDD Shot" };

export default async function Page({ params }: { params: Promise<{ id: string; shotId: string }> }) {
  const { id, shotId } = await params;
  return <HddShotEditor projectId={id} shotId={shotId} />;
}

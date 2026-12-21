import type { Metadata } from "next";
import { LaneSketchEditorPage } from "@/features/report-templates/lane-sketch/LaneSketchEditorPage";

export const metadata: Metadata = { title: "Lane sketch" };

export default async function Page({ params }: { params: Promise<{ id: string; batchId: string }> }) {
  const { id, batchId } = await params;
  return <LaneSketchEditorPage projectId={id} batchId={batchId} />;
}

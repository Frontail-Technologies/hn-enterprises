import type { Metadata } from "next";
import { GcDrawingEditorPage } from "@/features/report-templates/lane-sketch/LaneSketchEditorPage";

export const metadata: Metadata = { title: "GC Drawing" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GcDrawingEditorPage customerId={id} />;
}

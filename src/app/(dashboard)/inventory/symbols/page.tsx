import type { Metadata } from "next";
import { DrawingSymbolsPage } from "@/features/commercial/components/inventory/DrawingSymbolsPage";

export const metadata: Metadata = { title: "Drawing symbols" };

export default function Page() {
  return <DrawingSymbolsPage />;
}

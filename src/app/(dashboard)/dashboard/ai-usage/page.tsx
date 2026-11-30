import type { Metadata } from "next";
import { AiUsagePage } from "@/features/ai-usage/components/AiUsagePage";

export const metadata: Metadata = { title: "AI meter scans" };

export default function Page() {
  return <AiUsagePage />;
}

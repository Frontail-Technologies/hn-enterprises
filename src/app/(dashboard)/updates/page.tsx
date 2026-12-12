import type { Metadata } from "next";
import { WhatsNewPage } from "@/features/updates/WhatsNewPage";

export const metadata: Metadata = { title: "Updates" };

export default function Page() {
  return <WhatsNewPage />;
}

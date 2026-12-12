import type { Metadata } from "next";
import { Suspense } from "react";
import { MdpePage } from "@/features/mdpe/MdpePage";

export const metadata: Metadata = { title: "MDPE / HDD" };

export default function Page() {
  return (
    <Suspense>
      <MdpePage />
    </Suspense>
  );
}

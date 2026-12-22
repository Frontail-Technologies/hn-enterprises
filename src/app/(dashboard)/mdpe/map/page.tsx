import type { Metadata } from "next";
import { Suspense } from "react";
import { NetworkMapPage } from "@/features/mdpe/map/NetworkMapPage";

export const metadata: Metadata = { title: "Network Map" };

export default function Page() {
  return (
    <Suspense>
      <NetworkMapPage />
    </Suspense>
  );
}

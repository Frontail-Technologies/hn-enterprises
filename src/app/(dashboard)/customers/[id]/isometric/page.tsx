import type { Metadata } from "next";
import { IsometricPage } from "@/features/customers/isometric/IsometricPage";

export const metadata: Metadata = { title: "Isometric Drawing" };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <IsometricPage customerId={id} />;
}

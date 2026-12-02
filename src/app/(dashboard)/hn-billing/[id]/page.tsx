import { BillingDetailPage } from "@/features/commercial/components/BillingDetailPage";

export default async function HnBillingDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BillingDetailPage id={id} basePath="/hn-billing" royaltyMode />;
}

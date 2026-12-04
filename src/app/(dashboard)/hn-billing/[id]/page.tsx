import { redirect } from "next/navigation";

/** Moved into the Billing page. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/billing/hn/${id}`);
}

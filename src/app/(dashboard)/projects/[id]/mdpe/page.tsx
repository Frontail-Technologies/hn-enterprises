import { redirect } from "next/navigation";

/** The lines are listed on the project's "MDPE Lines" tab. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/projects/${id}?tab=mdpe`);
}

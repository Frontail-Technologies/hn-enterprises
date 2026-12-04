import { redirect } from "next/navigation";

/** Moved into the Billing page. */
export default function Page() {
  redirect("/billing?tab=hn");
}

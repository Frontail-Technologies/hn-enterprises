import { redirect } from "next/navigation";

/** The HN bills are a tab of the Billing page (this is the breadcrumb parent of an HN bill). */
export default function Page() {
  redirect("/billing?tab=hn");
}

import type { ReactNode } from "react";
import { SectionCard } from "@/components/shared/SectionCard";
import { SectionReviewBar } from "./SectionReviewBar";
import type { ReviewSectionKey, SectionReview } from "./section-review";

/**
 * A section of the customer page with its approval in the card's own heading: who submitted it,
 * Approve / Send back. Without a submission it is a plain card.
 */
export function ReviewCard({
  title,
  customerId,
  sectionKey,
  review,
  action,
  children,
}: {
  title: string;
  customerId: string;
  sectionKey: ReviewSectionKey;
  review?: SectionReview;
  action?: ReactNode;
  children: ReactNode;
}) {
  if (!review || review.state === "draft") {
    return (
      <SectionCard title={title} action={action}>
        {children}
      </SectionCard>
    );
  }
  return (
    <section className="min-w-0 space-y-4 rounded-card border border-border bg-card p-5 shadow-card">
      <SectionReviewBar customerId={customerId} sectionKey={sectionKey} review={review} plain title={title} showState action={action} />
      {children}
    </section>
  );
}

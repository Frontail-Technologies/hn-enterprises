"use client";

import { SectionReviewBar } from "./SectionReviewBar";
import { SectionCompletionActions } from "../components/detail/SectionCompletionActions";
import type { Customer, CustomerFormValues, CustomerSectionCompletion } from "../types/customer.types";
import { REVIEW_SECTIONS, type ReviewSectionKey, type SectionReview } from "./section-review";

export type SectionReviews = Partial<Record<ReviewSectionKey, SectionReview>>;

/** The sections each tab of the edit page holds. */
export const REVIEW_KEYS_BY_TAB: Record<string, ReviewSectionKey[]> = {
  customer: ["billingCompletion"],
  survey: ["survey"],
  gi: ["giMeasurements", "valvesRegulators", "fittingsAccessories", "commissioningConversion"],
  gc: ["lmcPipelineWork", "mdpeFittings"],
};

export const waitingInTab = (tab: string, reviews?: SectionReviews) => (REVIEW_KEYS_BY_TAB[tab] ?? []).filter((key) => reviews?.[key]?.state === "submitted").length;

/**
 * The form was filled before a section was approved or sent back here: save what was typed with
 * the approval and completion as they are now, so an older "submitted" is not sent again.
 */
export function withLatestApproval(values: CustomerFormValues, latest?: Customer): CustomerFormValues {
  if (!latest) return values;
  const next: Record<string, unknown> = { ...values };
  for (const key of Object.keys(REVIEW_SECTIONS) as ReviewSectionKey[]) {
    const now = latest[key] as Record<string, unknown> | null | undefined;
    if (!next[key] || !now) continue;
    const section = { ...(next[key] as Record<string, unknown>) };
    for (const field of ["approvalStatus", "approvalComments", "completion"]) {
      if (field in now) section[field] = now[field];
      else delete section[field];
    }
    next[key] = section;
  }
  return next as unknown as CustomerFormValues;
}

/** The sections that are marked complete by hand (the others count as done from their data). */
const COMPLETED_BY_HAND = ["giMeasurements", "valvesRegulators", "fittingsAccessories", "mdpeFittings"] as const;
type CompletedByHand = (typeof COMPLETED_BY_HAND)[number];
const byHand = (key: ReviewSectionKey): key is CompletedByHand => (COMPLETED_BY_HAND as readonly string[]).includes(key);

/**
 * On top of a tab of the edit page, a line for each of its sections: Approve / Send back while it
 * waits for approval (or was sent back, with the reason), else Mark Complete / Reopen. Unsaved
 * changes are saved before approving or marking complete.
 */
export function FormReviewCard({
  customerId,
  tab,
  reviews,
  completion,
  unsaved,
  save,
}: {
  customerId?: string;
  tab: string;
  reviews?: SectionReviews;
  completion?: CustomerSectionCompletion;
  unsaved: boolean;
  save: () => Promise<boolean>;
}) {
  const stateOf = (key: ReviewSectionKey) => reviews?.[key]?.state ?? "draft";
  const keys = (REVIEW_KEYS_BY_TAB[tab] ?? []).filter((key) => byHand(key) || ["submitted", "sent_back"].includes(stateOf(key)));
  if (!customerId || !keys.length) return null;
  return (
    <section aria-label="Approval and completion" className="mb-5 divide-y divide-border rounded-card border border-border bg-card px-5 py-1 shadow-card">
      {keys.map((key) => {
        const complete = byHand(key) ? (
          <SectionCompletionActions
            customerId={customerId}
            sectionKey={key}
            sectionLabel={REVIEW_SECTIONS[key]}
            result={completion?.[key]}
            waiting={stateOf(key) === "submitted"}
            beforeComplete={unsaved ? save : undefined}
            completeLabel={unsaved ? "Save and mark complete" : "Mark Complete"}
          />
        ) : null;
        return (
          <div key={key} className="py-2.5">
            {stateOf(key) === "draft" ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-card-title">{REVIEW_SECTIONS[key]}</h3>
                {complete}
              </div>
            ) : (
              <SectionReviewBar
                customerId={customerId}
                sectionKey={key}
                review={reviews?.[key]}
                plain
                showState
                action={complete}
                beforeApprove={unsaved ? save : undefined}
                approveLabel={unsaved ? "Save and approve" : "Approve"}
              />
            )}
          </div>
        );
      })}
    </section>
  );
}

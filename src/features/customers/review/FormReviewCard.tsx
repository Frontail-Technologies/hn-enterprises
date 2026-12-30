"use client";

import { SectionReviewBar } from "./SectionReviewBar";
import type { Customer, CustomerFormValues } from "../types/customer.types";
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

/**
 * On top of a tab of the edit page: its sections that wait for approval (or were sent back, with
 * the reason), with Approve / Send back. Unsaved changes are saved before approving.
 */
export function FormReviewCard({ customerId, tab, reviews, unsaved, save }: { customerId?: string; tab: string; reviews?: SectionReviews; unsaved: boolean; save: () => Promise<boolean> }) {
  const keys = (REVIEW_KEYS_BY_TAB[tab] ?? []).filter((key) => ["submitted", "sent_back"].includes(reviews?.[key]?.state ?? ""));
  if (!customerId || !keys.length) return null;
  return (
    <section aria-label="Approval" className="mb-5 divide-y divide-border rounded-card border border-border bg-card px-5 py-1 shadow-card">
      {keys.map((key) => (
        <div key={key} className="py-3">
          <SectionReviewBar customerId={customerId} sectionKey={key} review={reviews?.[key]} plain showState beforeApprove={unsaved ? save : undefined} approveLabel={unsaved ? "Save and approve" : "Approve"} />
        </div>
      ))}
    </section>
  );
}

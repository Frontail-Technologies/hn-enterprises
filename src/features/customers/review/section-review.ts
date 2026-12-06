/**
 * Approval of the sections a supervisor submits from the mobile app
 * (server: modules/customers/section-review.ts).
 */
export type ReviewState = "draft" | "submitted" | "approved" | "sent_back";

export const REVIEW_SECTIONS = {
  survey: "Survey",
  giMeasurements: "GI Measurements",
  valvesRegulators: "Isolation & Regulators",
  fittingsAccessories: "Fittings & Accessories",
  lmcPipelineWork: "LMC Civil Work",
  mdpeFittings: "MDPE Fittings",
  commissioningConversion: "Meter & Commissioning",
  billingCompletion: "Billing & Remarks",
} as const;

export type ReviewSectionKey = keyof typeof REVIEW_SECTIONS;

export type SectionReview = {
  state: ReviewState;
  comment: string;
  submittedAt: string | null;
  submittedByName: string | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
};

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);

export function sectionReviewOf(section: unknown): SectionReview {
  const raw = (section ?? {}) as Record<string, unknown>;
  const status = String(raw.approvalStatus ?? "").trim().toLowerCase().replace(/\s+/g, "_");
  const state: ReviewState =
    status === "submitted" || status === "in_review"
      ? "submitted"
      : status === "approved"
        ? "approved"
        : status === "sent_back" || status === "rejected"
          ? "sent_back"
          : "draft";
  return {
    state,
    comment: text(raw.approvalComments) ?? "",
    submittedAt: text(raw.submittedAt),
    submittedByName: text(raw.submittedByName),
    reviewedAt: text(raw.reviewedAt),
    reviewedByName: text(raw.reviewedByName),
  };
}

export function sectionReviewsOf(raw: Record<string, unknown>) {
  return Object.fromEntries(
    (Object.keys(REVIEW_SECTIONS) as ReviewSectionKey[]).map((key) => [key, sectionReviewOf(raw[key])]),
  ) as Record<ReviewSectionKey, SectionReview>;
}

"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatDate, formatDateTime } from "../../utils/format";
import { FilledValues } from "./FilledValues";
import { ReviewCard } from "../../review/ReviewCard";
import { SectionStatusBadge } from "./SectionCompletionActions";
import type { SectionReview } from "../../review/section-review";
import type { CustomerSurvey, CustomerSurveyRevision, SectionCompletionResult } from "../../types/customer.types";

/** The survey in one card: what was filled in, then the earlier revisions if there are any. */
export function CustomerSurveyDetail({
  customerId,
  survey,
  completion,
  review,
}: {
  customerId: string;
  survey?: CustomerSurvey;
  completion?: SectionCompletionResult;
  /** Approval record: who submitted it and when (older surveys: the typed values). */
  review?: SectionReview;
}) {
  const hasLocation = Boolean(survey && (survey.latitude || survey.longitude));

  const submitted = Boolean(review && review.state !== "draft");
  const revisions = survey?.revisions ?? [];

  return (
    <ReviewCard
      title="Survey"
      customerId={customerId}
      sectionKey="survey"
      review={review}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <SectionStatusBadge result={completion} />
          <Button type="button" variant="outline" size="sm" render={<Link href={`/customers/${customerId}/edit?tab=survey`} />} nativeButton={false}>
            {survey ? "Edit" : "Add Survey"}
          </Button>
        </div>
      }
    >
      <FilledValues
        empty="No survey yet."
        items={[
          { label: "Survey ID", value: survey?.surveyId },
          { label: "Survey Date", value: formatDate(survey?.surveyDate ?? "") },
          { label: "Assigned Surveyor", value: survey?.assignedSurveyor },
          { label: "Workable Status", value: survey?.workableStatus ? <StatusBadge status={survey.workableStatus} /> : "" },
          { label: "GPS / Location", value: hasLocation ? `${survey?.latitude}, ${survey?.longitude}` : "" },
          { label: "Capture Accuracy", value: survey?.captureAccuracy },
          // With an approval record the heading says all this.
          ...(submitted
            ? []
            : [
                { label: "Approval Status", value: survey?.approvalStatus ? <StatusBadge status={survey.approvalStatus} /> : "" },
                { label: "Submitted By", value: survey?.submittedBy },
                { label: "Submitted On", value: formatDateTime(survey?.submissionDate || "") },
              ]),
          { label: "Initial Measurements", value: survey?.initialMeasurements },
          { label: "Site Accessibility", value: survey?.siteAccessibility },
          { label: "Meter Placement", value: survey?.meterPlacement },
          { label: "Pipeline Route", value: survey?.pipelineRoute },
          { label: "Civil Work Required", value: survey?.civilWorkRequired },
          { label: "Obstacles", value: survey?.obstaclesRemarks },
          { label: "Reason", value: survey?.reason },
          { label: "Recommended Action", value: survey?.recommendedAction },
          { label: "Expected Resolution", value: formatDate(survey?.expectedResolutionDate ?? "") },
          { label: "Survey Notes", value: survey?.notes },
          { label: "Approval Comments", value: survey?.approvalComments },
        ]}
      />
      {revisions.length ? (
        <div className="mt-4 border-t border-border pt-4">
          <h3 className="mb-2 text-card-title">Revision history</h3>
          <SurveyRevisionHistory revisions={revisions} />
        </div>
      ) : null}
    </ReviewCard>
  );
}

function SurveyRevisionHistory({ revisions }: { revisions: CustomerSurveyRevision[] }) {
  return (
    <div className="space-y-2">
      {revisions.map((revision) => (
        <div key={revision.id} className="rounded-lg border border-border/70 bg-background px-3 py-2">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold text-foreground">{revision.revisionNumber}</p>
            <StatusBadge status={revision.status} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {revision.submittedBy} - {formatDate(revision.date)}
          </p>
          <p className="mt-1 text-xs font-medium text-foreground">{revision.notes}</p>
        </div>
      ))}
    </div>
  );
}

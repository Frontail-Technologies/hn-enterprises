"use client";

import { Controller, useFormContext, useWatch } from "react-hook-form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker } from "@/components/shared/DatePicker";
import { FormField } from "@/components/shared/FormField";
import { ImageUploadPreview } from "@/components/shared/ImageUploadPreview";
import { SectionCard } from "@/components/shared/SectionCard";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { TextField } from "../shared-fields/SectionFields";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { useMasterValuesQuery } from "@/features/management/hooks/useMasters";
import { useProjectMembersQuery } from "@/features/projects/hooks/useProjectMembers";
import { useCustomerQuery } from "../../queries/useCustomersQuery";
import {
  siteAccessibilityOptions,
  surveyWorkableStatusOptions,
  yesNoOptions,
} from "../../config/customer-options";
import { emptyCustomerSurvey } from "../../model/customer.defaults";
import { imagesToSurveyPhotos, surveyPhotosToImages } from "../../mappers/evidence.mapper";
import type { CustomerFormValues, CustomerSurvey } from "../../types/customer.types";

const REVIEW_STATUS_LABEL = { draft: "Draft", submitted: "Submitted", approved: "Approved", sent_back: "Sent Back" } as const;

/**
 * Survey tab (§5 of the Checkpoint B brief), extracted out of
 * `CustomerForm`. Reads/writes `survey` through RHF context via a single
 * `Controller`, same as every other section. Photo mapping helpers moved to
 * `mappers/evidence.mapper.ts` since they're pure and shared with the LMC
 * evidence conversions.
 */
export function CustomerSurveySection({
  customerId,
  requiredFields,
}: {
  customerId?: string;
  requiredFields?: string[];
}) {
  const { control } = useFormContext<CustomerFormValues>();

  return (
    <Controller
      control={control}
      name="survey"
      render={({ field }) => (
        <CustomerSurveyEditor
          survey={field.value ?? emptyCustomerSurvey}
          onChange={field.onChange}
          customerId={customerId}
          requiredFields={requiredFields}
        />
      )}
    />
  );
}

function CustomerSurveyEditor({
  survey,
  onChange,
  customerId,
  requiredFields,
}: {
  survey: CustomerSurvey;
  onChange: (survey: CustomerSurvey) => void;
  customerId?: string;
  requiredFields?: string[];
}) {
  const update = <K extends keyof CustomerSurvey>(key: K, value: CustomerSurvey[K]) => {
    onChange({ ...survey, [key]: value });
  };
  const activeValues = (rows: { value: string; status: string }[] = []) =>
    rows.filter((row) => row.status === "Active").map((row) => row.value);
  const { data: placementRows } = useMasterValuesQuery("Meter Placements");
  const { data: routeRows } = useMasterValuesQuery("Pipeline Routes");
  const { data: reasonRows } = useMasterValuesQuery("Survey Reasons");
  const isRequired = (key: string) => requiredFields?.includes(key) ?? false;
  // Surveyor: one of the project's supervisors (left empty, it becomes whoever submits it).
  const projectId = useWatch<CustomerFormValues, "projectId">({ name: "projectId" });
  const { data: members = [] } = useProjectMembersQuery(projectId ?? "");
  const supervisorNames = [...new Set(members.filter((member) => member.memberType === "supervisor" && !member.removedAt).map((member) => member.name))];
  // Who submitted it and when: from the approval record (older surveys: the typed values).
  const { data: customer } = useCustomerQuery(customerId ?? "");
  const review = customer?.reviews?.survey;
  const submittedAt = review?.submittedAt || survey.submissionDate;
  const submittedOn = submittedAt
    ? new Date(submittedAt).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "";

  return (
    <div className="space-y-4">
      <SectionCard
        title="Survey"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={survey.workableStatus} />
            <StatusBadge status={survey.approvalStatus} />
          </div>
        }
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <TextField label="Survey ID" value={survey.surveyId} onChange={(value) => update("surveyId", value)} />
          <FormField label="Survey Date" required={isRequired("surveyDate")}>
            <DatePicker value={survey.surveyDate} onChange={(value) => update("surveyDate", value)} className="w-full" />
          </FormField>
          <FormField label="Assigned Surveyor">
            <CustomerSelect
              value={survey.assignedSurveyor}
              options={withCurrent(supervisorNames, survey.assignedSurveyor)}
              placeholder="Whoever submits it"
              onChange={(value) => update("assignedSurveyor", value)}
            />
          </FormField>
          {/* Set by the approval flow (mobile submit, Approve / Send back on the customer page), not typed here. */}
          <FormField label="Approval Status">
            <div className="flex h-9 items-center gap-2">
              <StatusBadge status={REVIEW_STATUS_LABEL[review?.state ?? "draft"]} />
              {review?.state === "submitted" ? <span className="text-xs text-muted-foreground">Approve or send back on the customer page</span> : null}
            </div>
          </FormField>
          <FormField label="Submitted By">
            <Input value={review?.submittedByName || survey.submittedBy || ""} placeholder="Filled when it is submitted" disabled readOnly />
          </FormField>
          <FormField label="Submission Date / Time">
            <Input value={submittedOn} placeholder="Filled when it is submitted" disabled readOnly />
          </FormField>
          <TextField label="Latitude" type="number" value={String(survey.latitude || "")} onChange={(value) => update("latitude", Number(value) || 0)} />
          <TextField label="Longitude" type="number" value={String(survey.longitude || "")} onChange={(value) => update("longitude", Number(value) || 0)} />
          <TextField label="Capture Accuracy" value={survey.captureAccuracy} onChange={(value) => update("captureAccuracy", value)} />
        </div>
      </SectionCard>

      <SectionCard title={isRequired("workableStatus") ? "Workable Status *" : "Workable Status"}>
        <div className="grid gap-3 md:grid-cols-3">
          {surveyWorkableStatusOptions.map((status) => (
            <button
              key={status}
              type="button"
              className={`rounded-sm border px-3 py-3 text-left transition ${
                survey.workableStatus === status
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"
              }`}
              onClick={() => update("workableStatus", status)}
            >
              <span className="block text-sm font-semibold">{status}</span>
              <span className="mt-1 block text-xs text-muted-foreground">Survey assessment</span>
            </button>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Site Conditions">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <FormField label="Site Accessibility">
            <CustomerSelect
              value={survey.siteAccessibility}
              options={withCurrent(siteAccessibilityOptions, survey.siteAccessibility)}
              placeholder="Select site accessibility"
              onChange={(value) => update("siteAccessibility", value)}
            />
          </FormField>
          <FormField label="Meter Placement">
            <SelectWithOther
              value={survey.meterPlacement}
              options={activeValues(placementRows)}
              placeholder="Select meter placement"
              onChange={(value) => update("meterPlacement", value)}
            />
          </FormField>
          <FormField label="Pipeline Route">
            <SelectWithOther
              value={survey.pipelineRoute}
              options={activeValues(routeRows)}
              placeholder="Select pipeline route"
              onChange={(value) => update("pipelineRoute", value)}
            />
          </FormField>
          <FormField label="Civil Work Required">
            <CustomerSelect
              value={survey.civilWorkRequired}
              options={withCurrent(yesNoOptions, survey.civilWorkRequired)}
              placeholder="Yes / No"
              onChange={(value) => update("civilWorkRequired", value)}
            />
          </FormField>
          <FormField label="Reason">
            <SelectWithOther
              value={survey.reason}
              options={activeValues(reasonRows)}
              placeholder="Why not workable?"
              onChange={(value) => update("reason", value)}
            />
          </FormField>
          <FormField label="Expected Resolution Date">
            <DatePicker value={survey.expectedResolutionDate} onChange={(value) => update("expectedResolutionDate", value)} className="w-full" />
          </FormField>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <FormField label="Initial Measurements">
            <Textarea value={survey.initialMeasurements ?? ""} onChange={(event) => update("initialMeasurements", event.target.value)} rows={3} />
          </FormField>
          <FormField label="Obstacles / Remarks">
            <Textarea value={survey.obstaclesRemarks ?? ""} onChange={(event) => update("obstaclesRemarks", event.target.value)} rows={3} />
          </FormField>
          <FormField label="Recommended Action">
            <Textarea value={survey.recommendedAction ?? ""} onChange={(event) => update("recommendedAction", event.target.value)} rows={3} />
          </FormField>
          <FormField label="Survey Notes">
            <Textarea value={survey.notes ?? ""} onChange={(event) => update("notes", event.target.value)} rows={3} />
          </FormField>
          <FormField label="Approval Comments">
            <Textarea value={survey.approvalComments ?? ""} onChange={(event) => update("approvalComments", event.target.value)} rows={3} />
          </FormField>
        </div>
      </SectionCard>

      <SectionCard title="Survey Photos">
        <ImageUploadPreview
          images={surveyPhotosToImages(survey.evidence)}
          onChange={(images) => update("evidence", imagesToSurveyPhotos(images))}
          module="customers"
          recordId={customerId}
        />
      </SectionCard>
    </div>
  );
}

/** Keep a saved value that isn't one of the options (older free text) selectable. */
function withCurrent(options: readonly string[], current: string) {
  return current && !options.includes(current) ? [...options, current] : options;
}

const OTHER = "__other__";

/**
 * A list from Masters plus "Other": choosing Other (or a saved value that
 * isn't on the list) shows a text box for the custom value.
 */
function SelectWithOther({
  value,
  options,
  placeholder,
  onChange,
}: {
  value: string;
  options: string[];
  placeholder: string;
  onChange: (value: string) => void;
}) {
  const [otherChosen, setOtherChosen] = useState(false);
  const isCustom = Boolean(value) && !options.includes(value);
  const showText = otherChosen || isCustom;

  return (
    <div className="space-y-2">
      <Select
        value={showText ? OTHER : value || undefined}
        onValueChange={(next) => {
          if (next === OTHER) {
            setOtherChosen(true);
            if (!isCustom) onChange("");
            return;
          }
          setOtherChosen(false);
          onChange(next ?? "");
        }}
      >
        <SelectTrigger className="w-full min-w-0">
          <SelectValue placeholder={placeholder}>
            {(selected: string | null) => (selected === OTHER ? "Other" : selected || placeholder)}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
          <SelectItem value={OTHER}>Other</SelectItem>
        </SelectContent>
      </Select>
      {showText ? (
        <Input value={value} placeholder="Type it here" onChange={(event) => onChange(event.target.value)} />
      ) : null}
    </div>
  );
}

function CustomerSelect({
  value,
  options,
  placeholder,
  onChange,
}: {
  value: string;
  options: readonly string[];
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value || undefined} onValueChange={(next) => onChange(next ?? "")}>
      <SelectTrigger className="w-full min-w-0">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

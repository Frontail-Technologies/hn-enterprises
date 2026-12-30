"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowSquareOutIcon, CheckCircleIcon } from "@phosphor-icons/react";
import { FileTypeIcon } from "@/components/shared/FileTypeIcon";
import { KeyValueGrid, type KeyValueItem } from "@/components/shared/KeyValueGrid";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { isPdfName, resolveFileUrl } from "@/lib/upload";
import { fittingAccessoryFields, giMeasurementFields, isolationValveFields } from "../config/customer-fields";
import { lmcPipelineFields } from "../config/lmc-fields";
import { FittingsMaterialsList } from "../fittings/FittingsMaterialsList";
import { useBulkApprove } from "../hooks/useCustomerBulk";
import { useCustomerFieldOptions } from "../hooks/useCustomerFieldOptions";
import { useCustomerQuery } from "../queries/useCustomersQuery";
import type { Customer, CustomerSignature } from "../types/customer.types";
import { formatFieldValue } from "../utils/field-display";
import { formatDate } from "../utils/format";
import { REVIEW_SECTIONS, type ReviewSectionKey } from "./section-review";
import { SectionReviewBar } from "./SectionReviewBar";

type Field = { key: PropertyKey; label: string; input?: string };

const SURVEY_FIELDS: Field[] = [
  { key: "surveyDate", label: "Survey Date", input: "date" },
  { key: "assignedSurveyor", label: "Assigned Surveyor" },
  { key: "workableStatus", label: "Workable Status" },
  { key: "initialMeasurements", label: "Initial Measurements" },
  { key: "siteAccessibility", label: "Site Accessibility" },
  { key: "meterPlacement", label: "Meter Placement" },
  { key: "pipelineRoute", label: "Pipeline Route" },
  { key: "civilWorkRequired", label: "Civil Work Required" },
  { key: "obstaclesRemarks", label: "Obstacles" },
  { key: "reason", label: "Reason" },
  { key: "recommendedAction", label: "Recommended Action" },
  { key: "expectedResolutionDate", label: "Expected Resolution", input: "date" },
  { key: "notes", label: "Survey Notes" },
];

const read = (section: unknown, key: PropertyKey) => (section as Record<PropertyKey, unknown> | null | undefined)?.[key];
const isFilled = (value: unknown) => value === true || (typeof value === "number" && value !== 0) || (typeof value === "string" && value.trim() !== "" && value !== "false");

/** What is filled in, then the names of what was left blank (so a gap is seen before approving). */
function Values({ section, fields, extra = [] }: { section: unknown; fields: Field[]; extra?: KeyValueItem[] }) {
  const items = [
    ...fields
      .filter((field) => isFilled(read(section, field.key)))
      .map((field) => {
        const value = read(section, field.key);
        return { label: field.label, value: value === "true" ? "Yes" : formatFieldValue(value === true ? true : String(value), field.input) };
      }),
    ...extra,
  ];
  const blank = fields.filter((field) => !isFilled(read(section, field.key)));
  return (
    <div className="space-y-2">
      {items.length ? <KeyValueGrid items={items} columns={2} /> : <p className="text-sm text-muted-foreground">Nothing filled in.</p>}
      {items.length && blank.length ? (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium">Blank:</span> {blank.map((field) => field.label).join(", ")}
        </p>
      ) : null}
    </div>
  );
}

type Photo = { url: string; name: string };
const photosOf = (list: unknown): Photo[] =>
  (Array.isArray(list) ? list : []).flatMap((item: Record<string, unknown>) => {
    const url = resolveFileUrl(typeof item?.fileUrl === "string" ? item.fileUrl : null);
    return url ? [{ url, name: String(item.label || item.fileName || "Photo") }] : [];
  });

function Photos({ photos }: { photos: Photo[] }) {
  if (!photos.length) return <p className="text-xs text-muted-foreground">No photos with this section.</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {photos.map((photo, index) => (
        <a key={`${photo.url}-${index}`} href={photo.url} target="_blank" rel="noopener noreferrer" title={photo.name} className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
          {isPdfName(photo.url) ? (
            <FileTypeIcon name={photo.name} size={36} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- files of the API, any host
            <img src={photo.url} alt={photo.name} className="h-full w-full object-cover" />
          )}
        </a>
      ))}
    </div>
  );
}

/** What the supervisor filled in one section, with its photos. */
function SectionDetails({ sectionKey, customer, meterFields }: { sectionKey: ReviewSectionKey; customer: Customer; meterFields: Field[] }) {
  const lmc = customer.lmcPipelineWork;
  const body: Record<ReviewSectionKey, () => ReactNode> = {
    survey: () => (
      <Values
        section={customer.survey}
        fields={SURVEY_FIELDS}
        extra={customer.survey?.latitude || customer.survey?.longitude ? [{ label: "GPS", value: `${customer.survey.latitude}, ${customer.survey.longitude}` }] : []}
      />
    ),
    giMeasurements: () => <Values section={customer.giMeasurements} fields={giMeasurementFields} />,
    valvesRegulators: () => <Values section={customer.valvesRegulators} fields={isolationValveFields} />,
    fittingsAccessories: () => (
      <>
        <FittingsMaterialsList materials={customer.fittingsAccessories.materials} />
        {fittingAccessoryFields.some((field) => isFilled(read(customer.fittingsAccessories, field.key))) ? <Values section={customer.fittingsAccessories} fields={fittingAccessoryFields} /> : null}
      </>
    ),
    lmcPipelineWork: () => (
      <Values
        section={lmc}
        fields={lmcPipelineFields}
        extra={lmc.pipeRecords
          .filter((record) => isFilled(record.lengthMetres) || record.layingDate)
          .map((record) => ({ label: `${record.pipeSize} pipe`, value: [record.lengthMetres ? `${record.lengthMetres} m` : "", record.layingDate ? `laid ${formatDate(record.layingDate)}` : ""].filter(Boolean).join(", ") }))}
      />
    ),
    mdpeFittings: () => <FittingsMaterialsList kind="mdpe" materials={customer.mdpeFittings.materials} />,
    commissioningConversion: () => {
      const signature = read(customer.commissioningConversion, "customerSignature") as CustomerSignature | null | undefined;
      return <Values section={customer.commissioningConversion} fields={meterFields} extra={[{ label: "Customer Signature", value: signature?.paths?.length ? `Signed${signature.signerName ? ` by ${signature.signerName}` : ""}` : "Not signed" }]} />;
    },
    billingCompletion: () => (
      <Values
        section={{ ...customer.billingCompletion, jobCardDone: customer.customerConnection.jobCardDone }}
        fields={[
          { key: "jobCardDone", label: "Job Card Done" },
          { key: "jmrDone", label: "JMR Done" },
          { key: "jmrSubmittedInPbg", label: "JMR Submitted in PBG" },
          { key: "remark", label: "Remark" },
        ]}
      />
    ),
  };
  const section = customer[sectionKey];
  const photos = [
    ...photosOf(read(section, "evidence")),
    ...(sectionKey === "lmcPipelineWork" ? [...photosOf(read(section, "civilEvidence")), ...lmc.pipeRecords.flatMap((record) => photosOf(record.evidence))] : []),
  ];
  return (
    <div className="space-y-3 px-1">
      {body[sectionKey]()}
      <Photos photos={photos} />
    </div>
  );
}

/**
 * Beside the Pending Approvals list: what the supervisor filled in the sections waiting for
 * approval, with Approve / Send back on each. `customerId` null: closed.
 */
export function SectionReviewPanel({ customerId, onClose }: { customerId: string | null; onClose: () => void }) {
  return (
    <Sheet open={Boolean(customerId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="!w-[min(52rem,calc(100vw-1rem))] !max-w-none gap-0">{customerId ? <PanelBody key={customerId} customerId={customerId} onClose={onClose} /> : null}</SheetContent>
    </Sheet>
  );
}

function PanelBody({ customerId, onClose }: { customerId: string; onClose: () => void }) {
  const { data: customer, isLoading } = useCustomerQuery(customerId);
  const { commissioningConversionFields } = useCustomerFieldOptions();
  const approveAll = useBulkApprove();
  const waiting = (Object.keys(REVIEW_SECTIONS) as ReviewSectionKey[]).filter((key) => customer?.reviews?.[key]?.state === "submitted");
  const connection = customer?.customerConnection;

  return (
    <>
      <SheetHeader className="border-b border-border px-5 py-4 pr-12">
        <SheetTitle>{connection?.customerName || "Customer"}</SheetTitle>
        <SheetDescription>{[connection?.trBpNo, customer?.projectName, connection?.fullAddress, connection?.plumberName && `Plumber: ${connection.plumberName}`].filter(Boolean).join(" · ") || "What the supervisor filled in"}</SheetDescription>
      </SheetHeader>
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
        {isLoading ? <p className="text-sm text-muted-foreground">Loading...</p> : null}
        {!isLoading && !customer ? <p className="text-sm text-destructive">Unable to load this customer.</p> : null}
        {customer && !waiting.length ? <p className="text-sm text-muted-foreground">Nothing is waiting for approval on this customer now.</p> : null}
        {customer
          ? waiting.map((key) => (
              <section key={key} className="space-y-3">
                <SectionReviewBar customerId={customer.id} sectionKey={key} review={customer.reviews?.[key]} />
                <SectionDetails sectionKey={key} customer={customer} meterFields={commissioningConversionFields} />
              </section>
            ))
          : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-3">
        <Link href={`/customers/${customerId}`} className={buttonVariants({ variant: "outline" })}>
          <ArrowSquareOutIcon /> Open customer
        </Link>
        {waiting.length > 1 ? (
          <Button type="button" disabled={approveAll.isPending} onClick={() => approveAll.mutate([customerId], { onSuccess: ({ locked }) => !locked && onClose() })}>
            <CheckCircleIcon /> {approveAll.isPending ? "Approving..." : `Approve all ${waiting.length}`}
          </Button>
        ) : null}
      </div>
    </>
  );
}

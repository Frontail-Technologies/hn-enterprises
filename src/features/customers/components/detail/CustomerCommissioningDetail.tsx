"use client";

import type { FieldDefinition } from "../../config/customer-fields";
import { ReviewCard } from "../../review/ReviewCard";
import type { SectionReview } from "../../review/section-review";
import { FilledValues } from "./FilledValues";
import { itemsFromFields } from "../../utils/field-display";
import { SectionStatusBadge } from "./SectionCompletionActions";
import type {
  CommissioningConversionDetails,
  CustomerSignature,
  CustomerSectionCompletion,
} from "../../types/customer.types";
import { isConversionCheckField } from "../../hooks/useCustomerFieldOptions";

export function CustomerCommissioningDetail({
  customerId,
  review,
  commissioningConversion,
  commissioningConversionFields,
  completion,
}: {
  customerId: string;
  review?: SectionReview;
  commissioningConversion: CommissioningConversionDetails;
  commissioningConversionFields: FieldDefinition<CommissioningConversionDetails>[];
  completion?: CustomerSectionCompletion;
}) {
  return (
    <ReviewCard title="Meter" customerId={customerId} sectionKey="commissioningConversion" review={review} action={<SectionStatusBadge result={completion?.commissioning} />}>
      <FilledValues
        items={itemsFromFields(commissioningConversionFields.filter((field) => !isConversionCheckField(String(field.key))), commissioningConversion)}
      />
      <h3 className="mt-4 mb-3 border-t border-border pt-4 text-card-title">Conversion checklist (JMR sheet)</h3>
      <FilledValues
        items={itemsFromFields(commissioningConversionFields.filter((field) => isConversionCheckField(String(field.key))), commissioningConversion)}
      />
      <CustomerSignatureBlock signature={(commissioningConversion as unknown as { customerSignature?: CustomerSignature | null }).customerSignature} />
    </ReviewCard>
  );
}

/** The signature the customer drew in the mobile app. */
function CustomerSignatureBlock({ signature }: { signature?: CustomerSignature | null }) {
  const paths = Array.isArray(signature?.paths) ? signature.paths.filter((path) => typeof path === "string") : [];
  return (
    <div className="mt-4 border-t border-border pt-4">
      <h3 className="mb-2 text-card-title">Customer signature</h3>
      {signature && paths.length ? (
        <div className="flex flex-wrap items-end gap-4">
          <div className="h-28 w-72 max-w-full rounded-lg border border-border bg-white p-1">
            <svg
              viewBox={`0 0 ${Number(signature.width) || 300} ${Number(signature.height) || 150}`}
              preserveAspectRatio="xMidYMid meet"
              className="h-full w-full"
              role="img"
              aria-label={`Signature of ${signature.signerName || "the customer"}`}
            >
              {paths.map((path, index) => (
                <path key={index} d={path} stroke="#111827" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              ))}
            </svg>
          </div>
          <div className="text-sm">
            <p className="font-semibold">{signature.signerName || "Customer"}</p>
            {signature.signedAt ? (
              <p className="text-xs text-muted-foreground">
                {new Date(signature.signedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
              </p>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Not signed yet. The supervisor takes it in the mobile app.</p>
      )}
    </div>
  );
}

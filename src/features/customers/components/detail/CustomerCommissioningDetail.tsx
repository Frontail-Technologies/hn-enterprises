"use client";

import { KeyValueGrid } from "@/components/shared/KeyValueGrid";
import { SectionCard } from "@/components/shared/SectionCard";
import type { FieldDefinition } from "../../config/customer-fields";
import { itemsFromFields } from "../../utils/field-display";
import { SectionStatusBadge } from "./SectionCompletionActions";
import type {
  CommissioningConversionDetails,
  CustomerSignature,
  CustomerSectionCompletion,
} from "../../types/customer.types";
import { isConversionCheckField } from "../../hooks/useCustomerFieldOptions";

export function CustomerCommissioningDetail({
  commissioningConversion,
  commissioningConversionFields,
  completion,
}: {
  commissioningConversion: CommissioningConversionDetails;
  commissioningConversionFields: FieldDefinition<CommissioningConversionDetails>[];
  completion?: CustomerSectionCompletion;
}) {
  return (
    <SectionCard title="Meter" action={<SectionStatusBadge result={completion?.commissioning} />}>
      <KeyValueGrid
        items={itemsFromFields(commissioningConversionFields.filter((field) => !isConversionCheckField(String(field.key))), commissioningConversion)}
        columns={2}
      />
      <p className="mt-5 mb-2 border-t border-border pt-4 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Conversion Checklist (JMR Sheet)</p>
      <KeyValueGrid
        items={itemsFromFields(commissioningConversionFields.filter((field) => isConversionCheckField(String(field.key))), commissioningConversion)}
        columns={2}
      />
      <CustomerSignatureBlock signature={(commissioningConversion as unknown as { customerSignature?: CustomerSignature | null }).customerSignature} />
    </SectionCard>
  );
}

/** The signature the customer drew in the mobile app. */
function CustomerSignatureBlock({ signature }: { signature?: CustomerSignature | null }) {
  const paths = Array.isArray(signature?.paths) ? signature.paths.filter((path) => typeof path === "string") : [];
  return (
    <div className="mt-4 border-t border-border pt-4">
      <p className="mb-2 text-xs font-medium text-muted-foreground">Customer Signature</p>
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

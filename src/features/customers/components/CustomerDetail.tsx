"use client";

import { FittingsMaterialsList } from "../fittings/FittingsMaterialsList";
import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { KeyValueGrid } from "@/components/shared/KeyValueGrid";
import { SideTabs } from "@/components/shared/SideTabs";
import { useScrollSpy } from "@/hooks/useScrollSpy";
import { SectionCard } from "@/components/shared/SectionCard";
import { PageLoading } from "@/components/shared/PageLoading";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useDynamicFieldsQuery } from "@/features/dynamic-fields/hooks/useDynamicFields";
import {
  fittingAccessoryFields,
  giMeasurementFields,
  isolationValveFields,
} from "../config/customer-fields";
import { useCustomerFieldOptions } from "../hooks/useCustomerFieldOptions";
import { groupVisibleDynamicFields } from "../mappers/customer.mapper";
import { useCustomerQuery } from "../queries/useCustomersQuery";
import { buildCustomerSectionLinks, groupAnchorId, SECTION_PARTS } from "../utils/section-links";
import { GcDrawingCard } from "@/features/report-templates/lane-sketch/GcDrawingCard";
import { itemsFromFields } from "../utils/field-display";
import { CustomerApprovalsHistory } from "./detail/CustomerApprovalsHistory";
import { CustomerCommissioningDetail } from "./detail/CustomerCommissioningDetail";
import { CustomerConnectionDetails } from "./detail/CustomerConnectionDetails";
import { CustomerCustomFieldsDetail } from "./detail/CustomerCustomFieldsDetail";
import { CustomerActivityPanel } from "./detail/CustomerActivityPanel";
import { CustomerDetailHeader } from "./detail/CustomerDetailHeader";
import { CustomerSurveyDetail } from "./detail/CustomerSurveyDetail";
import { SectionCompletionActions } from "./detail/SectionCompletionActions";
import { LmcPipelineDetail } from "./lmc/LmcPipelineDetail";
import { CustomerEvidencePanel, CustomerReportsPanel } from "./CustomerEvidenceReports";
import { CustomerComplaintsPanel } from "./CustomerComplaintsPanel";
import { CustomerNotesPanel } from "./CustomerNotesPanel";
import { IsometricSection } from "../isometric/IsometricSection";
import { StockFromDrawing } from "../isometric/StockFromDrawing";
import type { ReviewSectionKey } from "../review/section-review";
import { SectionReviewBar } from "../review/SectionReviewBar";
import { useBreadcrumbLabel } from "@/components/layout/BreadcrumbLabelContext";

/**
 * CustomerDetail orchestrator (§8 of the Checkpoint B brief): customer query
 * loading, page-level state (the `pipe` deep-link param), section-nav
 * composition, and assembling the focused detail sections below. Each
 * section's own rendering/data-normalization logic lives in
 * `components/detail/*`, `components/lmc/*`, or the standalone
 * Complaints/Evidence/Reports panels - not here.
 */
export function CustomerDetail({ customerId }: { customerId: string }) {
  const { data: customer, isLoading, isError } = useCustomerQuery(customerId);
  useBreadcrumbLabel(customerId, customer?.customerConnection.customerName);
  const searchParams = useSearchParams();
  const initialPipeId = searchParams.get("pipe");
  const { user } = useAuth();
  const isAdmin = user?.role === "admin" || user?.role === "super_admin";
  const { data: dynamicFields = [] } = useDynamicFieldsQuery("Active");
  const { customerConnectionFields, commissioningConversionFields } =
    useCustomerFieldOptions();
  const visibleFieldGroups = groupVisibleDynamicFields(dynamicFields, isAdmin);
  const sectionIds = buildCustomerSectionLinks(Object.keys(visibleFieldGroups)).map((link) => link.href.slice(1));
  // Every section is on the page; the side list jumps to one and follows the scroll.
  const [activeSection, scrollToSection] = useScrollSpy(sectionIds);

  // Arriving with #section (or a pipe link: LMC), go there once the customer has loaded.
  const arrived = useRef(false);
  const loaded = Boolean(customer);
  useEffect(() => {
    if (!loaded || arrived.current) return;
    arrived.current = true;
    const hash = window.location.hash.slice(1);
    const section = Object.keys(SECTION_PARTS).find((id) => SECTION_PARTS[id].includes(hash)) ?? hash;
    const target = section && sectionIds.includes(section) ? section : initialPipeId ? "lmc" : null;
    if (target) requestAnimationFrame(() => scrollToSection(target));
  }, [loaded, sectionIds, initialPipeId, scrollToSection]);

  if (isLoading) {
    return <PageLoading />;
  }

  if (isError || !customer) {
    return <p className="p-4 text-sm text-destructive">Unable to load this customer.</p>;
  }

  const completion = customer.sectionCompletion;
  const sectionLinks = buildCustomerSectionLinks(Object.keys(visibleFieldGroups));

  const sections: Record<string, ReactNode> = {
    "customer-details": (
      <CustomerConnectionDetails customer={customer} customerConnectionFields={customerConnectionFields} />
    ),
    "survey": (
      <CustomerSurveyDetail customerId={customer.id} review={customer.reviews?.survey} survey={customer.survey} completion={completion?.survey} />
    ),
    "gi": (
      <SectionCard
        title="GI Pipe"
        action={<SectionCompletionActions customerId={customer.id} sectionKey="giMeasurements" sectionLabel="GI Measurements" result={completion?.giMeasurements} />}
      >
        <KeyValueGridFor fields={giMeasurementFields} values={customer.giMeasurements} />
      </SectionCard>
    ),
    "isometric": (
      <IsometricSection customer={customer} canEdit={isAdmin} />
    ),
    "isolation": (
      <div className="space-y-4">
        <SectionCard
          title="GI Material · Valves & Regulators"
          action={<SectionCompletionActions customerId={customer.id} sectionKey="valvesRegulators" sectionLabel="Isolation & Regulators" result={completion?.valvesRegulators} />}
        >
          <KeyValueGridFor fields={isolationValveFields} values={customer.valvesRegulators} />
        </SectionCard>
        <SectionCard
          title="GI Material · Fittings"
          action={<SectionCompletionActions customerId={customer.id} sectionKey="fittingsAccessories" sectionLabel="Fittings & Accessories" result={completion?.fittingsAccessories} />}
        >
          <FittingsMaterialsList materials={customer.fittingsAccessories.materials} />
          {isAdmin && !customer.isometricDrawing?.steps.length ? <StockFromDrawing steps={[]} customer={customer} /> : null}
          <div className="mt-4">
            <KeyValueGridFor fields={fittingAccessoryFields} values={customer.fittingsAccessories as unknown as Omit<typeof customer.fittingsAccessories, "materials">} />
          </div>
        </SectionCard>
      </div>
    ),
    "lmc": (
      <LmcPipelineDetail
        key={customer.id}
        customerId={customer.id}
        values={customer.lmcPipelineWork}
        initialPipeId={initialPipeId}
      />
    ),
    "mdpe": (
      <SectionCard
        title="GC Fittings"
        action={<SectionCompletionActions customerId={customer.id} sectionKey="mdpeFittings" sectionLabel="GC Fittings" result={completion?.mdpeFittings} />}
      >
        <FittingsMaterialsList kind="mdpe" materials={customer.mdpeFittings.materials} />
        {isAdmin && Object.keys(customer.mdpeFittings.materials).length ? <StockFromDrawing steps={customer.isometricDrawing?.steps ?? []} customer={customer} /> : null}
      </SectionCard>
    ),
    "gc-drawing": <GcDrawingCard customer={customer} />,
    // Job card / JMR paper work: set from the app's Status tab (sent for approval above) or here by Edit / Bulk Edit.
    "status": (
      <SectionCard title="Status">
        <KeyValueGridFor
          fields={[
            { key: "jobCardDone", label: "Job Card Done" },
            { key: "jmrDone", label: "JMR Done" },
            { key: "jmrSubmittedInPbg", label: "JMR Submitted in PBG" },
          ]}
          values={{
            jobCardDone: customer.customerConnection.jobCardDone || "-",
            jmrDone: customer.billingCompletion.jmrDone ? "Yes" : "No",
            jmrSubmittedInPbg: customer.billingCompletion.jmrSubmittedInPbg ? "Yes" : "No",
          }}
        />
      </SectionCard>
    ),
    "commissioning": (
      <CustomerCommissioningDetail
        commissioningConversion={customer.commissioningConversion}
        commissioningConversionFields={commissioningConversionFields}
        completion={completion}
      />
    ),
    "notes": (
      <CustomerNotesPanel customerId={customer.id} />
    ),
    "documents": (
      <CustomerEvidencePanel
        survey={customer.survey}
        lmcPipelineWork={customer.lmcPipelineWork}
        documents={customer.documents}
        customerId={customer.id}
      />
    ),
    "reports": (
      <CustomerReportsPanel customerId={customer.id} customer={customer} />
    ),
    "complaints": (
      <CustomerComplaintsPanel customerId={customer.id} />
    ),
    "approvals": (
      <CustomerApprovalsHistory customer={customer} />
    ),
    activity: <CustomerActivityPanel customerId={customer.id} />,
  };
  for (const [group, fields] of Object.entries(visibleFieldGroups)) {
    sections[groupAnchorId(group)] = <CustomerCustomFieldsDetail group={group} fields={fields} values={customer.customFields} />;
  }

  return (
    <div className="space-y-4">
      <CustomerDetailHeader customer={customer} />

      <SideTabs
        groups={[{ items: sectionLinks.map((link) => ({ id: link.href.slice(1), label: link.label.toUpperCase() })) }]}
        active={activeSection}
        onChange={scrollToSection}
      >
        {sectionLinks.map((link) => {
          const id = link.href.slice(1);
          const parts = SECTION_PARTS[id] ?? [id];
          return (
            <section key={id} id={id} className="scroll-mt-6 space-y-3">
              {parts.map((part) => (
                <Fragment key={part}>
                  {(REVIEW_KEYS_BY_SECTION[part] ?? []).map((key) => (
                    <SectionReviewBar key={key} customerId={customer.id} sectionKey={key} review={customer.reviews?.[key]} />
                  ))}
                  {sections[part]}
                </Fragment>
              ))}
            </section>
          );
        })}
      </SideTabs>
    </div>
  );
}

/** The approval bars shown above each section (Isolation & Fittings holds two sections). */
const REVIEW_KEYS_BY_SECTION: Partial<Record<string, ReviewSectionKey[]>> = {
  survey: ["survey"],
  gi: ["giMeasurements"],
  isolation: ["valvesRegulators", "fittingsAccessories"],
  lmc: ["lmcPipelineWork"],
  mdpe: ["mdpeFittings"],
  commissioning: ["commissioningConversion"],
  status: ["billingCompletion"],
};

function KeyValueGridFor<T extends Record<string, string | boolean>>({
  fields,
  values,
  columns = 3,
}: {
  fields: { key: keyof T; label: string; input?: string }[];
  values: T;
  columns?: 1 | 2 | 3;
}) {
  return <KeyValueGrid items={itemsFromFields(fields, values)} columns={columns} />;
}

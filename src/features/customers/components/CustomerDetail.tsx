"use client";

import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { SideTabs } from "@/components/shared/SideTabs";
import { useScrollSpy } from "@/hooks/useScrollSpy";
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
import { GiTotalWarning, InletOutletSwapped } from "./GiTotalWarning";
import { itemsFromFields } from "../utils/field-display";
import { CustomerApprovalsHistory } from "./detail/CustomerApprovalsHistory";
import { CustomerCommissioningDetail } from "./detail/CustomerCommissioningDetail";
import { CustomerConnectionDetails } from "./detail/CustomerConnectionDetails";
import { CustomerCustomFieldsDetail } from "./detail/CustomerCustomFieldsDetail";
import { CustomerActivityPanel } from "./detail/CustomerActivityPanel";
import { CustomerDetailHeader } from "./detail/CustomerDetailHeader";
import { CustomerSurveyDetail } from "./detail/CustomerSurveyDetail";
import { FilledValues, materialItems } from "./detail/FilledValues";
import { SectionCompletionActions } from "./detail/SectionCompletionActions";
import { LmcPipelineDetail } from "./lmc/LmcPipelineDetail";
import { CustomerEvidencePanel, CustomerReportsPanel } from "./CustomerEvidenceReports";
import { CustomerComplaintsPanel } from "./CustomerComplaintsPanel";
import { CustomerNotesPanel } from "./CustomerNotesPanel";
import { IsometricSection } from "../isometric/IsometricSection";
import { StockFromDrawing } from "../isometric/StockFromDrawing";
import type { ReviewSectionKey } from "../review/section-review";
import { ReviewCard } from "../review/ReviewCard";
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

  // The heading of each work card: its approval (when submitted) and whether it is complete.
  const reviewOf = (sectionKey: ReviewSectionKey) => ({ customerId: customer.id, sectionKey, review: customer.reviews?.[sectionKey] });
  const waiting = (sectionKey: ReviewSectionKey) => customer.reviews?.[sectionKey]?.state === "submitted";

  const sections: Record<string, ReactNode> = {
    "customer-details": (
      <CustomerConnectionDetails customer={customer} customerConnectionFields={customerConnectionFields} />
    ),
    "survey": (
      <CustomerSurveyDetail customerId={customer.id} review={customer.reviews?.survey} survey={customer.survey} completion={completion?.survey} />
    ),
    "gi": (
      <ReviewCard
        {...reviewOf("giMeasurements")}
        title="GI Pipe"
        action={<SectionCompletionActions customerId={customer.id} sectionKey="giMeasurements" sectionLabel="GI Measurements" result={completion?.giMeasurements} waiting={waiting("giMeasurements")} />}
      >
        <FilledValues items={itemsFromFields(giMeasurementFields, customer.giMeasurements)} />
        <InletOutletSwapped gi={customer.giMeasurements} steps={customer.isometricDrawing?.steps ?? []} />
        <GiTotalWarning gi={customer.giMeasurements} />
      </ReviewCard>
    ),
    "isometric": (
      <IsometricSection customer={customer} canEdit={isAdmin} />
    ),
    "isolation": (
      <div className="space-y-3">
        <ReviewCard
          {...reviewOf("valvesRegulators")}
          title="GI Material · Valves & Regulators"
          action={<SectionCompletionActions customerId={customer.id} sectionKey="valvesRegulators" sectionLabel="Isolation & Regulators" result={completion?.valvesRegulators} waiting={waiting("valvesRegulators")} />}
        >
          <FilledValues items={itemsFromFields(isolationValveFields, customer.valvesRegulators)} />
        </ReviewCard>
        <ReviewCard
          {...reviewOf("fittingsAccessories")}
          title="GI Material · Fittings"
          action={<SectionCompletionActions customerId={customer.id} sectionKey="fittingsAccessories" sectionLabel="Fittings & Accessories" result={completion?.fittingsAccessories} waiting={waiting("fittingsAccessories")} />}
        >
          <FilledValues
            empty="No fittings entered."
            items={[
              ...materialItems(customer.fittingsAccessories.materials),
              ...itemsFromFields(fittingAccessoryFields, customer.fittingsAccessories as unknown as Omit<typeof customer.fittingsAccessories, "materials">),
            ]}
          />
          {isAdmin && !customer.isometricDrawing?.steps.length ? <StockFromDrawing steps={[]} customer={customer} /> : null}
        </ReviewCard>
      </div>
    ),
    "lmc": (
      <LmcPipelineDetail
        key={customer.id}
        customerId={customer.id}
        values={customer.lmcPipelineWork}
        initialPipeId={initialPipeId}
        review={customer.reviews?.lmcPipelineWork}
      />
    ),
    "mdpe": (
      <ReviewCard
        {...reviewOf("mdpeFittings")}
        title="GC Fittings"
        action={<SectionCompletionActions customerId={customer.id} sectionKey="mdpeFittings" sectionLabel="GC Fittings" result={completion?.mdpeFittings} waiting={waiting("mdpeFittings")} />}
      >
        <FilledValues empty="No GC fittings entered." items={materialItems(customer.mdpeFittings.materials, "mdpe")} />
        {isAdmin && Object.keys(customer.mdpeFittings.materials).length ? <StockFromDrawing steps={customer.isometricDrawing?.steps ?? []} customer={customer} /> : null}
      </ReviewCard>
    ),
    "gc-drawing": <GcDrawingCard customer={customer} />,
    // Job card / JMR paper work: set from the app's Status tab (sent for approval above) or here by Edit / Bulk Edit.
    "status": (
      <ReviewCard {...reviewOf("billingCompletion")} title="Status">
        <FilledValues
          items={[
            { label: "Job Card Done", value: customer.customerConnection.jobCardDone || "No" },
            { label: "JMR Done", value: customer.billingCompletion.jmrDone ? "Yes" : "No" },
            { label: "JMR Submitted in PBG", value: customer.billingCompletion.jmrSubmittedInPbg ? "Yes" : "No" },
          ]}
        />
      </ReviewCard>
    ),
    "commissioning": (
      <CustomerCommissioningDetail
        customerId={customer.id}
        review={customer.reviews?.commissioningConversion}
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
        groups={[{ items: sectionLinks.map((link) => ({ id: link.href.slice(1), label: link.label })) }]}
        active={activeSection}
        onChange={scrollToSection}
      >
        {sectionLinks.map((link) => {
          const id = link.href.slice(1);
          const parts = SECTION_PARTS[id] ?? [id];
          return (
            <section key={id} id={id} className="scroll-mt-6 space-y-3">
              {parts.map((part) => (
                <Fragment key={part}>{sections[part]}</Fragment>
              ))}
            </section>
          );
        })}
      </SideTabs>
    </div>
  );
}

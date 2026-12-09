"use client";

import { FittingsMaterialsList } from "../fittings/FittingsMaterialsList";
import { useEffect, useRef, type ReactNode } from "react";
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
  mdpeFittingFields,
} from "../config/customer-fields";
import { useCustomerFieldOptions } from "../hooks/useCustomerFieldOptions";
import { groupVisibleDynamicFields } from "../mappers/customer.mapper";
import { useCustomerQuery } from "../queries/useCustomersQuery";
import { buildCustomerSectionLinks, groupAnchorId } from "../utils/section-links";
import { itemsFromFields } from "../utils/field-display";
import { CustomerApprovalsHistory } from "./detail/CustomerApprovalsHistory";
import { CustomerCommissioningDetail } from "./detail/CustomerCommissioningDetail";
import { CustomerConnectionDetails } from "./detail/CustomerConnectionDetails";
import { CustomerCustomFieldsDetail } from "./detail/CustomerCustomFieldsDetail";
import { CustomerActivityPanel } from "./detail/CustomerActivityPanel";
import { CustomerDetailHeader } from "./detail/CustomerDetailHeader";
import { CustomerProgressMilestones } from "./detail/CustomerProgressMilestones";
import { CustomerSurveyDetail } from "./detail/CustomerSurveyDetail";
import { SectionCompletionActions } from "./detail/SectionCompletionActions";
import { LmcPipelineDetail } from "./lmc/LmcPipelineDetail";
import { CustomerEvidencePanel, CustomerReportsPanel } from "./CustomerEvidenceReports";
import { CustomerComplaintsPanel } from "./CustomerComplaintsPanel";
import { CustomerNotesPanel } from "./CustomerNotesPanel";
import { IsometricSection } from "../isometric/IsometricSection";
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
  const { customerConnectionFields, commissioningConversionFields, billingCompletionFields } =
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
    const target = hash && sectionIds.includes(hash) ? hash : initialPipeId ? "lmc" : null;
    if (target) requestAnimationFrame(() => scrollToSection(target));
  }, [loaded, sectionIds, initialPipeId, scrollToSection]);

  if (isLoading) {
    return <PageLoading />;
  }

  if (isError || !customer) {
    return <p className="p-4 text-sm text-destructive">Unable to load this customer.</p>;
  }

  const completion = customer.sectionCompletion;
  const audit = customer.completionAudit;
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
        title="GI Installation Measurements"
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
          title="Isolation Valves & Regulators"
          action={<SectionCompletionActions customerId={customer.id} sectionKey="valvesRegulators" sectionLabel="Isolation & Regulators" result={completion?.valvesRegulators} />}
        >
          <KeyValueGridFor fields={isolationValveFields} values={customer.valvesRegulators} />
        </SectionCard>
        <SectionCard
          title="Fittings & Accessories"
          action={<SectionCompletionActions customerId={customer.id} sectionKey="fittingsAccessories" sectionLabel="Fittings & Accessories" result={completion?.fittingsAccessories} />}
        >
          <FittingsMaterialsList materials={customer.fittingsAccessories.materials} />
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
        title="MDPE Fittings"
        action={<SectionCompletionActions customerId={customer.id} sectionKey="mdpeFittings" sectionLabel="MDPE Fittings" result={completion?.mdpeFittings} />}
      >
        <KeyValueGridFor fields={mdpeFittingFields} values={customer.mdpeFittings} />
      </SectionCard>
    ),
    "commissioning": (
      <CustomerCommissioningDetail
        commissioningConversion={customer.commissioningConversion}
        commissioningConversionFields={commissioningConversionFields}
        completion={completion}
      />
    ),
    "progress-milestones": (
      <SectionCard title="Progress Milestones">
        <CustomerProgressMilestones customerId={customer.id} completion={completion} audit={audit} />
      </SectionCard>
    ),
    "billing": (
      <SectionCard title="Billing & Completion Status">
        <KeyValueGridFor fields={billingCompletionFields} values={customer.billingCompletion} columns={2} />
      </SectionCard>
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
          return (
            <section key={id} id={id} className="scroll-mt-6 space-y-3">
              {(REVIEW_KEYS_BY_SECTION[id] ?? []).map((key) => (
                <SectionReviewBar key={key} customerId={customer.id} sectionKey={key} review={customer.reviews?.[key]} />
              ))}
              {sections[id]}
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
  billing: ["billingCompletion"],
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

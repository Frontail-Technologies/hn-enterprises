"use client";

import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, FormProvider, useForm, useWatch } from "react-hook-form";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { TrashIcon, CubeIcon, HouseLineIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { LockToggle, type LockState } from "@/components/shared/RecordLock";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsTrigger } from "@/components/ui/tabs";
import { useBreadcrumbLabel } from "@/components/layout/BreadcrumbLabelContext";
import { SideTabs, type SideTabGroup } from "@/components/shared/SideTabs";
import { useProjectsQuery } from "@/features/projects/hooks/useProjects";
import { usePlumbersQuery } from "@/features/plumbers/hooks/usePlumbers";
import { onlyPlumbers } from "@/features/plumbers/utils/plumber-label";
import { useDynamicFieldsQuery } from "@/features/dynamic-fields/hooks/useDynamicFields";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  customFieldsToFieldDefinitions,
  fittingAccessoryFields,
  giMeasurementFields,
} from "../config/customer-fields";
import { lmcPipelineFields } from "../config/lmc-fields";
import { defaultCustomerFormValues } from "../model/customer.defaults";
import { pickCivilFields } from "../model/lmc-pipeline.rules";
import { isConversionCheckField, useCustomerFieldOptions } from "../hooks/useCustomerFieldOptions";
import { buildCustomerFormSchema } from "../schemas/customer-form.schema";
import { useCustomerQuery, useCustomerDeleteImpactQuery } from "../queries/useCustomersQuery";
import { useDeleteCustomer, useSaveCustomerWithPipeRecords, useUpdateCustomer } from "../queries/useCustomerMutations";
import { useCreateCustomerDocument } from "../queries/useCustomerDocuments";
import { customersApi } from "../api/customers.api";
import { customerKey } from "../queries/customer.query-keys";
import { useQueryClient } from "@tanstack/react-query";
import { CustomerActivityPanel } from "./detail/CustomerActivityPanel";
import { CustomerBasicSection } from "./form/CustomerBasicSection";
import { CustomerFieldGroupSection } from "./form/CustomerFieldGroupSection";
import { ScrollableTabsList } from "@/components/shared/ScrollableTabsList";
import { GcReportValues } from "./form/GcReportValues";
import { GcPipelineForm } from "./lmc/GcPipelineForm";
import { GiMaterialSection } from "../fittings/GiMaterialSection";
import { IsometricSection } from "../isometric/IsometricSection";
import { GcDrawingCard } from "@/features/report-templates/lane-sketch/GcDrawingCard";

import { CustomerMdpeFittingsSection } from "../fittings/CustomerFittingsSection";
import { CustomerSurveySection } from "./form/CustomerSurveySection";
import { CustomerEvidencePanel, CustomerReportsPanel } from "./CustomerEvidenceReports";
import { CustomerComplaintsPanel } from "./CustomerComplaintsPanel";
import { CustomerNotesPanel } from "./CustomerNotesPanel";
import { PageLoading } from "@/components/shared/PageLoading";
import { PageHeader } from "@/components/shared/PageHeader";
import { StickyFormFooter } from "@/components/shared/StickyFormFooter";
import { DeleteImpactDialog } from "@/components/shared/DeleteImpactDialog";
import type { CustomerFormValues, CustomerSectionCompletion } from "../types/customer.types";
import { projectOption } from "@/features/projects/utils/project-option";
import { useUrlTab } from "@/hooks/useUrlTab";
import { CustomerDeleteOptions, DEFAULT_CUSTOMER_DELETE_CHOICES, type CustomerDeleteChoices } from "./CustomerDeleteOptions";

/** GI Pipe tab: the pipe, the common riser, the testing (the fields' keys in giMeasurementFields). */
const GI_PIPE_FIELDS = giMeasurementFields.filter((field) => /^(tfToRegulator|inlet|outlet|totalGiPipeHalfInch|giPipe)/.test(String(field.key)));
const GI_RISER_FIELDS = giMeasurementFields.filter((field) => String(field.key).startsWith("commonRiser"));
const GI_TEST_FIELDS = giMeasurementFields.filter((field) => String(field.key).startsWith("giTest"));

/** Tabs that were merged: an old ?tab= opens the tab its section is in now. */
const TAB_ALIASES: Record<string, string> = {
  isolation: "gi",
  fittings: "gi",
  lmc: "gc",
  civil: "gc",
  mdpe: "gc",
  complaints: "history",
  activity: "history",
};

interface CustomerFormProps {
  mode: "create" | "edit";
  customerId?: string;
}

export function CustomerForm({ mode, customerId }: CustomerFormProps) {
  const isEdit = mode === "edit";
  const { data: customer, isLoading } = useCustomerQuery(customerId ?? "");
  const searchParams = useSearchParams();
  const defaultProjectId = searchParams.get("projectId") ?? undefined;

  if (isEdit && isLoading) {
    return <PageLoading />;
  }

  return (
    <CustomerFormFields
      key={customer?.id ?? "create"}
      mode={mode}
      customerId={customerId}
      initialValues={customer ?? defaultCustomerFormValues}
      defaultProjectId={isEdit ? undefined : defaultProjectId}
      completion={isEdit ? customer?.sectionCompletion : undefined}
      lock={isEdit && customer ? { isLocked: Boolean(customer.isLocked), lockedByName: customer.lockedByName ?? "" } : undefined}
    />
  );
}

/**
 * The form body: RHF/FormProvider setup, tab/section composition, save
 * orchestration, and the delete/cancel/submit action bar (§1 of the
 * Checkpoint B brief). Section implementations live in `components/form/*`
 * and `components/lmc/LmcPipelineForm`; they read/write form state through
 * `useFormContext` off the `FormProvider` below instead of being handed
 * `control`/`setValue`/callback props individually.
 */
function CustomerFormFields({
  mode,
  customerId,
  initialValues,
  defaultProjectId,
  completion,
  lock,
}: {
  mode: "create" | "edit";
  customerId?: string;
  initialValues: CustomerFormValues;
  defaultProjectId?: string;
  completion?: CustomerSectionCompletion;
  /** Admin lock of the customer being edited. */
  lock?: LockState;
}) {
  const router = useRouter();
  const isEdit = mode === "edit";
  const { customerConnectionFields, commissioningConversionFields } =
    useCustomerFieldOptions();
  const schema = useMemo(() => buildCustomerFormSchema(mode), [mode]);
  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(schema),
    defaultValues: initialValues,
  });
  const { control, handleSubmit, setValue } = form;
  const queryClient = useQueryClient();
  const [uploadError, setUploadError] = useState<string | null>(null);
  const { data: projects = [] } = useProjectsQuery();

  const watchedProjectId = useWatch({ control, name: "projectId" });
  const [appliedDefaultProjectId, setAppliedDefaultProjectId] = useState<string | undefined>(undefined);
  if (defaultProjectId && defaultProjectId !== appliedDefaultProjectId && projects.length > 0 && !watchedProjectId) {
    const project = projects.find((item) => item.id === defaultProjectId);
    if (project) {
      setAppliedDefaultProjectId(defaultProjectId);
      setValue("projectId", project.id);
      setValue("projectName", project.name);
    }
  }
  const { data: roster = [] } = usePlumbersQuery();
  // A customer's plumber is never labour.
  const plumbers = useMemo(() => onlyPlumbers(roster), [roster]);
  const saveCustomer = useSaveCustomerWithPipeRecords(mode, customerId);
  const archiveCustomer = useUpdateCustomer(customerId ?? "");
  const deleteCustomer = useDeleteCustomer();
  const createDocument = useCreateCustomerDocument(customerId ?? "");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const deleteImpact = useCustomerDeleteImpactQuery(customerId ?? "", { enabled: deleteDialogOpen });
  const [deleteChoices, setDeleteChoices] = useState<CustomerDeleteChoices>(DEFAULT_CUSTOMER_DELETE_CHOICES);
  const adjustedImpact = deleteImpact.data;
  const { user } = useAuth();
  const isAdmin = user?.role === "admin" || user?.role === "super_admin";
  const { data: customFields = [] } = useDynamicFieldsQuery("Active");

  const customFieldGroups = useMemo(() => {
    const visible = customFields.filter((f) => {
      if (isAdmin) return true;
      if (f.supervisorAccess === "Admin Only") return false;
      return true;
    });
    const groups: Record<string, typeof visible> = {};
    for (const field of visible) {
      if (!groups[field.group]) groups[field.group] = [];
      groups[field.group].push(field);
    }
    for (const group of Object.values(groups)) {
      group.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    }
    return groups;
  }, [customFields, isAdmin]);
  // The open tab is kept in the address (?tab=...), so refresh and links keep it.
  // Old tab names (links, bookmarks) open the tab their section is in now.
  const formTabValues = [
    "customer", "survey", "gi", "gc", "commissioning", "reports", "images", "notes", "history",
    ...Object.keys(TAB_ALIASES),
    ...Object.keys(customFieldGroups).map((group) => `custom-${group}`),
  ];
  const [requestedTab, setFormTab] = useUrlTab<string>(formTabValues, "customer");
  const formTab = TAB_ALIASES[requestedTab] ?? requestedTab;
  // GI's own tabs (?gi=...); an old ?tab=fittings / isolation opens the material.
  const [giTabRequested, setGiTab] = useUrlTab<string>(["pipe", "drawing", "material"], "pipe", "gi");
  // GC's own tabs (?gc=...); old ?tab=lmc / civil / mdpe open the matching one.
  const [gcTabRequested, setGcTab] = useUrlTab<string>(["pipeline", "work", "fittings", "drawing"], "pipeline", "gc");
  const gcTab = requestedTab === "lmc" ? "pipeline" : requestedTab === "civil" ? "work" : requestedTab === "mdpe" ? "fittings" : !customerId && gcTabRequested === "drawing" ? "pipeline" : gcTabRequested;
  const giTab = requestedTab === "fittings" || requestedTab === "isolation" ? "material" : !customerId && giTabRequested === "drawing" ? "pipe" : giTabRequested;

  const projectOptions = projects.map(projectOption);

  const onSubmit = handleSubmit(async (values) => {
    setUploadError("");

    try {
      /**
       * Save orchestration (§9): one atomic customer+pipe-records call
       * (replacing the old create/update-then-loop-upsert 3-call sequence),
       * then a document-upload loop (file upload lifecycle genuinely stays
       * separate), then navigate. This is a 2-phase flow, down from 3.
       */
      const editedPipeRecords = values.lmcPipelineWork.pipeRecords.filter(
        (record) =>
          record.lengthMetres || record.layingDate || record.testingDate || record.purgingDate ||
          record.jointFittingDetails || (record.remarks && record.remarks !== "-") ||
          record.layingStatus !== "Not Started" || record.testingStatus !== "Not Started" || record.purgingStatus !== "Not Started",
      );

      const saved = await saveCustomer.mutateAsync({ values, pipeRecords: editedPipeRecords });

      const recordsWithNewEvidence = editedPipeRecords.filter((record) =>
        record.evidence.some((item) => item.file),
      );
      for (const record of recordsWithNewEvidence) {
        await customersApi.upsertLmcPipeRecord(saved.id, record);
      }

      const newDocuments = values.documents.filter((doc) => doc.id.startsWith("cust-evidence-"));
      for (const doc of newDocuments) {
        await createDocument.mutateAsync(doc);
      }

      // Stay on the same page and tab after saving. Edit: reload the saved customer into the form
      // (uploaded photos get their links). New: open the new customer's edit page on the same tab.
      if (isEdit) {
        const fresh = await customersApi.get(saved.id);
        queryClient.setQueryData(customerKey(saved.id), fresh);
        form.reset(fresh);
      } else {
        router.replace(`/customers/${saved.id}/edit${window.location.search}`);
      }
    } catch (error) {
      console.error("[CustomerForm] save failed", { customerId, error });
      setUploadError(error instanceof Error ? error.message : "Unable to save customer");
    }
  }, (invalid) => {
    // Never fail silently: say what is missing (the field may be on another tab).
    const first = (function find(node: unknown): string | undefined {
      if (!node || typeof node !== "object") return undefined;
      const message = (node as { message?: unknown }).message;
      if (typeof message === "string" && message) return message;
      for (const [key, child] of Object.entries(node)) {
        if (key === "ref") continue;
        const found = find(child);
        if (found) return found;
      }
      return undefined;
    })(invalid);
    setUploadError(first ? `Can't save yet: ${first}` : "Can't save yet: please check the highlighted fields");
  });

  // useWatch (not the form's `watch()` function) so the value is derived via
  // subscription rather than a non-memoizable function reference - defaultValues
  // is always the full CustomerFormValues shape, so the deep-partial inference
  // here is a typing artifact only.
  const values = useWatch({ control }) as CustomerFormValues;
  const hasRecord = Boolean(isEdit && customerId);
  const customGroups = Object.keys(customFieldGroups).sort();
  // One tab per job, in the order the work happens: GI (inside the house, the job card), GC (in the ground, the GC report), meter.
  const tabGroups: SideTabGroup[] = [
    {
      items: [
        { id: "customer", label: "Customer" },
        { id: "survey", label: "Survey" },
        { id: "gi", label: "GI" },
        { id: "gc", label: "GC" },
        { id: "commissioning", label: "Meter" },
        { id: "reports", label: "Reports" },
        { id: "images", label: "Photos" },
        ...(hasRecord ? [{ id: "notes", label: "Notes" }] : []),
        ...customGroups.map((group) => ({ id: `custom-${group}`, label: group })),
        ...(isEdit ? [{ id: "history", label: "History" }] : []),
      ],
    },
  ];
  // Tab names in capitals (as GI / GC), like the client's sheets.
  const formTabGroups: SideTabGroup[] = tabGroups.map((group) => ({ ...group, items: group.items.map((item) => ({ ...item, label: item.label.toUpperCase() })) }));

  useBreadcrumbLabel(customerId, values.customerConnection?.customerName);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={isEdit ? values.customerConnection?.customerName || "Edit Customer" : "Add Customer"}
        description={
          isEdit
            ? "Update connection, field work and meter details."
            : "Enter the customer's connection details; field sections can be filled in later."
        }
        actions={
          isEdit && customerId ? (
            <>
              {lock ? <LockToggle full type="customer" id={customerId} record={lock} /> : null}
              <Link
                href={`/customers/${customerId}/isometric`}
                className={buttonVariants({ variant: "outline", size: "default" })}
              >
                <CubeIcon /> Isometric Drawing
              </Link>
              <Link
                href={`/customers/${customerId}/gc-drawing`}
                className={buttonVariants({ variant: "outline", size: "default" })}
              >
                <HouseLineIcon /> GC Drawing
              </Link>
            </>
          ) : undefined
        }
      />
      {lock?.isLocked ? (
        <p className="flex items-center gap-2 rounded-card bg-warning-soft px-4 py-3 text-sm text-warning-foreground">
          <LockSimpleIcon size={16} weight="fill" />
          Locked{lock.lockedByName ? ` by ${lock.lockedByName}` : ""}: changes can&apos;t be saved until it is unlocked.
        </p>
      ) : null}
      <FormProvider {...form}>
        <form
          className="flex flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void onSubmit();
          }}
        >
          <Tabs value={formTab} onValueChange={(value) => value && setFormTab(String(value))} className="flex flex-col gap-3">
            <SideTabs groups={formTabGroups} active={formTab} onChange={setFormTab}>

              <TabsContent value="customer">
                <div className="space-y-5">
                <CustomerBasicSection
                  isEdit={isEdit}
                  defaultProjectId={defaultProjectId}
                  currentProjectName={values.projectName}
                  projectOptions={projectOptions}
                  plumbers={plumbers}
                  customerConnectionFields={customerConnectionFields}
                />
                </div>
              </TabsContent>

              <TabsContent value="survey">
                <CustomerSurveySection customerId={customerId} requiredFields={completion?.survey.requiredFields} />
              </TabsContent>

              <TabsContent value="gi">
                {/* GI's own tabs: the pipe (first), the drawing, the material. */}
                <Tabs value={giTab} onValueChange={(value) => value && setGiTab(String(value))} className="gap-4">
                  <ScrollableTabsList>
                    <TabsTrigger value="pipe">GI PIPE</TabsTrigger>
                    {customerId ? <TabsTrigger value="drawing">ISOMETRIC DRAWING</TabsTrigger> : null}
                    <TabsTrigger value="material">GI MATERIAL</TabsTrigger>
                  </ScrollableTabsList>
                  {customerId ? (
                    <TabsContent value="drawing">
                      <IsometricSection customer={{ ...values, id: customerId, createdDate: "", updatedDate: "" }} canEdit />
                    </TabsContent>
                  ) : null}
                  <TabsContent value="pipe">
                    <div className="space-y-5">
                      <CustomerFieldGroupSection
                        title="GI Pipe (metres)"
                        description='As on the job card. TOTAL GI PIPE 1/2" left blank prints TF to regulator + inlet + outlet.'
                        name="giMeasurements"
                        fields={GI_PIPE_FIELDS}
                        gridClassName="grid gap-4 md:grid-cols-3 xl:grid-cols-4"
                      />
                      <CustomerFieldGroupSection title="Common Riser" description="One riser feeding several houses." name="giMeasurements" fields={GI_RISER_FIELDS} />
                      <CustomerFieldGroupSection
                        title="GI Testing"
                        description="Testing date, then each reading's time and pressure."
                        name="giMeasurements"
                        fields={GI_TEST_FIELDS}
                        gridClassName="grid gap-4 md:grid-cols-2 md:[&>*:first-child]:col-span-2 md:[&>*:first-child]:max-w-[calc(50%-0.5rem)]"
                      />
                    </div>
                  </TabsContent>
                  <TabsContent value="material">
                    <GiMaterialSection fields={fittingAccessoryFields} />
                  </TabsContent>
                </Tabs>
              </TabsContent>

              <TabsContent value="gc">
                {/* GC's own tabs: the pipeline (first), the work, the fittings, the drawing. */}
                <Tabs value={gcTab} onValueChange={(value) => value && setGcTab(String(value))} className="gap-4">
                  <ScrollableTabsList>
                    <TabsTrigger value="pipeline">GC PIPELINE</TabsTrigger>
                    <TabsTrigger value="work">GC WORK</TabsTrigger>
                    <TabsTrigger value="fittings">GC FITTINGS</TabsTrigger>
                    {customerId ? <TabsTrigger value="drawing">GC DRAWING</TabsTrigger> : null}
                  </ScrollableTabsList>
                  <TabsContent value="pipeline">
                    <Controller
                      control={control}
                      name="lmcPipelineWork"
                      render={({ field }) => <GcPipelineForm values={field.value} onChange={field.onChange} customerId={customerId} />}
                    />
                  </TabsContent>
                  <TabsContent value="work">
                    <div className="space-y-5">
                      <CustomerFieldGroupSection
                        title="GC Work"
                        name="lmcPipelineWork"
                        fields={lmcPipelineFields}
                        pick={pickCivilFields}
                        merge={(value, next) => ({ ...value, ...next })}
                      />
                      <GcReportValues />
                    </div>
                  </TabsContent>
                  <TabsContent value="fittings">
                    <CustomerMdpeFittingsSection />
                  </TabsContent>
                  {customerId ? (
                    <TabsContent value="drawing">
                      <GcDrawingCard customer={{ ...values, id: customerId, createdDate: "", updatedDate: "" }} />
                    </TabsContent>
                  ) : null}
                </Tabs>
              </TabsContent>

              <TabsContent value="commissioning">
                <div className="space-y-5">
                  <CustomerFieldGroupSection
                    title="Meter"
                    name="commissioningConversion"
                    fields={commissioningConversionFields.filter((field) => !isConversionCheckField(String(field.key)))}
                    requiredFields={completion?.commissioning.requiredFields}
                  />
                  <CustomerFieldGroupSection
                    title="Conversion Checklist (JMR Sheet)"
                    description="Prints on the JMR Sheet's conversion checklist; a blank one prints 'Yes / No' to tick by hand. 7. Warning plate fixed comes from GI Material (a warning plate there = Yes)."
                    name="commissioningConversion"
                    fields={commissioningConversionFields.filter((field) => isConversionCheckField(String(field.key)))}
                  />
                </div>
              </TabsContent>



              {isEdit && customerId && (
                <TabsContent value="notes">
                  <CustomerNotesPanel customerId={customerId} />
                </TabsContent>
              )}

              <TabsContent value="images">
                <Controller
                  control={control}
                  name="documents"
                  render={({ field }) => (
                    <CustomerEvidencePanel
                      survey={values.survey}
                      lmcPipelineWork={values.lmcPipelineWork}
                      documents={field.value}
                      editable
                      onDocumentsChange={field.onChange}
                      customerId={customerId}
                    />
                  )}
                />
              </TabsContent>

              <TabsContent value="reports">
                <CustomerReportsPanel customerId={customerId} customer={customerId ? { ...values, id: customerId, createdDate: "", updatedDate: "" } : undefined} />
              </TabsContent>

              {Object.entries(customFieldGroups).map(([group, fields]) => (
                <TabsContent key={`content-custom-${group}`} value={`custom-${group}`}>
                  <CustomerFieldGroupSection
                    title={group}
                    name="customFields"
                    fields={customFieldsToFieldDefinitions(fields, { isAdmin })}
                    pick={(value) => (value ?? {}) as Record<string, string | boolean>}
                  />
                </TabsContent>
              ))}

              {isEdit && customerId ? (
                <TabsContent value="history">
                  <div className="space-y-5">
                    <CustomerComplaintsPanel customerId={customerId} />
                    <CustomerActivityPanel customerId={customerId} />
                  </div>
                </TabsContent>
              ) : null}
            </SideTabs>
          </Tabs>

          {uploadError ? <p className="mt-4 text-sm text-destructive">{uploadError}</p> : null}
          {saveCustomer.isError ? (
            <p className="mt-4 text-sm text-destructive">
              {saveCustomer.error instanceof Error ? saveCustomer.error.message : "Unable to save customer"}
            </p>
          ) : null}

          <StickyFormFooter
            start={
              isEdit && customerId ? (
              <DeleteImpactDialog
                open={deleteDialogOpen}
                onOpenChange={setDeleteDialogOpen}
                trigger={
                  <Button
                    type="button"
                    variant="outline"
                    className="gap-1.5 border-destructive/30 text-destructive hover:bg-destructive/5 hover:text-destructive"
                  >
                    <TrashIcon size={14} />
                    Delete
                  </Button>
                }
                entityTypeLabel="Customer"
                note="Goes to the Recycle Bin. You can restore it within 30 days."
                impact={adjustedImpact}
                isLoading={deleteImpact.isLoading}
                isError={deleteImpact.isError}
                onRetry={() => void deleteImpact.refetch()}
                isConfirming={deleteCustomer.isPending}
                onConfirm={async () => {
                  await deleteCustomer.mutateAsync({ id: customerId, choices: deleteChoices });
                  setDeleteDialogOpen(false);
                  router.push("/customers");
                }}
                isArchiving={archiveCustomer.isPending}
                onArchive={async () => {
                  await archiveCustomer.mutateAsync({ ...values, status: "Archived" });
                  setDeleteDialogOpen(false);
                  router.push(`/customers/${customerId}`);
                }}
              >
                <CustomerDeleteOptions
                  choices={deleteChoices}
                  onChange={setDeleteChoices}
                  impact={deleteImpact.data}
                  disabled={deleteCustomer.isPending}
                />
              </DeleteImpactDialog>
              ) : undefined
            }
          >
            <Link
              href={isEdit && customerId ? `/customers/${customerId}` : "/customers"}
              className={buttonVariants({ variant: "outline", size: "default" })}
            >
              Cancel
            </Link>
            <Button type="submit" disabled={saveCustomer.isPending}>
              {saveCustomer.isPending ? "Saving..." : isEdit ? "Save Changes" : "Save Customer"}
            </Button>
          </StickyFormFooter>
        </form>
      </FormProvider>
    </div>
  );
}

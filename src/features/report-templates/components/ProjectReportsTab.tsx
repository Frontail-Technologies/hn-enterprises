"use client";

import { useState } from "react";
import Link from "next/link";
import { FilePdfIcon, FileXlsIcon, FloppyDiskIcon, NotePencilIcon, PencilSimpleLineIcon, TrashIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { FormField } from "@/components/shared/FormField";
import { SectionCard } from "@/components/shared/SectionCard";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Project, ProjectReportSettings } from "@/features/projects/types/project.types";
import { useDeleteReportBatch, useReportBatches, useSaveReportSettings } from "../hooks/useReportBatches";
import { REPORT_SETTING_FIELDS } from "../layout/fields";
import type { ReportBatchRecord } from "../layout/resolve";
import type { ReportKind } from "../layout/types";
import { downloadGcSheet } from "../layout/gc-excel";
import { downloadGiSheet } from "../layout/gi-excel";
import { LayingSheetCard } from "@/features/mdpe/LayingSheetCard";
import { fetchBatchCustomers, getReportTemplateById, reportTemplates } from "../services/report-templates.service";
import { BatchReportDialog, BatchReportPreview, ImagePick } from "./BatchReport";

const KINDS: { kind: ReportKind; label: string }[] = [
  { kind: "jmr", label: "Customer Consent Form" },
  { kind: "job_card", label: "Piped Natural Gas (PNG) Job Card" },
  { kind: "conversion", label: "Joint Measurement Record (JMR) Sheet" },
  { kind: "testing", label: "Testing Report Medium Density Polyethylene (MDPE)" },
  { kind: "pre_commissioning", label: "Pre-Commissioning" },
  { kind: "gc_pe", label: "Ground Connection (GC)" },
  { kind: "gi_summary", label: "Galvanised Iron (GI) Summary Sheet" },
];

const GROUPS = [...new Set(REPORT_SETTING_FIELDS.map((field) => field.group))];

/** What this project's reports print: logos, RO, standard values, and which template each report uses. */
function ReportSettingsCard({ project }: { project: Project }) {
  const saved = project.reportSettings ?? {};
  const [values, setValues] = useState<Record<string, string>>(saved.values ?? {});
  const [logos, setLogos] = useState<NonNullable<ProjectReportSettings["logos"]>>(saved.logos ?? {});
  const [templates, setTemplates] = useState<Record<string, string>>(saved.templates ?? {});
  const save = useSaveReportSettings(project.id);

  return (
    <SectionCard
      title="Report settings"
      action={
        <Button type="button" size="sm" disabled={save.isPending} onClick={() => save.mutate({ values, logos, templates })}>
          <FloppyDiskIcon size={14} /> {save.isPending ? "Saving..." : "Save"}
        </Button>
      }
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Consultant logo (left)">
            <ImagePick maxSide={400} value={logos.consultant ?? ""} onChange={(url) => setLogos((current) => ({ ...current, consultant: url }))} />
          </FormField>
          <FormField label="Client logo (right)">
            <ImagePick maxSide={400} value={logos.client ?? ""} onChange={(url) => setLogos((current) => ({ ...current, client: url }))} />
          </FormField>
        </div>
        {GROUPS.map((group) => (
          <div key={group} className="space-y-3">
            <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{group}</p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {REPORT_SETTING_FIELDS.filter((field) => field.group === group).map((field) => (
                <FormField key={field.key} label={field.label}>
                  <Input className="h-9" value={values[field.key] ?? ""} placeholder={field.placeholder} onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))} />
                </FormField>
              ))}
            </div>
          </div>
        ))}
        <div className="space-y-3">
          <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Templates</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {KINDS.map(({ kind, label }) => {
              const options = reportTemplates.filter((template) => template.kind === kind);
              return (
                <FormField key={kind} label={label}>
                  <Select value={templates[kind] ?? options[0]?.id} onValueChange={(value) => value && setTemplates((current) => ({ ...current, [kind]: String(value) }))}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {options.map((template) => (
                        <SelectItem key={template.id} value={template.id}>
                          {template.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              );
            })}
          </div>
        </div>
      </div>
    </SectionCard>
  );
}

/**
 * Reports made for groups of the project's customers (lane / section / area). With `customerId`,
 * only the ones that customer is in (the customer page's Reports tab).
 */
export function GroupReportsCard({ project, customerId, title = "Group reports" }: { project: Project; customerId?: string; title?: string }) {
  const { data: all = [], isLoading } = useReportBatches(project.id);
  const batches = customerId ? all.filter((batch) => batch.customerIds.includes(customerId)) : all;
  const remove = useDeleteReportBatch(project.id);
  const [open, setOpen] = useState<ReportBatchRecord | null>(null);
  const [editing, setEditing] = useState<ReportBatchRecord | null>(null);
  const [deleting, setDeleting] = useState<ReportBatchRecord | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  /** The client's "GC & Laying details" sheet for the report's customers. */
  const exportGi = async (batch: ReportBatchRecord) => {
    setExporting(batch.id);
    try {
      const customers = await fetchBatchCustomers(batch.customerIds);
      const sheetNo = typeof batch.inputs?.sheetNo === "string" && batch.inputs.sheetNo ? batch.inputs.sheetNo : "01";
      await downloadGiSheet({ sheetNo, customers, project, fileName: `GI-summary-${sheetNo}-${batch.name}`.replace(/[^\w.-]+/g, "_") + ".xlsx" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make the GI sheet");
    } finally {
      setExporting(null);
    }
  };
  const exportGc = async (batch: ReportBatchRecord) => {
    setExporting(batch.id);
    try {
      const customers = await fetchBatchCustomers(batch.customerIds);
      const reportNo = typeof batch.inputs?.reportNo === "string" && batch.inputs.reportNo ? batch.inputs.reportNo : batch.name;
      await downloadGcSheet({ reportNo, lane: batch.name, customers, project, fileName: `${reportNo}`.replace(/[^\w.-]+/g, "_") + ".xlsx" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make the GC sheet");
    } finally {
      setExporting(null);
    }
  };

  return (
    <SectionCard title={title}>
      <p className="mb-3 text-xs text-muted-foreground">
        Testing Report MDPE, Pre-Commissioning, Ground Connection (GC) and the Galvanised Iron (GI) Summary Sheet cover several customers. Tick them in the Customers list and use &quot;Make report&quot;.
        {customerId ? " A GC report's lane sketch is edited with \"Edit sketch\"." : ""}
      </p>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : batches.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{customerId ? "This customer is not in any group report yet." : "No group reports yet."}</p>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
          {batches.map((batch) => (
            <div key={batch.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              <FilePdfIcon size={20} className="shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{batch.name}</p>
                <p className="text-xs text-muted-foreground">
                  {getReportTemplateById(batch.templateId)?.title ?? batch.templateId} · {batch.customerIds.length} customers ·{" "}
                  {new Date(batch.createdAt).toLocaleDateString("en-IN")}
                  {batch.createdByName ? ` · ${batch.createdByName}` : ""}
                </p>
              </div>
              {batch.kind === "gc_pe" ? (
                <Link href={`/projects/${project.id}/reports/${batch.id}/sketch`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  <PencilSimpleLineIcon size={14} /> Edit sketch
                </Link>
              ) : null}
              {batch.kind === "gc_pe" ? (
                <Button type="button" size="sm" variant="outline" disabled={exporting === batch.id} onClick={() => void exportGc(batch)}>
                  <FileXlsIcon size={14} /> {exporting === batch.id ? "Preparing..." : "GC sheet (Excel)"}
                </Button>
              ) : null}
              {batch.kind === "gi_summary" ? (
                <Button type="button" size="sm" variant="outline" disabled={exporting === batch.id} onClick={() => void exportGi(batch)}>
                  <FileXlsIcon size={14} /> {exporting === batch.id ? "Preparing..." : "Excel"}
                </Button>
              ) : null}
              <Button type="button" size="sm" onClick={() => setOpen(batch)}>
                Open PDF
              </Button>
              <Button type="button" size="icon-sm" variant="ghost" aria-label={`Edit ${batch.name}`} onClick={() => setEditing(batch)}>
                <NotePencilIcon size={15} />
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={`Delete ${batch.name}`}
                disabled={remove.isPending}
                onClick={() => setDeleting(batch)}
              >
                <TrashIcon size={15} className="text-destructive" />
              </Button>
            </div>
          ))}
        </div>
      )}
      <BatchReportPreview batch={open} onClose={() => setOpen(null)} />
      <AlertDialog open={Boolean(deleting)} onOpenChange={(next) => !next && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &quot;{deleting?.name}&quot;?</AlertDialogTitle>
            <AlertDialogDescription>Only the report is deleted; its customers are not changed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleting) remove.mutate(deleting.id);
                setDeleting(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {editing ? (
        <BatchReportDialog
          key={editing.id}
          open
          onOpenChange={(next) => !next && setEditing(null)}
          projectId={project.id}
          customerIds={editing.customerIds}
          batch={editing}
          onSaved={(saved) => setOpen(saved)}
        />
      ) : null}
    </SectionCard>
  );
}

/** Project → Reports tab. */
export function ProjectReportsTab({ project }: { project: Project }) {
  return (
    <div className="space-y-5">
      <GroupReportsCard project={project} />
      <LayingSheetCard project={project} />
      <ReportSettingsCard key={JSON.stringify(project.reportSettings ?? {})} project={project} />
    </div>
  );
}

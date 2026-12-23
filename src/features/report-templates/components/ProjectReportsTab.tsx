"use client";

import { useState } from "react";
import { FilePdfIcon, FloppyDiskIcon, NotePencilIcon, TrashIcon } from "@phosphor-icons/react";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Project, ProjectReportSettings } from "@/features/projects/types/project.types";
import { useDeleteReportBatch, useReportBatches, useSaveReportSettings } from "../hooks/useReportBatches";
import { PBG_DEFAULTS } from "../layout/builtin";
import { REPORT_SETTING_FIELDS } from "../layout/fields";
import { ContractCard } from "@/features/client-billing/ContractCards";
import type { ReportBatchRecord } from "../layout/resolve";
import type { ReportKind } from "../layout/types";
import { getReportTemplateById, reportTemplates } from "../services/report-templates.service";
import { BatchReportDialog, BatchReportPreview, ImagePick } from "./BatchReport";

const KINDS: { kind: ReportKind; label: string }[] = [
  { kind: "jmr", label: "Customer Consent Form" },
  { kind: "job_card", label: "Job Card" },
  { kind: "conversion", label: "JMR Sheet" },
  { kind: "testing", label: "Testing Report MDPE" },
  { kind: "pre_commissioning", label: "Pre-Commissioning" },
  { kind: "gc_pe", label: "Ground Connection (GC)" },
  { kind: "gi_summary", label: "GI Summary Sheet" },
];

/**
 * Grey hint in an empty setting: what the reports print when it is left blank ("Blank prints: MECON"),
 * else an example ("e.g. 01.06.2026"), so it doesn't look like a saved value.
 */
function settingPlaceholder(key: string, example?: string) {
  const printed = PBG_DEFAULTS[`settings.${key}`];
  if (printed) return `Blank prints: ${printed}`;
  return example ? `e.g. ${example}` : "";
}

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
                  <Input
                    className="h-9 placeholder:text-muted-foreground/45 placeholder:italic"
                    value={values[field.key] ?? ""}
                    placeholder={settingPlaceholder(field.key, field.placeholder)}
                    onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))} />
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
  // GC and GI are customer reports now (Customer → Reports); old group ones of those kinds are not listed.
  const groupOnly = all.filter((batch) => batch.kind !== "gc_pe" && batch.kind !== "gi_summary" && batch.kind !== "gc_drawing");
  const batches = customerId ? groupOnly.filter((batch) => batch.customerIds.includes(customerId)) : groupOnly;
  const remove = useDeleteReportBatch(project.id);
  const [open, setOpen] = useState<ReportBatchRecord | null>(null);
  const [editing, setEditing] = useState<ReportBatchRecord | null>(null);
  const [deleting, setDeleting] = useState<ReportBatchRecord | null>(null);

  // Only shown when there is a group report (Testing Report MDPE / Pre-Commissioning) to list.
  if (isLoading || batches.length === 0) return null;

  return (
    <SectionCard title={title}>
      <p className="mb-3 text-xs text-muted-foreground">
        Testing Report MDPE and Pre-Commissioning cover several customers. Tick them in the Customers list and use &quot;Make report&quot;.
      </p>
      {(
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
      <ReportSettingsCard key={JSON.stringify(project.reportSettings ?? {})} project={project} />
      <ContractCard projectId={project.id} />
    </div>
  );
}

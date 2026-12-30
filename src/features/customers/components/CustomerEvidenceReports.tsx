"use client";

import { PdfFrame } from "@/features/report-templates/components/pdf/PdfFrame";
import { GroupReportsCard } from "@/features/report-templates/components/ProjectReportsTab";
import { BatchReportDialog, BatchReportPreview } from "@/features/report-templates/components/BatchReport";
import type { ReportBatchRecord } from "@/features/report-templates/layout/resolve";
import { downloadGcSheet } from "@/features/report-templates/layout/gc-excel";
import { useReportBatches } from "@/features/report-templates/hooks/useReportBatches";
import type { LaneSketch } from "@/features/report-templates/lane-sketch/lane-sketch";
import { downloadGiSheet } from "@/features/report-templates/layout/gi-excel";
import { toast } from "sonner";
import { useProjectQuery } from "@/features/projects/hooks/useProjects";
import { useState } from "react";
import { PDFDownloadLink } from "@react-pdf/renderer";
import {
  DownloadSimpleIcon,
  EyeIcon,
  FilePdfIcon,
  FileXlsIcon,
  TrashIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { SearchableSelect } from "@/components/shared/SearchableSelect";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker } from "@/components/shared/DatePicker";
import { ActionTooltip } from "@/components/shared/ActionTooltip";
import { FormField } from "@/components/shared/FormField";
import { SectionCard } from "@/components/shared/SectionCard";
import { StatusBadge } from "@/components/shared/StatusBadge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { resolveFileUrl } from "@/lib/upload";
import { useDeleteCustomerDocument } from "../queries/useCustomerDocuments";
import {
  ImageUploadPreview,
  type ImagePreviewItem,
} from "@/components/shared/ImageUploadPreview";
import {
  batchReportTemplates,
  customerReportTemplates,
  gcDrawingOf,
  resolveReportTemplateDataFromCustomer,
} from "@/features/report-templates/services/report-templates.service";
import { useQuery } from "@tanstack/react-query";
import { projectsApi } from "@/features/projects/services/projects.service";
import type {
  ReportTemplateDefinition,
  ReportTemplateId,
} from "@/features/report-templates/types/report-template.types";
import { ReportPdfDocument } from "@/features/report-templates/components/pdf/ReportPdfDocument";
import type {
  Customer,
  CustomerDocument,
  CustomerSurvey,
  LmcPipelineWork,
} from "../types/customer.types";

export function CustomerEvidencePanel({
  survey,
  lmcPipelineWork,
  documents,
  editable = false,
  onDocumentsChange,
  customerId,
}: {
  survey?: CustomerSurvey;
  lmcPipelineWork: LmcPipelineWork;
  documents: CustomerDocument[];
  editable?: boolean;
  onDocumentsChange?: (documents: CustomerDocument[]) => void;
  customerId?: string;
}) {
  const [uploadOpen, setUploadOpen] = useState(false);
  const deleteDocumentMutation = useDeleteCustomerDocument(customerId ?? "");
  const handleDeleteDocument = customerId
    ? (documentId: string) => {
        // Evidence staged via "Save Evidence" but not yet persisted (see CustomerForm.tsx's
        // onSubmit, which checks this same prefix) has no backend row to delete - calling the
        // real DELETE endpoint for it 404s. Just drop it from local form state instead.
        if (documentId.startsWith("cust-evidence-")) {
          onDocumentsChange?.(documents.filter((doc) => doc.id !== documentId));
          return;
        }

        deleteDocumentMutation.mutate(documentId, {
          // `documents` here is React Hook Form field state (see CustomerForm.tsx), not
          // the live query cache - invalidating the query alone doesn't remove the item
          // from this already-rendered form state, so it stays visible until a reload.
          onSuccess: () => onDocumentsChange?.(documents.filter((doc) => doc.id !== documentId)),
        });
      }
    : undefined;

  const surveyPhotos = (survey?.evidence ?? []).map((photo) => ({
    id: photo.id,
    title: photo.label,
    caption: photo.caption,
    fileName: photo.fileName,
    fileUrl: photo.fileUrl,
    previewUrl: photo.previewUrl,
    status: survey?.approvalStatus ?? "Submitted",
    uploadedOn: survey?.surveyDate ?? "",
  }));

  const lmcEvidence = [
    ...lmcPipelineWork.pipeRecords.flatMap((pipe) =>
      pipe.evidence.map((file) => ({
        id: file.id,
        title: `${pipe.pipeSize} Evidence`,
        caption: pipe.remarks || pipe.jointFittingDetails || "Pipe evidence",
        fileName: file.fileName,
        fileUrl: file.fileUrl,
        previewUrl: file.previewUrl,
        status: pipe.purgingStatus,
        uploadedOn: pipe.purgingDate || pipe.testingDate || pipe.layingDate,
      })),
    ),
    ...documents
      .filter((document) => document.category === "LMC / Site Evidence")
      .map(documentToEvidence),
  ];

  const meterPhotos = documents
    .filter((document) => document.category === "Meter Photo")
    .map(documentToEvidence);

  const customerPhotos = documents
    .filter((document) => document.category === "Customer Photo")
    .map(documentToEvidence);

  const giEvidence = documents
    .filter((document) => document.category === "GI Evidence")
    .map(documentToEvidence);

  const gcEvidence = documents
    .filter((document) => document.category === "GC Evidence")
    .map(documentToEvidence);

  const paymentReceipts = documents
    .filter((document) => document.category === "Payment Receipt")
    .map(documentToEvidence);

  const otherPhotos = documents
    .filter((document) => document.category === "Other")
    .map(documentToEvidence);

  const pdfDocuments = documents
    .filter((document) => !isImageFile(document.fileName))
    .map(documentToEvidence);

  return (
    <div className="space-y-3">
      {editable && onDocumentsChange ? (
        <CustomerEvidenceUpload
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          documents={documents}
          onDocumentsChange={onDocumentsChange}
          customerId={customerId}
        />
      ) : null}
      <MediaSection
        title="Survey Photos"
        items={surveyPhotos}
        onDelete={handleDeleteDocument}
      />
      <MediaSection
        title="LMC Evidence"
        items={lmcEvidence}
        onDelete={handleDeleteDocument}
      />
      <MediaSection
        title="GI Evidence"
        items={giEvidence}
        onDelete={handleDeleteDocument}
      />
      <MediaSection
        title="GC Evidence"
        items={gcEvidence}
        onDelete={handleDeleteDocument}
      />
      <MediaSection
        title="Meter Photo"
        items={meterPhotos}
        onDelete={handleDeleteDocument}
      />
      <MediaSection
        title="Customer Photos"
        items={customerPhotos}
        onDelete={handleDeleteDocument}
      />
      <MediaSection
        title="Payment Receipts"
        items={paymentReceipts}
        onDelete={handleDeleteDocument}
      />
      <MediaSection
        title="Other Photos"
        items={otherPhotos}
        onDelete={handleDeleteDocument}
      />
      <UploadedPdfSection
        items={pdfDocuments}
        onDelete={handleDeleteDocument}
      />
    </div>
  );
}

import { useCustomerFieldOptions } from "../hooks/useCustomerFieldOptions";
import { FileTypeIcon } from "@/components/shared/FileTypeIcon";

function CustomerEvidenceUpload({
  open,
  onOpenChange,
  documents,
  onDocumentsChange,
  customerId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documents: CustomerDocument[];
  onDocumentsChange: (documents: CustomerDocument[]) => void;
  customerId?: string;
}) {
  const [category, setCategory] = useState<string>("LMC / Site Evidence");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [evidenceDate, setEvidenceDate] = useState("");
  const [images, setImages] = useState<ImagePreviewItem[]>([]);
  const [remarks, setRemarks] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const { documentCategories: customerEvidenceCategories } = useCustomerFieldOptions();

  const resetForm = () => {
    setCategory("LMC / Site Evidence");
    setReferenceNumber("");
    setEvidenceDate("");
    setImages([]);
    setRemarks("");
    setSaveError("");
  };

  const saveEvidence = async () => {
    if (!images.length) return;
    setSaveError("");
    setIsSaving(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const newDocuments: CustomerDocument[] = images.map((image, index) => ({
        id: `cust-evidence-${Date.now()}-${index}`,
        type: category,
        referenceNumber,
        category,
        issueDate: evidenceDate,
        expiryDate: "",
        amount: "",
        fileName: image.fileName,
        fileUrl: image.fileUrl,
        file: image.file,
        previewUrl: image.previewUrl,
        remarks,
        uploadedOn: evidenceDate || today,
        uploadedBy: "Demo Admin",
        status: "Submitted",
      }));

      onDocumentsChange([...documents, ...newDocuments]);
      resetForm();
      onOpenChange(false);
    } catch {
      setSaveError(
        "Some files failed to upload. Please retry or remove them before saving.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SectionCard
      title="Upload Evidence"
      action={
        <Button type="button" size="sm" onClick={() => onOpenChange(true)}>
          <UploadSimpleIcon size={15} />
          Upload Evidence
        </Button>
      }
      className="p-3"
    >
      <p className="text-sm text-muted-foreground">
        Add customer photos, site evidence, meter photos, receipts, or
        supporting files.
      </p>

      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="border-b border-border/70 px-5 py-4">
            <DialogTitle>Upload Evidence</DialogTitle>
            <DialogDescription>
              Select a category, attach photos, and add a reference/date if
              needed.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <FormField label="Category">
              <SearchableSelect
                value={category}
                options={customerEvidenceCategories.map((c) => ({
                  value: c,
                  label: c,
                }))}
                placeholder="Select category"
                onValueChange={(value) => setCategory(value ?? "Other")}
              />
            </FormField>
            <FormField label="Report / Reference No.">
              <Input
                value={referenceNumber}
                onChange={(event) => setReferenceNumber(event.target.value)}
                placeholder="Optional"
              />
            </FormField>
            <FormField label="Evidence Date">
              <DatePicker
                value={evidenceDate}
                onChange={setEvidenceDate}
                className="w-full"
              />
            </FormField>
            <FormField label="Photos">
              <ImageUploadPreview
                images={images}
                onChange={setImages}
                module="customers"
                recordId={customerId}
              />
            </FormField>
            <FormField label="Remarks">
              <Textarea
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
                rows={3}
                placeholder="Optional notes"
              />
            </FormField>
            {saveError ? (
              <p className="text-xs text-destructive">{saveError}</p>
            ) : null}
          </div>
          <DialogFooter className="border-t border-border/70 px-5 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void saveEvidence()}
              disabled={!images.length || isSaving}
            >
              {isSaving ? "Saving..." : "Save Evidence"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}

export function CustomerReportsPanel({
  customerId,
  customer,
}: {
  customerId?: string;
  customer?: Customer;
}) {
  const [activeTemplate, setActiveTemplate] =
    useState<ReportTemplateDefinition | null>(null);
  const reports = customerReportTemplates.map((template) => ({
    ...template,
    reportNo: getCustomerReportNo(template.id, customer),
    status: getCustomerReportStatus(template.id, customer),
  }));

  return (
    <>
      <SectionCard title="Generated Reports">
      <p className="mb-3 text-xs text-muted-foreground">
        Testing Report and Pre-Commissioning cover a group of customers: make one for this customer below, or tick many in the Customers list and
        use &quot;Make report&quot;. Those made are listed under the group reports.
      </p>
      {!customerId ? (
        <p className="text-sm text-muted-foreground">
          Save the customer first to generate reports from templates.
        </p>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-sm border border-border/70 bg-background">
          {reports.map((template) => (
            <div
              key={template.id}
              className="grid gap-3 px-3 py-3 md:grid-cols-[1fr_150px_130px_auto] md:items-center"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-primary">
                  <FilePdfIcon size={20} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {template.title}
                  </p>
                  <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                    {template.description}
                  </p>
                </div>
              </div>
              <div className="text-xs">
                <span className="text-muted-foreground">Report No.: </span>
                <span className="font-medium text-foreground">
                  {template.reportNo}
                </span>
              </div>
              <StatusBadge status={template.status} />
              <div className="flex flex-wrap gap-2 md:justify-end">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setActiveTemplate(template)}
                >
                  Generate
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {customerId && customer?.projectId ? <CustomerGroupReportRows customer={customer} /> : null}

      {customer ? (
        <CustomerReportPreviewSheet
          template={activeTemplate}
          customer={customer}
          onClose={() => setActiveTemplate(null)}
        />
      ) : null}
      </SectionCard>
      {customer?.projectId ? <CustomerGroupReports projectId={customer.projectId} customerId={customer.id} /> : null}
    </>
  );
}

/**
 * Testing Report MDPE and Pre-Commissioning cover a group of customers; from here they are made for
 * this customer alone (a group report of one). Ones already made are listed under "Group reports".
 */
function CustomerGroupReportRows({ customer }: { customer: Customer }) {
  const [making, setMaking] = useState<string | null>(null);
  const [made, setMade] = useState<ReportBatchRecord | null>(null);
  const groupTemplates = batchReportTemplates.filter((template) => template.kind === "testing" || template.kind === "pre_commissioning");
  return (
    <>
      <div className="mt-2 divide-y divide-border overflow-hidden rounded-sm border border-border/70 bg-background">
        {groupTemplates.map((template) => (
          <div key={template.id} className="grid gap-3 px-3 py-3 md:grid-cols-[1fr_auto] md:items-center">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-primary">
                <FilePdfIcon size={20} />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{template.title}</p>
                <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">Group report: make it for this customer here, or for many from the Customers list.</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 md:justify-end">
              <Button type="button" size="sm" onClick={() => setMaking(template.id)}>
                Make for this customer
              </Button>
            </div>
          </div>
        ))}
      </div>
      {making ? (
        <BatchReportDialog open onOpenChange={(open) => !open && setMaking(null)} projectId={customer.projectId} customerIds={[customer.id]} templateId={making} onSaved={setMade} />
      ) : null}
      <BatchReportPreview batch={made} onClose={() => setMade(null)} />
    </>
  );
}

/** The group reports (GC, testing, pre-commissioning) this customer is part of, with their actions. */
function CustomerGroupReports({ projectId, customerId }: { projectId: string; customerId: string }) {
  const { data: project } = useProjectQuery(projectId);
  if (!project) return null;
  return <GroupReportsCard project={project} customerId={customerId} title="Group reports with this customer" />;
}
function CustomerReportPreviewSheet({
  template,
  customer,
  onClose,
}: {
  template: ReportTemplateDefinition | null;
  customer: Customer;
  onClose: () => void;
}) {
  const open = Boolean(template);

  if (!template) {
    return null;
  }

  return <CustomerReportPreview template={template} customer={customer} open={open} onClose={onClose} />;
}

/** The report filled with the customer's data and their project's logos, RO and standard values. */
function CustomerReportPreview({
  template,
  customer,
  open,
  onClose,
}: {
  template: ReportTemplateDefinition;
  customer: Customer;
  open: boolean;
  onClose: () => void;
}) {
  const { data: project } = useQuery({
    queryKey: ["projects", customer.projectId, "for-report"],
    queryFn: () => projectsApi.get(customer.projectId),
    enabled: Boolean(customer.projectId),
  });
  const { data: batches } = useReportBatches(customer.projectId);
  const gcDrawing = gcDrawingOf(batches, customer.id)?.inputs?.laneSketch as LaneSketch | undefined;
  const data = resolveReportTemplateDataFromCustomer(template.id, customer, project, { gcDrawing });
  const document = <ReportPdfDocument templateId={template.id} data={data} />;
  const [exporting, setExporting] = useState(false);
  const connection = customer.customerConnection;
  const fileBase = (connection.trBpNo || customer.id).replace(/[^\w.-]+/g, "_");
  /** The GC / GI report as the client's Excel sheet, for this customer. */
  const exportExcel = async () => {
    setExporting(true);
    try {
      if (template.kind === "gc_pe") {
        const reportNo = connection.reportNoGc || connection.reportNoGi || connection.trBpNo;
        await downloadGcSheet({ reportNo, lane: customer.siteArea || connection.fullAddress.split(",")[0] || "", customers: [customer], project, fileName: `GC-${fileBase}.xlsx` });
      } else {
        await downloadGiSheet({ sheetNo: "01", customers: [customer], project, fileName: `GI-summary-${fileBase}.xlsx` });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make the Excel sheet");
    } finally {
      setExporting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <SheetContent className="!w-[min(76rem,calc(100vw-1rem))] !max-w-none gap-0 border-l-0 shadow-none">
        <SheetHeader className="border-b border-border/70 px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pr-8">
            <div>
              <SheetTitle>{template.title}</SheetTitle>
              <SheetDescription>
                Preview generated from current data for{" "}
                {customer.customerConnection.customerName}.
              </SheetDescription>
            </div>
            {template.kind === "gc_pe" || template.kind === "gi_summary" ? (
              <Button type="button" variant="outline" disabled={exporting} onClick={() => void exportExcel()}>
                <FileXlsIcon size={15} /> {exporting ? "Preparing..." : "Excel"}
              </Button>
            ) : null}
            <PDFDownloadLink
              document={document}
              fileName={`${template.id}-${customer.customerConnection.trBpNo || customer.id}.pdf`}
              className="app-primary-action inline-flex h-9 items-center gap-2 rounded-sm bg-primary px-3 text-sm font-medium text-white"
            >
              {({ loading }) => (
                <>
                  <DownloadSimpleIcon size={15} />
                  {loading ? "Preparing..." : "Download PDF"}
                </>
              )}
            </PDFDownloadLink>
          </div>
        </SheetHeader>
        <div className="flex-1 bg-muted/40 p-4">
          <div className="h-full min-h-[620px] overflow-hidden rounded-sm border border-border bg-background">
            <PdfFrame document={document} signature={JSON.stringify([template.id, data])} />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

type EvidenceItem = {
  id: string;
  title: string;
  caption: string;
  fileName: string;
  fileUrl?: string;
  previewUrl?: string;
  documentId?: string;
  status: string;
  uploadedOn: string;
};

function MediaSection({
  title,
  items,
  onDelete,
}: {
  title: string;
  items: EvidenceItem[];
  onDelete?: (documentId: string) => void;
}) {
  const uploadedOn = items.find((item) => item.uploadedOn)?.uploadedOn;
  const [previewItem, setPreviewItem] = useState<EvidenceItem | null>(null);

  return (
    <SectionCard title={`${title} (${items.length})`} className="p-3">
      {!items.length ? (
        <p className="text-sm text-muted-foreground">No files uploaded.</p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {items.map((item) => {
              const href = resolveFileUrl(item.fileUrl);
              // Fall back to the local blob preview when the real upload hasn't happened yet
              // (e.g. evidence staged in the form but not persisted until "Save Changes") -
              // mirrors the same fallback ImageUploadPreview uses for its own thumbnails.
              const thumbSrc = href || item.previewUrl;
              const isImage = thumbSrc && isImageFile(item.fileName);
              return (
                <div key={item.id} className="relative">
                  <button
                    type="button"
                    onClick={isImage ? () => setPreviewItem(item) : undefined}
                    disabled={!isImage}
                    className={cn(
                      "flex h-24 w-32 items-center justify-center overflow-hidden rounded-sm border border-border bg-muted/25 text-primary",
                      isImage && "cursor-pointer",
                    )}
                    title={item.fileName}
                  >
                    {isImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumbSrc}
                        alt={item.fileName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <FileTypeIcon name={item.fileName} size={40} />
                    )}
                  </button>
                  {item.documentId && onDelete ? (
                    <ActionTooltip label="Delete">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onDelete(item.documentId!);
                        }}
                        aria-label={`Delete ${item.fileName}`}
                        className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-background/90 text-destructive shadow-sm hover:bg-destructive hover:text-destructive-foreground"
                      >
                        <TrashIcon size={13} />
                      </button>
                    </ActionTooltip>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Uploaded on {formatDisplayDate(uploadedOn)}
            </p>
            <StatusBadge status="Uploaded" />
          </div>
        </div>
      )}

      <Dialog
        open={Boolean(previewItem)}
        onOpenChange={(open) => !open && setPreviewItem(null)}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogTitle className="truncate">
            {previewItem?.fileName}
          </DialogTitle>
          {previewItem ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={resolveFileUrl(previewItem.fileUrl) || previewItem.previewUrl}
              alt={previewItem.fileName}
              className="max-h-[70vh] w-full rounded-md object-contain"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </SectionCard>
  );
}

function UploadedPdfSection({
  items,
  onDelete,
}: {
  items: EvidenceItem[];
  onDelete?: (documentId: string) => void;
}) {
  return (
    <SectionCard title={`Uploaded PDFs (${items.length})`}>
      {!items.length ? (
        <p className="text-sm text-muted-foreground">No PDFs uploaded.</p>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-sm border border-border/70 bg-background">
          {items.map((item) => {
            const href = resolveFileUrl(item.fileUrl);
            return (
              <div key={item.id} className="flex items-center gap-3 px-3 py-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-primary">
                  <FilePdfIcon size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {item.title}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {item.fileName}
                  </p>
                </div>
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  {formatDisplayDate(item.uploadedOn)}
                </span>
                <StatusBadge status={item.status} />
                <div className="flex items-center gap-1">
                  <ActionTooltip label="Preview">
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "icon-sm" }),
                        !href && "pointer-events-none opacity-50",
                      )}
                      aria-label={`Preview ${item.title}`}
                    >
                      <EyeIcon size={15} />
                    </a>
                  </ActionTooltip>
                  <ActionTooltip label="Download">
                    <a
                      href={href}
                      download={item.fileName}
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "icon-sm" }),
                        !href && "pointer-events-none opacity-50",
                      )}
                      aria-label={`Download ${item.title}`}
                    >
                      <DownloadSimpleIcon size={15} />
                    </a>
                  </ActionTooltip>
                  {item.documentId && onDelete ? (
                    <ActionTooltip label="Delete">
                      <button
                        type="button"
                        onClick={() => onDelete(item.documentId!)}
                        aria-label={`Delete ${item.title}`}
                        className={buttonVariants({
                          variant: "ghost",
                          size: "icon-sm",
                          className: "text-destructive hover:text-destructive",
                        })}
                      >
                        <TrashIcon size={15} />
                      </button>
                    </ActionTooltip>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}

function documentToEvidence(document: CustomerDocument): EvidenceItem {
  return {
    id: document.id,
    title: document.type || document.category,
    caption: document.remarks || `Uploaded on ${document.uploadedOn || "-"}`,
    fileName: document.fileName,
    fileUrl: document.fileUrl,
    previewUrl: document.previewUrl,
    documentId: document.id,
    status: document.status,
    uploadedOn: document.uploadedOn || document.issueDate,
  };
}

/** Report no. printed on each customer report. */
function getCustomerReportNo(templateId: ReportTemplateId, customer?: Customer) {
  if (!customer) return "-";
  const connection = customer.customerConnection;
  if (templateId === "gc-report") return connection.reportNoGc || connection.reportNoGi || "-";
  if (templateId === "jmr-customer-consent" || templateId === "conversion-report" || templateId === "png-connection-job-card") {
    return connection.reportNoConversion || connection.reportNoGi || "-";
  }
  return connection.reportNoGi || "-";
}

function getCustomerReportStatus(templateId: ReportTemplateId, customer?: Customer) {
  if (!customer) return "Pending";
  const billing = customer.billingCompletion;
  if (templateId === "jmr-customer-consent") return billing.jmrDone ? "Completed" : "Pending";
  if (templateId === "conversion-report") return billing.conversionBillDone || customer.commissioningConversion.conversionDate ? "Completed" : "Pending";
  if (templateId === "png-connection-job-card") return customer.isometricDrawing?.steps.length && !customer.isometricDrawing.hidden ? "Completed" : "Pending";
  return "Pending";
}

function isImageFile(fileName: string) {
  return /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(fileName);
}

function formatDisplayDate(value?: string) {
  if (!value) return "-";
  const [date] = value.split(" ");
  const [year, month, day] = date.split("-");
  if (!year || !month || !day) return value;
  return `${day}-${month}-${year}`;
}

"use client";

import { PdfFrame } from "@/features/report-templates/components/pdf/PdfFrame";
import { useEffect, useRef, useState } from "react";
import { PDFDownloadLink } from "@react-pdf/renderer";
import Link from "next/link";
import { DownloadSimpleIcon, ImageIcon, PencilSimpleLineIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { DatePicker } from "@/components/shared/DatePicker";
import { FormField } from "@/components/shared/FormField";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { customersApi } from "@/features/customers/api/customers.api";
import { resolveFileUrl } from "@/lib/upload";
import { useSaveReportBatch } from "../hooks/useReportBatches";
import type { PressureReading, ReportBatchRecord } from "../layout/resolve";
import type { ReportInput } from "../layout/types";
import { batchReportTemplates, getReportTemplateById, resolveBatchData } from "../services/report-templates.service";
import { LayoutPdfDocument } from "./pdf/LayoutPdf";

type Inputs = Record<string, unknown>;

/** Readings typed for a pressure chart, with "fill hourly" for a long hold. */
function ReadingsEditor({ value, onChange }: { value: PressureReading[]; onChange: (next: PressureReading[]) => void }) {
  const [start, setStart] = useState({ date: "", time: "", reading: "", count: "25" });
  const set = (index: number, patch: Partial<PressureReading>) => onChange(value.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  // Hourly rows from a start date/time: e.g. 25 readings over a 24 hour hold.
  function fillHourly() {
    const [hours, minutes] = start.time.split(":").map(Number);
    if (!start.date || Number.isNaN(hours)) {
      toast.error("Pick the first reading's date and time");
      return;
    }
    const first = new Date(`${start.date}T${String(hours).padStart(2, "0")}:${String(minutes || 0).padStart(2, "0")}:00`);
    const count = Math.min(Math.max(Number(start.count) || 25, 1), 60);
    onChange(
      Array.from({ length: count }, (_, index) => {
        const at = new Date(first.getTime() + index * 3600_000);
        const date = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
        const time = at.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }).toUpperCase();
        return { date, time, reading: start.reading };
      }),
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-2 rounded-lg bg-muted/50 p-3 sm:grid-cols-[1fr_110px_1fr_70px_auto] sm:items-end">
        <FormField label="First reading date">
          <DatePicker value={start.date} onChange={(date) => setStart((current) => ({ ...current, date: date ?? "" }))} />
        </FormField>
        <FormField label="Time">
          <Input type="time" className="h-8" value={start.time} onChange={(event) => setStart((current) => ({ ...current, time: event.target.value }))} />
        </FormField>
        <FormField label="Reading">
          <Input className="h-8" placeholder="6.2 kg/cm2" value={start.reading} onChange={(event) => setStart((current) => ({ ...current, reading: event.target.value }))} />
        </FormField>
        <FormField label="Rows">
          <Input className="h-8" inputMode="numeric" value={start.count} onChange={(event) => setStart((current) => ({ ...current, count: event.target.value }))} />
        </FormField>
        <Button type="button" size="sm" variant="outline" onClick={fillHourly}>
          Fill hourly
        </Button>
      </div>
      {value.length ? (
        <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
          {value.map((row, index) => (
            <div key={index} className="grid grid-cols-[28px_1fr_110px_1fr_32px] items-center gap-2">
              <span className="text-right text-xs tabular-nums text-muted-foreground">{index + 1}</span>
              <DatePicker value={row.date ?? ""} onChange={(date) => set(index, { date: date ?? "" })} />
              <Input className="h-8" value={row.time ?? ""} onChange={(event) => set(index, { time: event.target.value })} />
              <Input className="h-8" value={row.reading ?? ""} onChange={(event) => set(index, { reading: event.target.value })} />
              <Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove reading ${index + 1}`} onClick={() => onChange(value.filter((_, i) => i !== index))}>
                <TrashIcon size={14} />
              </Button>
            </div>
          ))}
        </div>
      ) : null}
      <Button type="button" size="sm" variant="ghost" onClick={() => onChange([...value, { date: value.at(-1)?.date ?? "", time: "", reading: value.at(-1)?.reading ?? "" }])}>
        <PlusIcon size={14} /> Add a reading
      </Button>
    </div>
  );
}

/**
 * A picture kept inside the report data (logo, lane sketch), shrunk in the browser so it
 * stays small: no file storage and no cross-site image fetch when the PDF is made.
 */
export async function pictureToDataUrl(file: File, maxSide: number) {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new window.Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("That file isn't a picture"));
      element.src = url;
    });
    const ratio = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * ratio);
    canvas.height = Math.round(image.naturalHeight * ratio);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** One picture (logo, lane sketch): picked, shown, removable. */
export function ImagePick({ value, onChange, maxSide = 1600 }: { value: string; onChange: (dataUrl: string) => void; maxSide?: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      onChange(await pictureToDataUrl(file, maxSide));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't read the picture");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex items-center gap-3">
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element -- a data URL picked here.
        <img src={value.startsWith("data:") ? value : resolveFileUrl(value)} alt="" className="h-20 w-32 rounded-md border border-border object-contain" />
      ) : (
        <div className="grid h-20 w-32 place-items-center rounded-md border border-dashed border-border text-muted-foreground">
          <ImageIcon size={22} />
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Reading..." : value ? "Change" : "Choose"}
        </Button>
        {value ? (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange("")}>
            Remove
          </Button>
        ) : null}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          void pick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </div>
  );
}

function InputField({ input, value, onChange }: { input: ReportInput; value: unknown; onChange: (next: unknown) => void }) {
  const text = typeof value === "string" || typeof value === "number" ? String(value) : "";
  switch (input.type) {
    case "date":
      return <DatePicker value={text} onChange={(date) => onChange(date ?? "")} />;
    case "textarea":
      return <Textarea rows={3} value={text} onChange={(event) => onChange(event.target.value)} />;
    case "readings":
      return <ReadingsEditor value={Array.isArray(value) ? (value as PressureReading[]) : []} onChange={onChange} />;
    case "image":
      return <ImagePick value={text} onChange={onChange} />;
    default:
      return <Input className="h-9" inputMode={input.type === "number" ? "decimal" : undefined} placeholder={input.hint} value={text} onChange={(event) => onChange(event.target.value)} />;
  }
}

/**
 * Make (or edit) a report for a group of customers: pick the report, name it (lane /
 * section / area), type what the paper needs (dates, readings, sketch). Totals come from
 * the customers' data when it is printed.
 */
export function BatchReportDialog({
  open,
  onOpenChange,
  projectId: knownProjectId,
  customerIds,
  batch,
  templateId: initialTemplateId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId?: string;
  customerIds: string[];
  batch?: ReportBatchRecord;
  /** The report to start on (a customer's page opens it on the report picked there). */
  templateId?: string;
  onSaved?: (batch: ReportBatchRecord) => void;
}) {
  const [projectId, setProjectId] = useState(batch?.projectId ?? knownProjectId ?? "");
  const [templateId, setTemplateId] = useState(batch?.templateId ?? (initialTemplateId as (typeof batchReportTemplates)[number]["id"] | undefined) ?? batchReportTemplates[0].id);
  const [name, setName] = useState(batch?.name ?? "");
  const [inputs, setInputs] = useState<Inputs>(batch?.inputs ?? {});
  const save = useSaveReportBatch(projectId);
  const template = getReportTemplateById(templateId) ?? batchReportTemplates[0];

  // Opened from a list across projects: the report's project is the customers' project.
  useEffect(() => {
    if (!open || projectId || !customerIds[0]) return;
    let live = true;
    void customersApi.get(customerIds[0]).then((customer) => live && setProjectId(customer.projectId));
    return () => {
      live = false;
    };
  }, [open, projectId, customerIds]);

  async function submit() {
    if (!name.trim()) {
      toast.error(template.kind === "gc_pe" ? "Write the lane name" : "Write a name for the report (section / area)");
      return;
    }
    if (!projectId) {
      toast.error("Couldn't find the customers' project");
      return;
    }
    const saved = await save.mutateAsync({ id: batch?.id, templateId: template.id, kind: template.kind, name: name.trim(), customerIds: batch?.customerIds ?? customerIds, inputs });
    toast.success(batch ? "Report saved" : "Report made");
    onOpenChange(false);
    onSaved?.(saved);
  }

  const count = batch?.customerIds.length ?? customerIds.length;
  return (
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent className="max-h-[90vh] gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b border-border px-5 py-4">
          <DialogTitle>{batch ? "Edit report" : "Make a report"}</DialogTitle>
          <DialogDescription>
            For {count} customer{count === 1 ? "" : "s"}: pipe lengths, fittings and civil work are added up from their records.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[calc(90vh-140px)] space-y-4 overflow-y-auto px-5 py-4">
          <FormField label="Report">
            <Select value={templateId} onValueChange={(value) => value && setTemplateId(String(value) as typeof templateId)} disabled={Boolean(batch)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {batchReportTemplates.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label={template.kind === "gc_pe" ? "Lane name" : "Name (section / area)"} required>
            <Input className="h-9" value={name} placeholder={template.kind === "gc_pe" ? "e.g. Karbi Path 5th By Lane" : "e.g. Ambika Nagar section 1"} onChange={(event) => setName(event.target.value)} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            {(template.inputs ?? []).map((input) => (
              <FormField key={input.key} label={input.label} helper={input.type === "readings" ? undefined : input.hint && input.type !== "text" ? input.hint : undefined} className={input.type === "readings" || input.type === "textarea" || input.type === "image" ? "sm:col-span-2" : undefined}>
                <InputField input={input} value={inputs[input.key]} onChange={(next) => setInputs((current) => ({ ...current, [input.key]: next }))} />
              </FormField>
            ))}
          </div>
        </div>
        <DialogFooter className="border-t border-border px-5 py-3">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void submit().catch(() => undefined)} disabled={save.isPending}>
            {save.isPending ? "Saving..." : batch ? "Save" : "Make report"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A saved group report as a PDF (preview + download). */
export function BatchReportPreview({ batch, onClose }: { batch: ReportBatchRecord | null; onClose: () => void }) {
  const template = batch ? getReportTemplateById(batch.templateId) : undefined;
  const query = useQuery({
    queryKey: ["report-batch-data", batch?.id, batch?.updatedAt],
    queryFn: () => resolveBatchData(batch as ReportBatchRecord),
    enabled: Boolean(batch),
  });
  const data = query.data;
  const failed = query.isError;

  if (!batch || !template) return null;
  const document = data ? <LayoutPdfDocument layout={template.layout} data={data} title={`${template.title} - ${batch.name}`} /> : null;
  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <SheetContent className="!w-[min(76rem,calc(100vw-1rem))] !max-w-none gap-0 border-l-0 shadow-none">
        <SheetHeader className="border-b border-border/70 px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pr-8">
            <div>
              <SheetTitle>{template.title}</SheetTitle>
              <SheetDescription>
                {batch.name} · {batch.customerIds.length} customers
              </SheetDescription>
            </div>
            {batch.kind === "gc_pe" ? (
              <Link href={`/projects/${batch.projectId}/reports/${batch.id}/sketch`} className={buttonVariants({ variant: "outline", size: "default" })}>
                <PencilSimpleLineIcon size={15} /> Edit sketch
              </Link>
            ) : null}
            {document ? (
              <PDFDownloadLink
                document={document}
                fileName={`${template.id}-${batch.name.replace(/[^\w-]+/g, "-")}.pdf`}
                className="app-primary-action inline-flex h-9 items-center gap-2 rounded-sm bg-primary px-3 text-sm font-medium text-white"
              >
                {({ loading }) => (
                  <>
                    <DownloadSimpleIcon size={15} />
                    {loading ? "Preparing..." : "Download PDF"}
                  </>
                )}
              </PDFDownloadLink>
            ) : null}
          </div>
        </SheetHeader>
        <div className="flex-1 bg-muted/40 p-4">
          <div className="grid h-full min-h-[620px] place-items-center overflow-hidden rounded-sm border border-border bg-background">
            {failed ? (
              <p className="text-sm text-muted-foreground">Couldn&apos;t load the report&apos;s customers.</p>
            ) : document ? (
              <PdfFrame document={document} signature={JSON.stringify([batch.id, batch.updatedAt, data])} />
            ) : (
              <LoadingSpinner />
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

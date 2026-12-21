"use client";

import { useMemo, useState } from "react";
import { PDFDownloadLink } from "@react-pdf/renderer";
import { DownloadSimpleIcon, FileXlsIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { DatePicker } from "@/components/shared/DatePicker";
import { FormField } from "@/components/shared/FormField";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { Project } from "@/features/projects/types/project.types";
import { LayoutPdfDocument } from "@/features/report-templates/components/pdf/LayoutPdf";
import { PdfFrame } from "@/features/report-templates/components/pdf/PdfFrame";
import { downloadLayingSheet, layingData, layingLayout, layingRows, layingTitle, type LayingKind } from "./laying";
import { mdpeApi } from "./mdpe.api";
import { MDPE_PIPE_SIZES, type MdpeLineWithShots, type MdpePipeSize } from "./types";

/**
 * Project → Reports: the client's mm-wise "LAYING" / "COMMISNING" measurement sheet, built from
 * the project's MDPE lines and their HDD shots (one row per shot of the chosen size in the period).
 */
export function LayingSheetCard({ project }: { project: Project }) {
  const [size, setSize] = useState<MdpePipeSize>("63");
  const [kind, setKind] = useState<LayingKind>("laying");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sheetNo, setSheetNo] = useState("01");
  const [billNo, setBillNo] = useState("");
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Every line with its shots (the list has no shots); fetched once per project.
  const lines = useQuery({
    queryKey: ["mdpe-lines-with-shots", project.id],
    queryFn: async () => {
      const list = await mdpeApi.lines(project.id);
      return Promise.all(list.filter((line) => (line.shotCount ?? 0) > 0).map((line) => mdpeApi.line(line.id)));
    },
  });
  const options = { size, kind, from, to, sheetNo, billNo };
  const rows = useMemo(() => layingRows((lines.data ?? []) as MdpeLineWithShots[], options), [lines.data, size, from, to]); // eslint-disable-line react-hooks/exhaustive-deps
  const layout = useMemo(() => layingLayout(rows, options), [rows, kind, sheetNo, billNo]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = useMemo(() => layingData(project), [project]);
  const title = layingTitle(options);
  const fileBase = `${size}MM-${kind === "laying" ? "LAYING" : "COMMISNING"}-${sheetNo}`.replace(/[^\w.-]+/g, "_");

  const exportExcel = async () => {
    setExporting(true);
    try {
      await downloadLayingSheet(rows, { ...options, project, fileName: `${fileBase}.xlsx` });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make the sheet");
    } finally {
      setExporting(false);
    }
  };

  return (
    <SectionCard title="Medium Density Polyethylene (MDPE) laying / commissioning sheets">
      <p className="mb-3 text-xs text-muted-foreground">
        The client&apos;s mm-wise measurement sheet (32MM LAYING, 63MM COMMISNING...): one row per HDD shot of that size in the period, with the shot&apos;s report no., HDD length and fittings from its stations. From Project → MDPE.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <FormField label="Pipe size">
          <Select value={size} onValueChange={(value) => value && setSize(value as MdpePipeSize)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MDPE_PIPE_SIZES.map((option) => (
                <SelectItem key={option} value={option}>
                  {option} mm
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Sheet">
          <Select value={kind} onValueChange={(value) => value && setKind(value as LayingKind)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="laying">Laying</SelectItem>
              <SelectItem value="commissioning">Testing / commissioning</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="From date">
          <DatePicker value={from} onChange={(date) => setFrom(date ?? "")} />
        </FormField>
        <FormField label="To date">
          <DatePicker value={to} onChange={(date) => setTo(date ?? "")} />
        </FormField>
        <FormField label="Measurement sheet no.">
          <Input className="h-9" value={sheetNo} onChange={(event) => setSheetNo(event.target.value)} />
        </FormField>
        <FormField label="Bill (RO / RA)">
          <Input className="h-9" value={billNo} placeholder="RO-01 OF RA-10" onChange={(event) => setBillNo(event.target.value)} />
        </FormField>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <p className="text-xs text-muted-foreground">
          {lines.isLoading ? "Loading shots..." : lines.isError ? "Couldn't load the MDPE lines." : `${rows.length} ${rows.length === 1 ? "shot" : "shots"} of ${size} mm${from || to ? " in the period" : ""}.`}
        </p>
        <div className="ml-auto flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={lines.isLoading || exporting} onClick={() => void exportExcel()}>
            <FileXlsIcon size={14} /> {exporting ? "Preparing..." : "Excel"}
          </Button>
          <Button type="button" size="sm" disabled={lines.isLoading} onClick={() => setOpen(true)}>
            Open PDF
          </Button>
        </div>
      </div>
      {open ? (
        <Sheet open onOpenChange={(next) => !next && setOpen(false)}>
          <SheetContent className="!w-[min(76rem,calc(100vw-1rem))] !max-w-none gap-0 border-l-0 shadow-none">
            <SheetHeader className="border-b border-border/70 px-5 py-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pr-8">
                <div>
                  <SheetTitle>{title}</SheetTitle>
                  <SheetDescription>
                    {rows.length} shots · measurement sheet {sheetNo}
                  </SheetDescription>
                </div>
                <PDFDownloadLink
                  document={<LayoutPdfDocument layout={layout} data={data} title={title} />}
                  fileName={`${fileBase}.pdf`}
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
              <div className="grid h-full min-h-[620px] place-items-center overflow-hidden rounded-sm border border-border bg-background">
                {lines.isLoading ? <LoadingSpinner /> : <PdfFrame document={<LayoutPdfDocument layout={layout} data={data} title={title} />} signature={JSON.stringify([rows, options])} />}
              </div>
            </div>
          </SheetContent>
        </Sheet>
      ) : null}
    </SectionCard>
  );
}

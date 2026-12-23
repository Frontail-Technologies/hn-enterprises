"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { customersKey } from "../queries/customer.query-keys";
import { downloadGcTemplate, gcImportApi, readGcWorkbook, type GcImportResult } from "./gc-import";
import { downloadGiTemplate, giImportApi, readGiWorkbook } from "./gi-import";

type SheetRow = { row: number; bpNo: string; name?: string };

/** What each import reads, fills and calls. */
const KINDS = {
  gc: {
    title: "Import GC data",
    fills: "Fills each customer's GC Work, GC pipeline (32 / 63 / 90 / 125 mm) and meter dates, found by TR no.",
    clientSheet: "The client's GC sheet (GC & Laying details)",
    read: readGcWorkbook,
    run: gcImportApi.run as (projectId: string, rows: SheetRow[], dryRun: boolean) => Promise<{ applied: number; rows: GcImportResult[] }>,
    template: downloadGcTemplate,
    label: "GC",
  },
  gi: {
    title: "Import GI data",
    fills: "Fills each customer's GI report no., GI pipe (1/2\" / 3/4\" / 1\"), valves, regulators, warning plate and meter dates, found by TR no.",
    clientSheet: "The client's INDIVIDUAL SUMMARY SHEET (summary of laying & GI)",
    read: readGiWorkbook,
    run: giImportApi.run as (projectId: string, rows: SheetRow[], dryRun: boolean) => Promise<{ applied: number; rows: GcImportResult[] }>,
    template: downloadGiTemplate,
    label: "GI",
  },
} as const;

const STATUS: Record<GcImportResult["status"], { label: string; tone: string }> = {
  update: { label: "Will update", tone: "text-emerald-700" },
  no_changes: { label: "Already the same", tone: "text-muted-foreground" },
  not_found: { label: "TR no. not found", tone: "text-destructive" },
  other_project: { label: "In another project", tone: "text-destructive" },
  locked: { label: "Customer locked", tone: "text-amber-700" },
  duplicate: { label: "Twice in the file", tone: "text-amber-700" },
};

/**
 * Project → Import GC data: download the template (the project's customers with their GC data), or
 * take the client's GC sheet as it is; check what changes, then import.
 */
export function GcImportDialog({
  projectId,
  projectName,
  open,
  onOpenChange,
  kind = "gc",
}: {
  projectId: string;
  projectName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind?: keyof typeof KINDS;
}) {
  const config = KINDS[kind];
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<SheetRow[]>([]);
  const [results, setResults] = useState<GcImportResult[] | null>(null);
  const [info, setInfo] = useState<{ file: string; sheet: string; skipped: number } | null>(null);
  const [busy, setBusy] = useState<"" | "template" | "read" | "import">("");
  const names = useMemo(() => new Map(rows.map((row) => [row.row, row.name ?? ""])), [rows]);
  const counts = useMemo(() => {
    const map = new Map<GcImportResult["status"], number>();
    for (const result of results ?? []) map.set(result.status, (map.get(result.status) ?? 0) + 1);
    return map;
  }, [results]);
  const updates = counts.get("update") ?? 0;

  const reset = () => {
    setRows([]);
    setResults(null);
    setInfo(null);
  };
  const close = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };
  const template = async () => {
    setBusy("template");
    try {
      const count = await config.template(projectId, projectName);
      toast.success(`Template downloaded with ${count} customer${count === 1 ? "" : "s"}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make the template");
    } finally {
      setBusy("");
    }
  };
  const read = async (file: File) => {
    setBusy("read");
    try {
      const parsed = await config.read(file);
      if (!parsed.rows.length) throw new Error("No rows with a TR no. in the file");
      const checked = await config.run(projectId, parsed.rows, true);
      setRows(parsed.rows);
      setResults(checked.rows);
      setInfo({ file: file.name, sheet: parsed.sheet, skipped: parsed.skipped });
    } catch (error) {
      reset();
      toast.error(error instanceof Error ? error.message : "Couldn't read the file");
    } finally {
      setBusy("");
    }
  };
  const run = async () => {
    setBusy("import");
    try {
      const done = await config.run(projectId, rows, false);
      await queryClient.invalidateQueries({ queryKey: customersKey });
      await queryClient.invalidateQueries({ queryKey: ["client-billing"] });
      toast.success(`${config.label} data imported for ${done.applied} customer${done.applied === 1 ? "" : "s"}`);
      close(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `Couldn't import the ${config.label} data`);
    } finally {
      setBusy("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{config.title}</DialogTitle>
          <DialogDescription>
            {config.fills} A blank cell keeps the value already in the app.
          </DialogDescription>
        </DialogHeader>

        {!results ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm">
              <span>
                The template has this project&apos;s customers with their {config.label} data today: fill or correct it, then upload it here. {config.clientSheet} works as it is too.
              </span>
              <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={() => void template()}>
                <DownloadSimpleIcon /> {busy === "template" ? "Making..." : "Download template"}
              </Button>
            </div>
            <FileDropzone accept=".xlsx" busy={busy === "read"} label={`Choose the ${config.label} Excel`} hint={`Excel (.xlsx): the template or ${config.clientSheet.replace(/^The /, "the ")}`} onFiles={(files) => files[0] && void read(files[0])} />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="font-medium">{info?.file}</span>
              <span className="text-muted-foreground">sheet “{info?.sheet}”</span>
              {[...counts.entries()].map(([status, count]) => (
                <span key={status} className={STATUS[status].tone}>
                  {STATUS[status].label}: {count}
                </span>
              ))}
              {info?.skipped ? <span className="text-muted-foreground">No TR no. (skipped): {info.skipped}</span> : null}
            </div>
            <div className="max-h-[55vh] overflow-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-2 py-1.5">Row</th>
                    <th className="px-2 py-1.5">TR no.</th>
                    <th className="px-2 py-1.5">Customer</th>
                    <th className="px-2 py-1.5">Status</th>
                    <th className="px-2 py-1.5">Changes</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((result) => (
                    <tr key={result.row} className="border-t border-border/70 align-top">
                      <td className="px-2 py-1.5 text-muted-foreground tabular-nums">{result.row}</td>
                      <td className="px-2 py-1.5 whitespace-nowrap">{result.bpNo}</td>
                      <td className="px-2 py-1.5">{result.customerName ?? names.get(result.row) ?? ""}</td>
                      <td className={cn("px-2 py-1.5 whitespace-nowrap", STATUS[result.status].tone)}>{STATUS[result.status].label}</td>
                      <td className="px-2 py-1.5 text-xs text-muted-foreground">{result.changes.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <DialogFooter>
          {results ? (
            <Button type="button" variant="outline" disabled={Boolean(busy)} onClick={reset}>
              Choose another file
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={() => close(false)}>
            Cancel
          </Button>
          {results ? (
            <Button type="button" disabled={!updates || Boolean(busy)} onClick={() => void run()}>
              {busy === "import" ? "Importing..." : `Import ${updates} customer${updates === 1 ? "" : "s"}`}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

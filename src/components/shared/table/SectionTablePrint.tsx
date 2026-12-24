"use client";

import { isValidElement, useEffect, useState, type ReactElement, type ReactNode } from "react";
import { DownloadSimpleIcon, PrinterIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { SectionColumn, TableSection } from "./SectionTable";

/**
 * Print for a SectionTable: a PDF preview with Download. By default the table itself as an A4 sheet
 * (column groups, sections with their subtotals, total row); a screen can pass its own document
 * instead (e.g. the client's own sheet layout), falling back to the table when it has none.
 */

export type TablePrint = {
  title: string;
  subtitle?: string;
  fileName: string;
  /** The screen's own document; null / undefined = print the table. */
  document?: () => Promise<{ element: ReactElement; note?: string } | null>;
};

/** The text a cell shows (strings and numbers inside its elements). */
export function nodeText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (isValidElement(node)) {
    const props = node.props as { children?: ReactNode; value?: unknown; title?: unknown };
    if (props.children !== undefined) return nodeText(props.children);
    if (typeof props.value === "string" || typeof props.value === "number") return String(props.value);
    if (typeof props.title === "string") return props.title;
  }
  return "";
}

async function tableDocument<T extends { id: string }>(print: TablePrint, columns: SectionColumn<T>[], sections: TableSection<T>[], total?: Record<string, ReactNode>) {
  const { Document, Page, Text, View } = await import("@react-pdf/renderer");
  // Landscape A4, columns sized from their screen widths.
  const pageWidth = 841.89 - 48;
  const screen = columns.reduce((sum, column) => sum + (column.width ?? 120), 0);
  const width = (column: SectionColumn<T>) => ((column.width ?? 120) / screen) * pageWidth;
  const align = (column: SectionColumn<T>) => (column.align === "end" ? "right" : column.align === "center" ? "center" : "left") as "left" | "center" | "right";
  const fontSize = columns.length > 12 ? 6.5 : columns.length > 8 ? 7.5 : 8.5;
  const cell = (column: SectionColumn<T>, bold = false, fill?: string) => ({
    // Shares of the row (not fixed widths), so the columns always fit the page.
    flexGrow: width(column),
    flexShrink: 1,
    flexBasis: 0,
    borderRightWidth: 0.5,
    borderBottomWidth: 0.5,
    borderColor: "#555",
    paddingVertical: 2.5,
    paddingHorizontal: 3,
    textAlign: align(column),
    fontFamily: bold ? "Helvetica-Bold" : "Helvetica",
    backgroundColor: fill,
  });
  const line = (values: (column: SectionColumn<T>) => string, bold = false, fill?: string, key?: string) => (
    <View key={key} style={{ flexDirection: "row", borderLeftWidth: 0.5, borderColor: "#555" }} wrap={false}>
      {columns.map((column) => (
        <Text key={column.id} style={cell(column, bold, fill)}>
          {values(column)}
        </Text>
      ))}
    </View>
  );
  const groups: { label?: string; width: number }[] = [];
  for (const column of columns) {
    const last = groups.at(-1);
    if (last && column.group && last.label === column.group) last.width += width(column);
    else groups.push({ label: column.group, width: width(column) });
  }
  const hasGroups = columns.some((column) => column.group);
  const multiSection = sections.length > 1 || sections.some((section) => section.title);
  return (
    <Document title={`${print.title}${print.subtitle ? ` ${print.subtitle}` : ""}`}>
      <Page size="A4" orientation="landscape" style={{ padding: 24, fontSize, fontFamily: "Helvetica" }}>
        <Text style={{ fontSize: 12, fontFamily: "Helvetica-Bold", textAlign: "center" }}>{print.title}</Text>
        {print.subtitle ? <Text style={{ textAlign: "center", marginTop: 3, marginBottom: 8, color: "#333" }}>{print.subtitle}</Text> : <View style={{ height: 8 }} />}
        <View fixed>
          {hasGroups ? (
            <View style={{ flexDirection: "row", borderLeftWidth: 0.5, borderTopWidth: 0.5, borderColor: "#555" }}>
              {groups.map((group, index) => (
                <Text key={index} style={{ flexGrow: group.width, flexShrink: 1, flexBasis: 0, borderRightWidth: 0.5, borderBottomWidth: 0.5, borderColor: "#555", padding: 2.5, textAlign: "center", fontFamily: "Helvetica-Bold", backgroundColor: "#eeeeee" }}>
                  {(group.label ?? "").toUpperCase()}
                </Text>
              ))}
            </View>
          ) : null}
          <View style={hasGroups ? undefined : { borderTopWidth: 0.5, borderColor: "#555" }}>{line((column) => nodeText(column.header).toUpperCase(), true, "#eeeeee")}</View>
        </View>
        {sections.map((section) => (
          <View key={section.id}>
            {multiSection && (section.title || section.summary) ? line((column) => (column === columns[0] ? nodeText(section.title) : nodeText(section.summary?.[column.id])), true, "#fbeee6", `${section.id}-title`) : null}
            {section.rows.map((row) => line((column) => nodeText(column.cell(row)), section.strong?.(row) ?? false, undefined, row.id))}
            {section.subtotal ? line((column) => nodeText(section.subtotal?.[column.id]), true, "#f4f4f4", `${section.id}-subtotal`) : null}
          </View>
        ))}
        {total ? line((column) => nodeText(total[column.id]), true, "#eeeeee", "total") : null}
        <Text style={{ position: "absolute", bottom: 12, right: 24, fontSize: 7, color: "#666" }} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} fixed />
      </Page>
    </Document>
  );
}

export function SectionTablePrintButton<T extends { id: string }>({
  print,
  columns,
  sections,
  total,
}: {
  print: TablePrint;
  columns: SectionColumn<T>[];
  sections: TableSection<T>[];
  total?: Record<string, ReactNode>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="compact" onClick={() => setOpen(true)}>
        <PrinterIcon size={14} /> Print
      </Button>
      {open ? <PrintDialog print={print} columns={columns} sections={sections} total={total} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function PrintDialog<T extends { id: string }>({
  print,
  columns,
  sections,
  total,
  onClose,
}: {
  print: TablePrint;
  columns: SectionColumn<T>[];
  sections: TableSection<T>[];
  total?: Record<string, ReactNode>;
  onClose: () => void;
}) {
  // Made once when the dialog opens (the table as it is then).
  const [made] = useState(() => ({ print, columns, sections, total }));
  const [result, setResult] = useState<{ url: string; blob: Blob; note?: string } | { error: string } | null>(null);
  useEffect(() => {
    let live = true;
    let url = "";
    void (async () => {
      try {
        let own: Awaited<ReturnType<NonNullable<TablePrint["document"]>>> = null;
        if (made.print.document) {
          try {
            own = await made.print.document();
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Couldn't make the sheet: printing the table");
          }
        }
        const element = own?.element ?? (await tableDocument(made.print, made.columns, made.sections, made.total));
        const { pdf } = await import("@react-pdf/renderer");
        const blob = await pdf(element as never).toBlob();
        url = URL.createObjectURL(blob);
        if (live) setResult({ url, blob, note: own ? own.note : "A4 table" });
        else URL.revokeObjectURL(url);
      } catch (error) {
        if (live) setResult({ error: error instanceof Error ? error.message : "Couldn't make the PDF" });
      }
    })();
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [made]);
  const ready = result && "url" in result ? result : null;
  const download = () => {
    if (!ready) return;
    const link = document.createElement("a");
    link.href = ready.url;
    link.download = `${made.print.fileName.replace(/[^\w.-]+/g, "_")}.pdf`;
    link.click();
  };
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex h-[92vh] flex-col gap-3 sm:max-w-5xl">
        <DialogHeader className="flex-row items-center justify-between gap-3 pr-8">
          <div>
            <DialogTitle>{made.print.title}</DialogTitle>
            <DialogDescription>
              {[made.print.subtitle, ready?.note].filter(Boolean).join(" · ")} · PDF preview
            </DialogDescription>
          </div>
          <Button type="button" disabled={!ready} onClick={download}>
            <DownloadSimpleIcon size={15} /> Download PDF
          </Button>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-border bg-muted">
          {ready ? (
            <iframe title={made.print.title} src={ready.url} className="h-full w-full border-0" />
          ) : (
            <p className="p-6 text-sm text-muted-foreground">{result && "error" in result ? result.error : "Preparing the PDF..."}</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { useEffect, useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Document, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import { DownloadSimpleIcon, FilePdfIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PdfFrame } from "@/features/report-templates/components/pdf/PdfFrame";
import { CHECK_LIST } from "./check-list";
import type { RaBillView } from "./ra-bill";
import { layingSheetNames } from "./template/sheet-names";

/**
 * The bill's letters and forms (GST invoice, covering letter, check list, sticker) as A4 PDFs:
 * a button each, opening a preview with Download. Made from the bill's own figures.
 */

const s = StyleSheet.create({
  page: { padding: 40, fontSize: 10, fontFamily: "Helvetica", lineHeight: 1.4 },
  title: { fontSize: 14, fontFamily: "Helvetica-Bold", textAlign: "center", marginBottom: 14 },
  bold: { fontFamily: "Helvetica-Bold" },
  row: { flexDirection: "row" },
  cell: { borderWidth: 0.7, borderColor: "#000", padding: 4 },
  label: { width: 150, fontFamily: "Helvetica-Bold" },
  gap: { marginTop: 10 },
});

const money = (value: number) => new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);

function Pair({ label, value }: { label: string; value: string }) {
  return (
    <View style={[s.row, { borderBottomWidth: 0.5, borderColor: "#999", paddingVertical: 3 }]}>
      <Text style={s.label}>{label}</Text>
      <Text style={{ width: 10 }}>:</Text>
      <Text style={{ flex: 1 }}>{value || "-"}</Text>
    </View>
  );
}

function Signature({ view }: { view: RaBillView }) {
  const h = view.header;
  return (
    <View style={{ marginTop: 40, alignItems: "flex-end" }}>
      <Text style={s.bold}>FOR {h.signatory || h.contractor}</Text>
      <Text style={[s.bold, { marginTop: 36 }]}>AUTHORISED SIGNATORY</Text>
    </View>
  );
}

function GstInvoicePdf({ view }: { view: RaBillView }) {
  const h = view.header;
  const lines: [string, string, number, boolean?][] = [
    ["A", h.natureOfWork || "Work done", view.gst.taxable],
    ["B", `CGST @ ${h.gstPercent}%`, view.gst.cgst],
    ["C", `SGST @ ${h.gstPercent}%`, view.gst.sgst],
    ["D", "Total (A+B+C)", view.gst.total, true],
  ];
  return (
    <Document title={`Tax invoice ${h.invoiceNo || h.raNo}`}>
      <Page size="A4" style={s.page}>
        <Text style={[s.bold, { textAlign: "center", fontSize: 12 }]}>{h.contractor}</Text>
        {h.companyAddress ? <Text style={{ textAlign: "center" }}>{h.companyAddress}</Text> : null}
        <Text style={[s.title, { marginTop: 12 }]}>TAX INVOICE</Text>
        <Pair label="LOA NO. & DATE" value={h.loa} />
        <Pair label="RO NO. & DATE" value={h.ro} />
        <Pair label="PAN NO." value={h.companyPan} />
        <Pair label="GSTIN NO." value={h.companyGstin} />
        <Pair label="MEASUREMENT PERIOD" value={h.periodText} />
        <Pair label="RA BILL NO." value={h.raNo} />
        <Pair label="INVOICE NO." value={h.invoiceNo} />
        <Pair label="INVOICE DATE" value={h.invoiceDate} />
        <View style={[s.row, s.gap]}>
          <Text style={s.label}>INVOICE TO</Text>
          <Text style={{ width: 10 }}>:</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.bold}>{h.client}</Text>
            {h.clientAddress ? <Text>{h.clientAddress}</Text> : null}
            {h.clientPan ? <Text>PAN No: {h.clientPan}</Text> : null}
            {h.clientGstin ? <Text>GST No: {h.clientGstin}</Text> : null}
          </View>
        </View>
        <View style={[s.gap, { marginTop: 16 }]}>
          <View style={s.row}>
            <Text style={[s.cell, s.bold, { width: 50, textAlign: "center" }]}>SL. No.</Text>
            <Text style={[s.cell, s.bold, { flex: 1 }]}>DESCRIPTION</Text>
            <Text style={[s.cell, s.bold, { width: 140, textAlign: "right" }]}>AMOUNT PAYABLE (Rs.)</Text>
          </View>
          {lines.map(([no, text, amount, strong]) => (
            <View key={no} style={s.row}>
              <Text style={[s.cell, { width: 50, textAlign: "center" }, strong ? s.bold : {}]}>{no}</Text>
              <Text style={[s.cell, { flex: 1 }, strong ? s.bold : {}]}>{text}</Text>
              <Text style={[s.cell, { width: 140, textAlign: "right" }, strong ? s.bold : {}]}>{money(amount)}</Text>
            </View>
          ))}
        </View>
        <Text style={s.gap}>
          <Text style={s.bold}>Net Amount in Words: </Text>
          {view.gst.words}
        </Text>
        <Signature view={view} />
      </Page>
    </Document>
  );
}

function CoveringLetterPdf({ view }: { view: RaBillView }) {
  const h = view.header;
  return (
    <Document title={`Covering letter ${h.raNo}`}>
      <Page size="A4" style={[s.page, { fontSize: 11 }]}>
        <Text style={s.title}>COVERING LETTER</Text>
        <Text style={{ textAlign: "right" }}>Date: {h.invoiceDate || "-"}</Text>
        <Text style={s.gap}>To,</Text>
        <Text style={s.bold}>M/s {h.client}</Text>
        {h.clientAddress ? <Text>{h.clientAddress}</Text> : null}
        <Text style={[s.gap, s.bold]}>Ref. No</Text>
        <Text>1. LOA No : {h.loa || "-"}</Text>
        <Text>2. RO No : {h.ro || "-"}</Text>
        <Text>
          3. Invoice No : {h.invoiceNo || "-"} Date: {h.invoiceDate || "-"}
        </Text>
        <Text style={[s.gap, s.bold]}>Subject: Requesting to release of payment against running bill no. {h.raNo}</Text>
        <Text style={s.gap}>Dear Sir,</Text>
        <Text style={{ marginTop: 6, textAlign: "justify" }}>
          With reference to the above referred LOA issued to us for {h.natureOfWork.toLowerCase() || "the work"} for the project of {h.client}, we are submitting our bill no. {h.raNo} for work carried out
          {h.workLocation ? ` at ${h.workLocation}` : ""}, amounting to:
        </Text>
        <Text style={[s.gap, s.bold]}>Rs. {money(view.gst.total)}</Text>
        <Text>({view.gst.words})</Text>
        <Text style={s.gap}>This is for your kind information and further necessary action please.</Text>
        <Text style={[s.gap, { marginTop: 24 }]}>Thanks & Regards</Text>
        <Text style={[s.bold, { marginTop: 30 }]}>{h.signatory || h.contractor}</Text>
      </Page>
    </Document>
  );
}

function CheckListPdf({ view }: { view: RaBillView }) {
  const h = view.header;
  const widths = [40, 0, 50, 70, 80, 80];
  const head = ["Sr No", "Document Description", "Yes/No", "Contractor", h.consultant || "Consultant", h.client || "Client"];
  const cell = (index: number, strong = false) => [s.cell, index === 1 ? { flex: 1 } : { width: widths[index] }, index !== 1 ? { textAlign: "center" as const } : {}, strong ? s.bold : {}];
  return (
    <Document title={`Bill check list ${h.raNo}`}>
      <Page size="A4" style={[s.page, { fontSize: 9 }]}>
        <Text style={s.title}>BILL CHECK LIST</Text>
        <Text>Contractor: {h.contractor}</Text>
        <Text>LOA: {h.loa || "-"}</Text>
        <Text style={{ marginBottom: 10 }}>
          RA bill no.: {h.raNo} · Period: {h.periodText}
        </Text>
        <View style={s.row} fixed>
          {head.map((text, index) => (
            <Text key={index} style={cell(index, true)}>
              {text}
            </Text>
          ))}
        </View>
        {CHECK_LIST.map((doc, index) => (
          <View key={doc} style={s.row} wrap={false}>
            <Text style={cell(0)}>{index + 1}</Text>
            <Text style={cell(1)}>{doc}</Text>
            <Text style={cell(2)}>Yes</Text>
            <Text style={cell(3)}> </Text>
            <Text style={cell(4)}> </Text>
            <Text style={cell(5)}> </Text>
          </View>
        ))}
      </Page>
    </Document>
  );
}

function StickerPdf({ view }: { view: RaBillView }) {
  const h = view.header;
  const rows: [string, string][] = [
    ["CONTRACTOR", h.contractor],
    ["SUBJECT", h.natureOfWork],
    ["LOA NO", h.loa],
    ["BILL NO", h.raNo],
  ];
  return (
    <Document title={`Bill sticker ${h.raNo}`}>
      <Page size="A4" style={[s.page, { fontSize: 13 }]}>
        <View style={{ borderWidth: 1.5, borderColor: "#000", marginTop: 40 }}>
          {rows.map(([label, value], index) => (
            <View key={label} style={[s.row, index ? { borderTopWidth: 1, borderColor: "#000" } : {}]}>
              <Text style={[s.bold, { width: 140, padding: 10, borderRightWidth: 1, borderColor: "#000" }]}>{label}</Text>
              <Text style={[{ flex: 1, padding: 10 }, index === 0 || index === 3 ? s.bold : {}]}>{value || "-"}</Text>
            </View>
          ))}
        </View>
      </Page>
    </Document>
  );
}

type Doc = { id: string; label: string; file: string; sheets: readonly string[] | null; make?: (view: RaBillView) => ReactElement };

const DOCUMENTS: Doc[] = [
  { id: "invoice", label: "GST invoice", file: "TAX-INVOICE", sheets: ["GST INVOICE"], make: (view) => <GstInvoicePdf view={view} /> },
  { id: "letter", label: "Covering letter", file: "COVERING-LETTER", sheets: ["COVERING LETTER"], make: (view) => <CoveringLetterPdf view={view} /> },
  { id: "check", label: "Check list", file: "BILL-CHECK-LIST", sheets: null, make: (view) => <CheckListPdf view={view} /> },
  { id: "sticker", label: "Bill sticker", file: "BILL-STICKER", sheets: null, make: (view) => <StickerPdf view={view} /> },
];

/** Stands for the route marker summary sheet, whatever the client named it. */
const MARKER_SHEET = "@route-markers";

/** Sheets of the client's Excel the app fills for a bill (the others still hold the template bill's rows). */
export const PRINTABLE_SHEETS: Record<string, Doc> = {
  aom: { id: "aom", label: "AOM", file: "AOM", sheets: ["AOM"] },
  aop: { id: "aop", label: "AOP", file: "AOP", sheets: ["AOP"] },
  mop: { id: "mop", label: "MOP", file: "MOP", sheets: ["MOP"] },
  markers: { id: "markers", label: "Route marker summary", file: "ROUTE-MARKER-SUMMARY", sheets: [MARKER_SHEET] },
  final: { id: "final", label: "Final measurement summary", file: "FINAL-MEASUREMENT-SUMMARY", sheets: ["FINAL MESUREMENT SUMMARY", "FINAL MEASUREMENT SUMMARY"] },
  siv: { id: "siv", label: "SIV summary", file: "SIV-SUMMARY", sheets: ["SIV SUMMARY"] },
  fim: { id: "fim", label: "FIM", file: "FIM", sheets: ["FIM"] },
};

type Template = { projectId: string; url: string };

/** The document a bill tab prints: AOM / AOP / MOP, or a size's laying / commissioning sheet. */
function sheetDoc(sheet: string, view: RaBillView): Doc | undefined {
  if (PRINTABLE_SHEETS[sheet]) return PRINTABLE_SHEETS[sheet];
  const match = sheet.match(/^(lay|com)-(\d+)$/);
  if (!match) return undefined;
  const kind = match[1] === "lay" ? "laying" : "commissioning";
  const data = view[kind].find((item) => item.size === match[2]);
  if (!data) return undefined;
  const label = `${match[2]} MM ${kind === "laying" ? "LAYING" : "COMMISSIONING"}`;
  return { id: sheet, label, file: label.replace(/\s+/g, "-"), sheets: layingSheetNames(match[2], kind) };
}

/**
 * The document as a PDF: from the client's own Excel (the project's bill template) when there is
 * one and it has the sheet, filled with this bill; else the app's own layout.
 */
async function makeDocument(doc: Doc, view: RaBillView, template?: Template): Promise<{ element: ReactElement; fromTemplate: boolean }> {
  if (template && doc.sheets) {
    try {
      const [{ filledWorkbook, findSheet }, { SheetsDocument, loadSheetFonts }, { markerSheet }] = await Promise.all([
        import("./template/bill-template"),
        import("./template/sheet-pdf"),
        import("./template/fill-sheets"),
      ]);
      const [workbook] = await Promise.all([filledWorkbook(template.projectId, template.url, view), loadSheetFonts()]);
      const sheets = (doc.sheets.includes(MARKER_SHEET) ? [markerSheet(workbook)] : [doc.sheets.map((name) => findSheet(workbook, name)).find(Boolean)]).filter((sheet) => sheet !== undefined);
      if (sheets.length) return { element: <SheetsDocument workbook={workbook} sheets={sheets} title={`${doc.label} ${view.header.raNo}`} />, fromTemplate: true };
      if (!doc.make) throw new Error(`The client's Excel has no ${doc.sheets.join(" / ")} sheet`);
    } catch (error) {
      if (!doc.make) throw error;
      toast.error(error instanceof Error ? error.message : "Couldn't use the client's Excel: showing the app's layout");
    }
  }
  if (!doc.make) throw new Error("Import the client's Excel bill once to print this sheet in its format");
  return { element: doc.make(view), fromTemplate: false };
}

/** The PDF preview of one document, with Download. */
function PreviewDialog({ doc, view, template, onClose }: { doc: Doc; view: RaBillView; template?: Template; onClose: () => void }) {
  const [built, setBuilt] = useState<{ element: ReactElement; fromTemplate: boolean } | { error: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const templateUrl = template?.url;
  const projectId = template?.projectId;
  useEffect(() => {
    let live = true;
    void makeDocument(doc, view, templateUrl && projectId ? { projectId, url: templateUrl } : undefined).then(
      (result) => live && setBuilt(result),
      (error: unknown) => live && setBuilt({ error: error instanceof Error ? error.message : "Couldn't make the PDF" }),
    );
    return () => {
      live = false;
    };
  }, [doc, view, projectId, templateUrl]);
  const ready = built && "element" in built ? built : null;
  const download = async (element: ReactElement) => {
    setSaving(true);
    try {
      const blob = await pdf(element as never).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${view.header.raNo.replace(/[^\w.-]+/g, "_")}-${doc.file}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex h-[92vh] flex-col gap-3 sm:max-w-4xl">
        <DialogHeader className="flex-row items-center justify-between gap-3 pr-8">
          <div>
            <DialogTitle>{doc.label}</DialogTitle>
            <DialogDescription>
              {view.header.raNo} · {ready?.fromTemplate ? "from the client's Excel" : "A4"} PDF preview
            </DialogDescription>
          </div>
          <Button type="button" disabled={saving || !ready} onClick={() => ready && void download(ready.element)}>
            <DownloadSimpleIcon size={15} /> {saving ? "Preparing..." : "Download PDF"}
          </Button>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-border bg-muted">
          {ready ? (
            <PdfFrame document={ready.element} signature={JSON.stringify([doc.id, ready.fromTemplate, view.header, view.gst, view.totals])} />
          ) : (
            <p className="p-6 text-sm text-muted-foreground">{built && "error" in built ? built.error : "Preparing the PDF..."}</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A button per document; each opens its PDF preview with Download. */
export function RaDocumentButtons({ view, projectId, templateUrl }: { view: RaBillView; projectId: string; templateUrl?: string }) {
  const [open, setOpen] = useState<Doc | null>(null);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {DOCUMENTS.map((doc) => (
          <Button key={doc.id} type="button" variant="outline" size="compact" onClick={() => setOpen(doc)}>
            <FilePdfIcon size={14} /> {doc.label}
          </Button>
        ))}
      </div>
      {open ? <PreviewDialog doc={open} view={view} template={templateUrl ? { projectId, url: templateUrl } : undefined} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

/**
 * A bill tab's sheet from the client's Excel (filled with this bill), or null when the app doesn't
 * fill that sheet yet (the table is printed instead).
 */
export async function clientSheetDocument(sheet: string, view: RaBillView, template: Template) {
  const doc = sheetDoc(sheet, view);
  if (!doc?.sheets) return null;
  const result = await makeDocument({ ...doc, make: undefined }, view, template);
  return result.fromTemplate ? { element: result.element, note: "client's Excel format" } : null;
}

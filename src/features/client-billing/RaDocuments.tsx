"use client";

import { useState } from "react";
import { Document, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import { DownloadSimpleIcon, FilePdfIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PdfFrame } from "@/features/report-templates/components/pdf/PdfFrame";
import { CHECK_LIST } from "./check-list";
import type { RaBillView } from "./ra-bill";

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

const DOCUMENTS = [
  { id: "invoice", label: "GST invoice", file: "TAX-INVOICE", make: (view: RaBillView) => <GstInvoicePdf view={view} /> },
  { id: "letter", label: "Covering letter", file: "COVERING-LETTER", make: (view: RaBillView) => <CoveringLetterPdf view={view} /> },
  { id: "check", label: "Check list", file: "BILL-CHECK-LIST", make: (view: RaBillView) => <CheckListPdf view={view} /> },
  { id: "sticker", label: "Bill sticker", file: "BILL-STICKER", make: (view: RaBillView) => <StickerPdf view={view} /> },
] as const;

/** A button per document; each opens its PDF preview with Download. */
export function RaDocumentButtons({ view }: { view: RaBillView }) {
  const [open, setOpen] = useState<(typeof DOCUMENTS)[number] | null>(null);
  const [saving, setSaving] = useState(false);
  const fileName = (doc: (typeof DOCUMENTS)[number]) => `${view.header.raNo.replace(/[^\w.-]+/g, "_")}-${doc.file}.pdf`;
  const download = async (doc: (typeof DOCUMENTS)[number]) => {
    setSaving(true);
    try {
      const blob = await pdf(doc.make(view)).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName(doc);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {DOCUMENTS.map((doc) => (
          <Button key={doc.id} type="button" variant="outline" size="compact" onClick={() => setOpen(doc)}>
            <FilePdfIcon size={14} /> {doc.label}
          </Button>
        ))}
      </div>
      {open ? (
        <Dialog open onOpenChange={(next) => !next && setOpen(null)}>
          <DialogContent className="flex h-[92vh] flex-col gap-3 sm:max-w-4xl">
            <DialogHeader className="flex-row items-center justify-between gap-3 pr-8">
              <div>
                <DialogTitle>{open.label}</DialogTitle>
                <DialogDescription>
                  {view.header.raNo} · A4 PDF preview
                </DialogDescription>
              </div>
              <Button type="button" disabled={saving} onClick={() => void download(open)}>
                <DownloadSimpleIcon size={15} /> {saving ? "Preparing..." : "Download PDF"}
              </Button>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-border bg-muted">
              <PdfFrame document={open.make(view)} signature={JSON.stringify([open.id, view.header, view.gst])} />
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

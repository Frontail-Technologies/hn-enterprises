"use client";

import type { ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { MEASURES, longDate, shortDate, type AomItem, type LayingSheet, type MopRow, type RaBillView } from "./ra-bill";
import { SheetTable, qty, rupees } from "./sheet-ui";
import { MARKER_KEYS, MARKER_LABELS, SIV_MATERIALS } from "./types";

/** The client's bill check list (BILL CHK LIST sheet). */
export const CHECK_LIST = [
  "Covering Letter",
  "Tax Invoice",
  "E Invoice declaration",
  "MOP",
  "AOP",
  "AOM",
  "F I M",
  "SIV Summary",
  "SIV",
  "Final Summary",
  "PE measurement summary",
  "Commissioning Report",
  "Testing Report",
  "PE Report",
  "Pressure Gauge Certificate",
  "Annexure-9",
  "Annexure-8",
  "EPFO & ESIC",
  "Wage Register",
  "Attendance Register",
  "Cancel Cheque",
  "BOCW Certificate",
  "Labour licence undertaking",
  "Marine Policy",
  "EAR Policy",
  "WCP Policy",
  "Bank Guarantee",
  "Contract Agreement",
  "Indemnity Bond",
  "Indemnity Bond Material Supply",
  "GST Certificate",
  "RO",
];

const MEASURE_LABEL = Object.fromEntries(MEASURES.map((measure) => [measure.key, measure.label]));

/** The sheet's title block: client / consultant / contractor / LOA / RO, the sheet name and RA bill no. */
export function SheetHeader({ view, title }: { view: RaBillView; title: string }) {
  const h = view.header;
  return (
    <div className="mb-3 space-y-0.5 text-[13px]">
      {[
        ["CLIENT", h.client],
        ["CONSULTANT", h.consultant],
        ["CONTRACTOR", h.contractor],
        ["LOA NO / DATE", h.loa],
        ["RO NO / DATE", h.ro],
      ].map(([label, value]) => (
        <p key={label}>
          <span className="inline-block w-32 font-semibold">{label}</span>: {value || <span className="text-muted-foreground">— (Contract tab)</span>}
        </p>
      ))}
      <p className="pt-2 text-sm font-bold">{title}</p>
      <p className="text-xs text-muted-foreground">
        {h.raNo} · MEASUREMENT PERIOD {h.periodText}
      </p>
    </div>
  );
}

function LayingTable({ sheet, dateLabel }: { sheet: LayingSheet; dateLabel: string }) {
  return (
    <SheetTable
      columns={[
        { key: "no", label: "S.No", align: "center", width: "48px" },
        { key: "date", label: dateLabel },
        { key: "location", label: "Location" },
        { key: "reportNo", label: "Report no" },
        { key: "openCut", label: `Open cut (${sheet.size} mm)`, align: "right" },
        { key: "hdd", label: "HDD", align: "right" },
        { key: "coupler", label: "Coupler", align: "right" },
        { key: "tee", label: "Tee", align: "right" },
        { key: "saddle", label: "Saddle", align: "right" },
        { key: "endcap", label: "Endcap", align: "right" },
        { key: "pcc", label: "PCC", align: "right" },
      ]}
      rows={sheet.rows.map((row, index) => ({
        no: index + 1,
        date: shortDate(row.date),
        location: row.location,
        reportNo: row.reportNo || <span className="text-warning-foreground">not set</span>,
        openCut: qty(row.openCut),
        hdd: qty(row.hdd),
        coupler: qty(row.coupler),
        tee: qty(row.tee),
        saddle: qty(row.saddle),
        endcap: qty(row.endcap),
        pcc: qty(row.pcc),
      }))}
      total={{ location: "TOTAL", openCut: qty(sheet.total.openCut), hdd: qty(sheet.total.hdd), coupler: qty(sheet.total.coupler), tee: qty(sheet.total.tee), saddle: qty(sheet.total.saddle), endcap: qty(sheet.total.endcap), pcc: qty(sheet.total.pcc) }}
    />
  );
}

/** 32 / 63 / 90 MM LAYING (or COMMISSIONING): one table per size worked in the period. */
export function LayingSheets({ view, kind }: { view: RaBillView; kind: "laying" | "commissioning" }) {
  const sheets = (kind === "laying" ? view.laying : view.commissioning).filter((sheet) => sheet.rows.length || ["32", "63", "90"].includes(sheet.size));
  return (
    <div className="space-y-5">
      {sheets.map((sheet) => (
        <div key={sheet.size}>
          <SheetHeader view={view} title={`${sheet.size}MM ${kind === "laying" ? "LAYING" : "COMMISSIONING"} — SUMMARY OF LAYING / TESTING / COMMISSIONING`} />
          <LayingTable sheet={sheet} dateLabel={kind === "laying" ? "Laying date" : "Commissioning date"} />
        </div>
      ))}
      <p className="text-xs text-muted-foreground">
        One row per HDD shot ({kind === "laying" ? "laying date" : "commissioning date"} in the period). Report no., open cut, fittings, PCC and commissioning date are on each shot (MDPE → line → shot → Laying report).
      </p>
    </div>
  );
}

export function MarkerSheet({ view }: { view: RaBillView }) {
  return (
    <div>
      <SheetHeader view={view} title="SUMMARY OF POLE MARKER & ROUTE MARKER" />
      <SheetTable
        columns={[
          { key: "no", label: "S.No", align: "center", width: "48px" },
          { key: "date", label: "Date" },
          { key: "location", label: "Location" },
          ...MARKER_KEYS.map((key) => ({ key, label: MARKER_LABELS[key], align: "right" as const })),
          { key: "latLng", label: "Latitude & longitude" },
          { key: "pcc", label: "PCC", align: "right" },
        ]}
        rows={view.markers.rows.map((row, index) => ({
          no: index + 1,
          date: shortDate(row.date),
          location: row.location,
          ...Object.fromEntries(MARKER_KEYS.map((key) => [key, qty(row.counts[key], true)])),
          latLng: row.latLng,
          pcc: qty(row.pcc, true),
        }))}
        total={{ location: "TOTAL", ...Object.fromEntries(MARKER_KEYS.map((key) => [key, qty(view.markers.total[key])])), pcc: qty(view.markers.pcc) }}
      />
    </div>
  );
}

export function FinalSummarySheet({ view }: { view: RaBillView }) {
  const m = view.measures;
  return (
    <div className="space-y-4">
      <SheetHeader view={view} title="FINAL MEASUREMENT SUMMARY" />
      <SheetTable
        columns={[
          { key: "location", label: "Location" },
          { key: "report", label: "Report no" },
          { key: "size", label: "Size", align: "center" },
          { key: "laying", label: "Laying (m)", align: "right" },
          { key: "commissioning", label: "Testing, commissioning (m)", align: "right" },
        ]}
        rows={view.finalSummary.map((row) => ({ location: row.location, report: row.reportRange, size: `${row.size} mm`, laying: qty(row.laying), commissioning: qty(row.commissioning) }))}
        total={{ location: "TOTAL", laying: qty(view.finalSummary.reduce((sum, row) => sum + row.laying, 0)), commissioning: qty(view.finalSummary.reduce((sum, row) => sum + row.commissioning, 0)) }}
      />
      <SheetTable
        columns={[
          { key: "what", label: "Markers, chambers, valves, restoration" },
          { key: "qty", label: "Quantity", align: "right" },
        ]}
        rows={[
          ...MARKER_KEYS.map((key) => ({ what: MARKER_LABELS[key], qty: qty(m[`marker.${key}`] ?? 0) })),
          { what: "Restoration PCC (m)", qty: qty(m["restoration.pcc"] ?? 0) },
        ]}
      />
    </div>
  );
}

/** AOM (quantities) or AOP (amounts): items with their payment stages; current quantity typed on a draft. */
export function AbstractSheet({
  view,
  kind,
  editable,
  typed,
  onType,
}: {
  view: RaBillView;
  kind: "aom" | "aop";
  editable: boolean;
  typed: Record<string, number>;
  onType: (breakupId: string, value: number | undefined) => void;
}) {
  const items = view.aom.filter((item) => item.lines.length);
  const head = "border-b border-border px-2 py-2 text-[11px] font-semibold uppercase text-muted-foreground";
  return (
    <div>
      <SheetHeader view={view} title={kind === "aom" ? "ABSTRACT OF MEASUREMENT" : "ABSTRACT OF PAYMENT"} />
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-[12.5px]">
          <thead className="bg-muted/60">
            <tr>
              <th className={cn(head, "text-left")}>Item</th>
              <th className={cn(head, "text-left")}>Activity</th>
              <th className={cn(head, "text-left")}>Unit</th>
              <th className={cn(head, "text-right")}>SOR qty</th>
              <th className={cn(head, "text-right")}>RO qty</th>
              <th className={cn(head, "text-right")}>Unit rate</th>
              <th className={cn(head, "text-right")}>Break up</th>
              <th className={cn(head, "text-right")}>Break up rate</th>
              <th className={cn(head, "text-right")}>Previous qty</th>
              <th className={cn(head, "text-right")}>Current qty</th>
              <th className={cn(head, "text-right")}>Cumulative qty</th>
              {kind === "aop" ? (
                <>
                  <th className={cn(head, "text-right")}>Previous amount</th>
                  <th className={cn(head, "text-right")}>Current amount</th>
                  <th className={cn(head, "text-right")}>Cumulative amount</th>
                </>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {items.map((entry) => (
              <AbstractItem key={entry.item.id} entry={entry} kind={kind} editable={editable} typed={typed} onType={onType} />
            ))}
          </tbody>
          {kind === "aop" ? (
            <tfoot className="bg-muted/40 font-semibold">
              {[
                ["Total price (excluding GST)", view.totals.previous, view.totals.current, view.totals.cumulative],
                [`CGST @ ${view.header.gstPercent}%`, view.mop.cgst.previous, view.mop.cgst.current, view.mop.cgst.cumulative],
                [`SGST @ ${view.header.gstPercent}%`, view.mop.sgst.previous, view.mop.sgst.current, view.mop.sgst.cumulative],
                ["Total amount including GST", view.mop.totalInclGst.previous, view.mop.totalInclGst.current, view.mop.totalInclGst.cumulative],
              ].map(([label, previous, current, cumulative]) => (
                <tr key={String(label)} className="border-t border-border">
                  <td colSpan={11} className="px-2 py-1.5 text-right">
                    {label}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{rupees(Number(previous))}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{rupees(Number(current))}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{rupees(Number(cumulative))}</td>
                </tr>
              ))}
            </tfoot>
          ) : null}
        </table>
      </div>
      {editable ? <p className="mt-2 text-xs text-muted-foreground">Current quantities in blue come from the app&apos;s work in the period; type a number to change one (orange = typed). Clear it to go back.</p> : null}
    </div>
  );
}

function AbstractItem({ entry, kind, editable, typed, onType }: { entry: AomItem; kind: "aom" | "aop"; editable: boolean; typed: Record<string, number>; onType: (breakupId: string, value: number | undefined) => void }) {
  const { item } = entry;
  const cell = "px-2 py-1 align-top";
  const number = cn(cell, "text-right tabular-nums");
  return (
    <>
      <tr className="border-t border-border bg-muted/20">
        <td className={cn(cell, "font-semibold")}>{item.code}</td>
        <td className={cn(cell, "font-semibold")} colSpan={kind === "aop" ? 13 : 10}>
          {item.title}
        </td>
      </tr>
      {entry.lines.map((line, index) => (
        <tr key={line.breakup.id} className="border-t border-border/40">
          <td className={cell} />
          <td className={cn(cell, "max-w-md text-muted-foreground")}>
            <span className="line-clamp-2" title={line.breakup.label}>
              {line.breakup.label}
            </span>
            {line.breakup.measure ? <span className="text-[11px] text-info">from: {MEASURE_LABEL[line.breakup.measure] ?? line.breakup.measure}</span> : null}
          </td>
          <td className={cell}>{index === 0 ? (item.unit ?? "") : ""}</td>
          <td className={number}>{index === 0 && item.sorQty != null ? qty(Number(item.sorQty)) : ""}</td>
          <td className={number}>{index === 0 && item.roQty != null ? qty(Number(item.roQty)) : ""}</td>
          <td className={number}>{index === 0 ? rupees(entry.rate) : ""}</td>
          <td className={number}>{Math.round(line.breakup.percent * 1000) / 10}%</td>
          <td className={number}>{rupees(line.breakupRate)}</td>
          <td className={number}>{qty(line.previous)}</td>
          <td className={number}>
            {editable ? (
              <Input
                className={cn("ml-auto h-7 w-24 text-right", line.currentFrom === "typed" ? "border-warning text-warning-foreground" : line.currentFrom === "measure" ? "text-info" : "")}
                type="number"
                step="any"
                value={typed[line.breakup.id] ?? (line.current || "")}
                onChange={(event) => onType(line.breakup.id, event.target.value === "" ? undefined : Number(event.target.value))}
              />
            ) : (
              qty(line.current)
            )}
          </td>
          <td className={number}>{qty(line.cumulative)}</td>
          {kind === "aop" ? (
            <>
              <td className={number}>{rupees(line.previousAmount)}</td>
              <td className={number}>{rupees(line.currentAmount)}</td>
              <td className={number}>{rupees(line.cumulativeAmount)}</td>
            </>
          ) : null}
        </tr>
      ))}
    </>
  );
}

export function MopSheet({ view }: { view: RaBillView }) {
  const m = view.mop;
  const rows: [string, string, MopRow | null][] = [
    ["1", "Value of work done excluding GST", m.workDone],
    ["2", "Value of extra work done excluding GST", m.extraWork],
    ["3", "Total value of work done excluding GST (1+2)", m.totalWork],
    ["4", `SGST @ ${view.header.gstPercent}% on 3`, m.sgst],
    ["5", `CGST @ ${view.header.gstPercent}% on 3`, m.cgst],
    ["6", "Total value of work done including GST", m.totalInclGst],
    ["7", "DEDUCTION", null],
    ["8", "Income tax TDS on 3", m.incomeTaxTds],
    ["9", "GST TDS on 3", m.gstTds],
    ["10", "Total deduction (8+9)", m.totalDeduction],
    ["11", "RETENTION", null],
    ["13", "Total retention amount", m.retention],
    ["16", "Retention release - BOCW", m.retentionRelease],
    ["18", "Net payable amount (6 - 10 - 13 - 16)", m.netPayable],
  ];
  return (
    <div className="space-y-3">
      <SheetHeader view={view} title="MEMORANDUM OF PAYMENT" />
      <div className="grid gap-1 text-[13px] sm:grid-cols-3">
        <p>
          Bill no. &amp; invoice date: <b>{view.header.invoiceNo || "—"}</b> {view.header.invoiceDate}
        </p>
        <p>
          Total contract value (incl. GST): <b>{rupees(m.contractValue)}</b>
        </p>
        <p>
          Work done (ARC): <b>{(m.workDonePercent * 100).toFixed(2)}%</b>
        </p>
      </div>
      <SheetTable
        columns={[
          { key: "no", label: "Sl.", width: "40px", align: "center" },
          { key: "label", label: "Description" },
          { key: "previous", label: "Upto previous bill (Rs.)", align: "right" },
          { key: "current", label: "In this bill (Rs.)", align: "right" },
          { key: "cumulative", label: "Cum. till date (Rs.)", align: "right" },
        ]}
        rows={rows.map(([no, label, row]) => ({
          no,
          label: row ? label : <b>{label}</b>,
          previous: row ? rupees(row.previous) : "",
          current: row ? rupees(row.current) : "",
          cumulative: row ? rupees(row.cumulative) : "",
        }))}
      />
      <p className="text-[13px]">
        Net amount payable (in words): <b>{view.netWords}</b>
      </p>
    </div>
  );
}

export function GstInvoiceSheet({ view }: { view: RaBillView }) {
  const h = view.header;
  return (
    <div className="mx-auto max-w-3xl space-y-3 text-[13px]">
      <p className="text-center text-base font-bold">TAX INVOICE</p>
      <Pairs
        pairs={[
          ["LOA no. & date", h.loa],
          ["RO no. & date", h.ro],
          ["PAN no.", h.companyPan],
          ["GSTIN no.", h.companyGstin],
          ["Measurement period", h.periodText],
          ["RA bill no.", h.raNo],
          ["Invoice no.", h.invoiceNo],
          ["Invoice date", h.invoiceDate],
        ]}
      />
      <div>
        <p className="font-semibold">INVOICE TO: {h.client}</p>
        <p className="whitespace-pre-line">{h.clientAddress}</p>
        {h.clientPan ? <p>PAN No: {h.clientPan}</p> : null}
        {h.clientGstin ? <p>GST No: {h.clientGstin}</p> : null}
      </div>
      <SheetTable
        columns={[
          { key: "no", label: "Sl.", width: "40px" },
          { key: "label", label: "Description" },
          { key: "amount", label: "Amount payable (Rs.)", align: "right" },
        ]}
        rows={[
          { no: "A", label: h.natureOfWork || "Work done in this bill", amount: rupees(view.gst.taxable) },
          { no: "B", label: `CGST @ ${h.gstPercent}%`, amount: rupees(view.gst.cgst) },
          { no: "C", label: `SGST @ ${h.gstPercent}%`, amount: rupees(view.gst.sgst) },
          { no: "D", label: <b>Total (A+B+C)</b>, amount: <b>{rupees(view.gst.total)}</b> },
        ]}
      />
      <p>
        Net amount in words: <b>{view.gst.words}</b>
      </p>
      <p className="pt-6 text-right font-semibold">
        FOR {h.signatory || h.contractor}
        <br />
        AUTHORISED SIGNATORY
      </p>
    </div>
  );
}

function Pairs({ pairs }: { pairs: [string, ReactNode][] }) {
  return (
    <div className="grid grid-cols-[180px_minmax(0,1fr)] gap-x-3 gap-y-0.5">
      {pairs.map(([label, value]) => (
        <div key={label} className="contents">
          <span className="font-semibold">{label}</span>
          <span>{value || <span className="text-muted-foreground">—</span>}</span>
        </div>
      ))}
    </div>
  );
}

export function SivSheet({ view }: { view: RaBillView }) {
  const used = SIV_MATERIALS.filter(({ key }) => view.siv.total[key]);
  const shown = used.length ? used : SIV_MATERIALS.slice(0, 5);
  return (
    <div>
      <SheetHeader view={view} title="SIV SUMMARY" />
      <SheetTable
        empty="No SIVs (Client Billing → SIV)."
        columns={[{ key: "date", label: "Date" }, { key: "sivNo", label: "SIV no" }, ...shown.map(({ key, short, group }) => ({ key, label: `${group} ${short}`, align: "right" as const }))]}
        rows={view.siv.rows.map((siv) => ({ date: longDate(siv.date), sivNo: siv.sivNo, ...Object.fromEntries(shown.map(({ key }) => [key, qty(siv.quantities[key] ?? 0, true)])) }))}
        total={{ date: "TOTAL", ...Object.fromEntries(shown.map(({ key }) => [key, qty(view.siv.total[key])])) }}
      />
    </div>
  );
}

export function FimSheet({ view }: { view: RaBillView }) {
  const bills = view.fim[0]?.history.map((entry) => entry.raNo) ?? [];
  return (
    <div>
      <SheetHeader view={view} title="FREE ISSUE MATERIAL RECONCILIATION" />
      <SheetTable
        empty="No material issued or consumed yet."
        columns={[
          { key: "no", label: "Sr.", width: "40px" },
          { key: "label", label: "Material" },
          { key: "unit", label: "UoM" },
          { key: "issued", label: "Issued (A)", align: "right" },
          ...bills.map((raNo, index) => ({ key: `b${index}`, label: raNo, align: "right" as const })),
          { key: "thisBill", label: "This bill", align: "right" },
          { key: "consumed", label: "Consumed (B)", align: "right" },
          { key: "returned", label: "Returned (C)", align: "right" },
          { key: "balance", label: "Balance (A-B-C)", align: "right" },
        ]}
        rows={view.fim.map((row, index) => ({
          no: index + 1,
          label: row.label,
          unit: row.unit,
          issued: qty(row.issued),
          ...Object.fromEntries(row.history.map((entry, at) => [`b${at}`, qty(entry.qty)])),
          thisBill: qty(row.thisBill),
          consumed: qty(row.consumed),
          returned: qty(row.returned),
          balance: <span className={row.balance < 0 ? "font-semibold text-destructive" : ""}>{qty(row.balance)}</span>,
        }))}
      />
      <p className="mt-2 text-xs text-muted-foreground">This bill&apos;s MDPE consumption = metres laid in the period.</p>
    </div>
  );
}

export function CoveringLetter({ view }: { view: RaBillView }) {
  const h = view.header;
  return (
    <div className="mx-auto max-w-3xl space-y-3 text-[13.5px] leading-relaxed">
      <p className="text-center text-base font-bold">COVERING LETTER</p>
      <p className="text-right">Date: {h.invoiceDate}</p>
      <div>
        <p>To,</p>
        <p>M/s {h.client}</p>
        <p className="whitespace-pre-line">{h.clientAddress}</p>
      </div>
      <div>
        <p>Ref. No</p>
        <p>1. LOA No: {h.loa}</p>
        <p>2. RO No: {h.ro}</p>
        <p>
          3. Invoice No: {h.invoiceNo} Date: {h.invoiceDate}
        </p>
      </div>
      <p>
        <b>Subject:</b> Requesting to release of payment against running bill no. {h.raNo}
      </p>
      <p>Dear Sir,</p>
      <p>
        With reference to the above referred LOA issued to us for {h.natureOfWork ? h.natureOfWork.toLowerCase() : "the work"} for the project of {h.client} {h.workLocation ? `in ${h.workLocation}` : ""}, we are submitting our bill no. {h.raNo} for the work carried out
        {h.workLocation ? ` at ${h.workLocation}` : ""}, amounting to Rs. {rupees(view.gst.total)} ({view.gst.words}).
      </p>
      <p>This is for your kind information and further necessary action please.</p>
      <p className="pt-6">
        Thanks &amp; Regards
        <br />
        {h.signatory || h.contractor}
      </p>
    </div>
  );
}

export function CheckListSheet({ view }: { view: RaBillView }) {
  return (
    <div className="mx-auto max-w-3xl">
      <SheetHeader view={view} title="BILL CHECK LIST" />
      <SheetTable
        columns={[
          { key: "no", label: "Sr no", width: "56px" },
          { key: "doc", label: "Document description" },
          { key: "yes", label: "Yes / No" },
          { key: "contractor", label: "Contractor" },
          { key: "consultant", label: view.header.consultant || "Consultant" },
          { key: "client", label: "Client" },
        ]}
        rows={CHECK_LIST.map((doc, index) => ({ no: index + 1, doc, yes: "Yes", contractor: "", consultant: "", client: "" }))}
      />
    </div>
  );
}

export function StickerSheet({ view }: { view: RaBillView }) {
  const h = view.header;
  return (
    <div className="mx-auto max-w-2xl rounded-lg border-2 border-foreground p-4 text-[14px]">
      <Pairs
        pairs={[
          ["CONTRACTOR", h.contractor],
          ["SUBJECT", h.natureOfWork],
          ["LOA NO", h.loa],
          ["BILL NO", h.raNo],
        ]}
      />
    </div>
  );
}

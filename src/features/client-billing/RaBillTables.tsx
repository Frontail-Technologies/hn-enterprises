"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ListTable, useClientRows, useListState, type ListColumn } from "@/components/shared/list";
import { UnderlineTabs } from "@/components/shared/UnderlineTabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { longDate, type LayingSheet, type RaBillView } from "./ra-bill";
import { qty, rupees } from "./sheet-ui";
import { MARKER_KEYS, MARKER_LABELS, SIV_MATERIALS, type MarkerKey } from "./types";

/**
 * The RA bill on screen as plain lists (the app's own table: columns can be widened, hidden and
 * sorted; cut text shows whole on hover). The client's exact sheet layout is the Excel view / download.
 */

const three = (value: number) => (value ? qty(value) : "—");
function num<T>(header: string, id: string, pick: (row: T) => number, opts: { money?: boolean; width?: number } = {}): ListColumn<T> {
  return { id, header, align: "center", width: opts.width ?? 120, sortable: true, value: pick, cell: (row) => (opts.money ? rupees(pick(row)) : three(pick(row))) };
}

/** One list with its own search / sort / column widths. */
function Sheet<T extends { id: string }>({
  name,
  rows,
  columns,
  footer,
  itemLabel = "row",
  search = "Search...",
  empty = "Nothing in this bill's period.",
  before,
}: {
  name: string;
  rows: T[];
  columns: ListColumn<T>[];
  footer?: Record<string, ReactNode>;
  itemLabel?: string;
  search?: string;
  empty?: string;
  before?: ReactNode;
}) {
  const state = useListState({ pageSize: 200, storageKey: `ra-bill-${name}` });
  const { pageRows, total } = useClientRows(rows, state, { columns });
  return (
    <div className="space-y-3">
      {before}
      <ListTable
        itemLabel={itemLabel}
        rows={pageRows}
        total={total}
        columns={columns}
        state={state}
        searchPlaceholder={search}
        empty={{ title: empty, illustration: "records" }}
        maxHeightClassName="max-h-[calc(100vh-260px)]"
        footer={footer}
      />
    </div>
  );
}

function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="grid gap-x-6 gap-y-2 rounded-card border border-border bg-card px-4 py-3 text-sm sm:grid-cols-2 xl:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="font-medium break-words text-foreground">{value || "—"}</p>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- sheets

type LayRow = LayingSheet["rows"][number] & { id: string };
const LAY_COLUMNS: ListColumn<LayRow>[] = [
  { id: "date", header: "Date", width: 110, pin: true, sortable: true, value: (row) => row.date || null, cell: (row) => longDate(row.date) || "—" },
  { id: "location", header: "Location", width: 280, grow: true, isTitle: true, sortable: true, value: (row) => row.location || "—" },
  { id: "reportNo", header: "Report no.", width: 150, sortable: true, value: (row) => row.reportNo || "—" },
  ...(["openCut", "hdd", "coupler", "tee", "saddle", "endcap", "pcc"] as const).map(
    (key) => num({ openCut: "Open cut (m)", hdd: "HDD (m)", coupler: "Coupler", tee: "Tee", saddle: "Saddle", endcap: "Endcap", pcc: "PCC" }[key], key, ((row: LayRow) => row[key])),
  ),
];

function LayingList({ sheet, kind }: { sheet: LayingSheet; kind: "laying" | "commissioning" }) {
  const rows = useMemo(() => sheet.rows.map((row) => ({ ...row, id: row.shotId })), [sheet]);
  const t = sheet.total;
  return (
    <Sheet
      name={`${kind}-${sheet.size}`}
      rows={rows}
      columns={LAY_COLUMNS}
      itemLabel="shot"
      search="Search location or report no..."
      footer={{ __serial__: "TOTAL", openCut: three(t.openCut), hdd: three(t.hdd), coupler: three(t.coupler), tee: three(t.tee), saddle: three(t.saddle), endcap: three(t.endcap), pcc: three(t.pcc) }}
      before={
        <p className="text-sm text-muted-foreground">
          {sheet.size} mm {kind === "laying" ? "laid" : "tested / commissioned"}: <b className="text-foreground tabular-nums">{qty(t.openCut + t.hdd)} m</b> (open cut {qty(t.openCut)} + HDD {qty(t.hdd)})
        </p>
      }
    />
  );
}

function MarkerList({ view }: { view: RaBillView }) {
  type Row = RaBillView["markers"]["rows"][number];
  const columns = useMemo<ListColumn<Row>[]>(
    () => [
      { id: "date", header: "Date", width: 110, pin: true, sortable: true, value: (row) => row.date || null, cell: (row) => longDate(row.date) || "—" },
      { id: "location", header: "Location", width: 240, grow: true, isTitle: true, sortable: true, value: (row) => row.location || "—" },
      ...MARKER_KEYS.map((key: MarkerKey) => num(MARKER_LABELS[key], key, ((row: Row) => row.counts[key]))),
      { id: "latLng", header: "Lat / long", width: 190, value: (row) => row.latLng || "—" },
    ],
    [],
  );
  return (
    <Sheet
      name="markers"
      rows={view.markers.rows}
      columns={columns}
      itemLabel="mark"
      footer={{ __serial__: "TOTAL", ...Object.fromEntries(MARKER_KEYS.map((key) => [key, three(view.markers.total[key])])) }}
    />
  );
}

function FinalList({ view }: { view: RaBillView }) {
  type Row = RaBillView["finalSummary"][number] & { id: string };
  const rows = useMemo<Row[]>(() => view.finalSummary.map((row) => ({ ...row, id: row.size })), [view]);
  const columns: ListColumn<Row>[] = [
    { id: "size", header: "Pipe", width: 90, isTitle: true, value: (row) => `${row.size} mm` },
    { id: "location", header: "Location", width: 320, grow: true, value: (row) => row.location || "—" },
    { id: "reportRange", header: "Report no.", width: 220, value: (row) => row.reportRange || "—" },
    num("Laying (m)", "laying", ((row: Row) => row.laying)),
    num("Testing, commissioning (m)", "commissioning", ((row: Row) => row.commissioning), { width: 190 }),
  ];
  const marks = MARKER_KEYS.filter((key) => view.markers.total[key]);
  return (
    <Sheet
      name="final"
      rows={rows}
      columns={columns}
      itemLabel="size"
      before={
        <Facts
          items={[
            ["Restoration PCC", three(view.measures["restoration.pcc"] ?? 0)],
            ...marks.map((key): [string, ReactNode] => [MARKER_LABELS[key], three(view.markers.total[key])]),
          ]}
        />
      }
    />
  );
}

function SivList({ view }: { view: RaBillView }) {
  type Row = RaBillView["siv"]["rows"][number];
  const used = SIV_MATERIALS.filter(({ key }) => view.siv.total[key]);
  const columns: ListColumn<Row>[] = [
    { id: "date", header: "Date", width: 110, pin: true, sortable: true, value: (row) => row.date || null, cell: (row) => longDate(row.date) || "—" },
    { id: "sivNo", header: "SIV no.", width: 220, isTitle: true, sortable: true, value: (row) => row.sivNo },
    ...used.map(({ key, label }) => num(label.replace(/^MDPE pipe /i, "MDPE ").replace(/^GI pipe /i, "GI "), key, ((row: Row) => row.quantities[key] ?? 0))),
  ];
  return <Sheet name="siv" rows={view.siv.rows} columns={columns} itemLabel="SIV" footer={{ __serial__: "TOTAL", ...Object.fromEntries(used.map(({ key }) => [key, three(view.siv.total[key])])) }} />;
}

function FimList({ view }: { view: RaBillView }) {
  type Row = RaBillView["fim"][number] & { id: string; earlier: number };
  const rows = useMemo<Row[]>(
    () => view.fim.filter((row) => row.issued || row.consumed || row.thisBill).map((row) => ({ ...row, id: row.key, earlier: row.consumed - row.thisBill })),
    [view],
  );
  const columns: ListColumn<Row>[] = [
    { id: "label", header: "Material", width: 220, grow: true, isTitle: true, value: (row) => row.label },
    { id: "unit", header: "Unit", width: 80, value: (row) => row.unit },
    num("Issued (SIV)", "issued", ((row: Row) => row.issued)),
    num("Used in earlier bills", "earlier", ((row: Row) => row.earlier), { width: 160 }),
    num("Used in this bill", "thisBill", ((row: Row) => row.thisBill), { width: 140 }),
    num("Returned", "returned", ((row: Row) => row.returned)),
    {
      id: "balance",
      header: "Balance",
      align: "center",
      width: 130,
      sortable: true,
      value: (row) => row.balance,
      cell: (row) => <span className={cn(row.balance < 0 && "font-semibold text-destructive")}>{qty(row.balance)}</span>,
    },
  ];
  return <Sheet name="fim" rows={rows} columns={columns} itemLabel="material" empty="No material issued or used yet." />;
}

type AopRow = { id: string; code: string; activity: string; stage: string; unit: string; rate: number; previous: number; current: number; cumulative: number; previousAmount: number; currentAmount: number; cumulativeAmount: number; from: "measure" | "typed" | "none" };

function AopList({ view, editable, typed, onType }: { view: RaBillView; editable: boolean; typed: Record<string, number>; onType?: (breakupId: string, value: number | undefined) => void }) {
  const [onlyThisBill, setOnlyThisBill] = useState(false);
  const all = useMemo<AopRow[]>(
    () =>
      view.aom.flatMap(({ item, lines }) =>
        lines.map((line) => ({
          id: line.breakup.id,
          code: item.code,
          activity: item.title,
          stage: `${Math.round(line.breakup.percent * 100)}% · ${line.breakup.label}`,
          unit: item.unit ?? "",
          rate: line.breakupRate,
          previous: line.previous,
          current: line.current,
          cumulative: line.cumulative,
          previousAmount: line.previousAmount,
          currentAmount: line.currentAmount,
          cumulativeAmount: line.cumulativeAmount,
          from: line.currentFrom,
        })),
      ),
    [view],
  );
  const rows = onlyThisBill ? all.filter((row) => row.current || row.currentAmount) : all;
  const columns = useMemo<ListColumn<AopRow>[]>(
    () => [
      { id: "code", header: "Item", width: 70, pin: true, value: (row) => row.code },
      { id: "activity", header: "Activity", width: 300, grow: true, isTitle: true, value: (row) => row.activity },
      { id: "stage", header: "Payment stage", width: 240, value: (row) => row.stage },
      { id: "unit", header: "Unit", width: 70, value: (row) => row.unit },
      num("Rate", "rate", ((row: AopRow) => row.rate), { money: true, width: 110 }),
      num("Previous qty", "previous", ((row: AopRow) => row.previous)),
      {
        id: "current",
        header: "This bill qty",
        align: "center",
        width: 140,
        sortable: true,
        value: (row) => row.current,
        cell: (row) =>
          editable && onType ? (
            <Input
              key={`${row.id}-${typed[row.id] ?? ""}`}
              type="number"
              step="any"
              defaultValue={typed[row.id] ?? ""}
              placeholder={row.from === "measure" ? qty(row.current) : "0"}
              className={cn("h-7 text-center tabular-nums", typed[row.id] !== undefined ? "text-[#c2410c]" : "text-[#1d4ed8]")}
              onBlur={(event) => onType(row.id, event.target.value === "" ? undefined : Number(event.target.value))}
            />
          ) : (
            three(row.current)
          ),
      },
      num("Cumulative qty", "cumulative", ((row: AopRow) => row.cumulative), { width: 130 }),
      num("Previous (Rs.)", "previousAmount", ((row: AopRow) => row.previousAmount), { money: true, width: 140 }),
      num("This bill (Rs.)", "currentAmount", ((row: AopRow) => row.currentAmount), { money: true, width: 140 }),
      num("Cumulative (Rs.)", "cumulativeAmount", ((row: AopRow) => row.cumulativeAmount), { money: true, width: 150 }),
    ],
    [editable, onType, typed],
  );
  return (
    <Sheet
      name="aop"
      rows={rows}
      columns={columns}
      itemLabel="payment stage"
      search="Search item or stage..."
      footer={{ __serial__: "TOTAL", previousAmount: rupees(view.totals.previous), currentAmount: rupees(view.totals.current), cumulativeAmount: rupees(view.totals.cumulative) }}
      before={
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-muted-foreground">
            AOM (quantities) and AOP (amounts) together.{" "}
            {editable ? (
              <>
                Type a quantity to override; blank uses <span className="text-[#1d4ed8]">the app&apos;s work</span>, typed shows <span className="text-[#c2410c]">orange</span>.
              </>
            ) : null}
          </p>
          <Button type="button" size="compact" variant={onlyThisBill ? "default" : "outline"} onClick={() => setOnlyThisBill((current) => !current)}>
            Only lines in this bill
          </Button>
        </div>
      }
    />
  );
}

function MopList({ view }: { view: RaBillView }) {
  type Row = { id: string; label: string; previous: number; current: number; cumulative: number; strong?: boolean };
  const m = view.mop;
  const rows: Row[] = [
    { id: "workDone", label: "Value of work done excl. GST", ...m.workDone },
    { id: "extraWork", label: "Extra work excl. GST", ...m.extraWork },
    { id: "totalWork", label: "Total work done excl. GST", ...m.totalWork, strong: true },
    { id: "sgst", label: `SGST @ ${view.header.gstPercent}%`, ...m.sgst },
    { id: "cgst", label: `CGST @ ${view.header.gstPercent}%`, ...m.cgst },
    { id: "totalInclGst", label: "Total incl. GST", ...m.totalInclGst, strong: true },
    { id: "incomeTaxTds", label: "Income tax TDS", ...m.incomeTaxTds },
    { id: "gstTds", label: "GST TDS", ...m.gstTds },
    { id: "totalDeduction", label: "Total deduction", ...m.totalDeduction },
    { id: "retention", label: "Retention (BOCW)", ...m.retention },
    { id: "retentionRelease", label: "Retention release", ...m.retentionRelease },
    { id: "netPayable", label: "Net payable", ...m.netPayable, strong: true },
  ];
  const money = (pick: (row: Row) => number, id: string, header: string): ListColumn<Row> => ({
    id,
    header,
    align: "center",
    width: 170,
    value: pick,
    cell: (row) => <span className={cn(row.strong && "font-semibold")}>{rupees(pick(row))}</span>,
  });
  const columns: ListColumn<Row>[] = [
    { id: "label", header: "Description", width: 280, grow: true, isTitle: true, value: (row) => row.label },
    money((row) => row.previous, "previous", "Upto previous bill"),
    money((row) => row.current, "current", "This bill"),
    money((row) => row.cumulative, "cumulative", "Cumulative"),
  ];
  return (
    <Sheet
      name="mop"
      rows={rows}
      columns={columns}
      itemLabel="line"
      before={
        <Facts
          items={[
            ["Contract value incl. GST", rupees(m.contractValue)],
            ["Work done (incl. GST) till date", `${rupees(m.totalInclGst.cumulative)} · ${(m.workDonePercent * 100).toFixed(2)}%`],
            ["Net payable in words", view.netWords],
          ]}
        />
      }
    />
  );
}

function GstList({ view }: { view: RaBillView }) {
  const h = view.header;
  return (
    <div className="space-y-3">
      <Facts
        items={[
          ["Invoice to", [h.client, h.clientAddress].filter(Boolean).join(", ")],
          ["Client PAN / GSTIN", [h.clientPan, h.clientGstin].filter(Boolean).join(" / ")],
          ["Our PAN / GSTIN", [h.companyPan, h.companyGstin].filter(Boolean).join(" / ")],
          ["LOA", h.loa],
          ["RO", h.ro],
          ["Invoice", [h.invoiceNo, h.invoiceDate].filter(Boolean).join(" · ")],
        ]}
      />
      <Facts
        items={[
          [h.natureOfWork || "Work done (excl. GST)", rupees(view.gst.taxable)],
          [`CGST @ ${h.gstPercent}%`, rupees(view.gst.cgst)],
          [`SGST @ ${h.gstPercent}%`, rupees(view.gst.sgst)],
          ["Total (incl. GST)", <b key="t">{rupees(view.gst.total)}</b>],
          ["In words", view.gst.words],
        ]}
      />
    </div>
  );
}

// ---------------------------------------------------------------- the view

export function RaBillTables({
  view,
  editable,
  typed,
  onType,
}: {
  view: RaBillView;
  editable: boolean;
  typed: Record<string, number>;
  onType?: (breakupId: string, value: number | undefined) => void;
}) {
  const sizes = view.laying.filter((sheet, index) => sheet.rows.length || view.commissioning[index]?.rows.length || ["32", "63", "90"].includes(sheet.size));
  const tabs = [
    { id: "aop", label: "AOM / AOP" },
    { id: "mop", label: "MOP" },
    { id: "gst", label: "GST invoice" },
    ...sizes.map((sheet) => ({ id: `lay-${sheet.size}`, label: `${sheet.size} mm laying` })),
    ...sizes.map((sheet) => ({ id: `com-${sheet.size}`, label: `${sheet.size} mm commissioning` })),
    { id: "markers", label: "Markers" },
    { id: "final", label: "Final summary" },
    { id: "siv", label: "SIV" },
    { id: "fim", label: "FIM" },
  ];
  const [tab, setTab] = useState("aop");
  const lay = view.laying.find((sheet) => `lay-${sheet.size}` === tab);
  const com = view.commissioning.find((sheet) => `com-${sheet.size}` === tab);
  return (
    <div className="space-y-3">
      <div className="rounded-card border border-border bg-card px-2 pt-1">
        <UnderlineTabs items={tabs} active={tab} onChange={setTab} />
      </div>
      {tab === "aop" ? <AopList view={view} editable={editable} typed={typed} onType={onType} /> : null}
      {tab === "mop" ? <MopList view={view} /> : null}
      {tab === "gst" ? <GstList view={view} /> : null}
      {lay ? <LayingList key={tab} sheet={lay} kind="laying" /> : null}
      {com ? <LayingList key={tab} sheet={com} kind="commissioning" /> : null}
      {tab === "markers" ? <MarkerList view={view} /> : null}
      {tab === "final" ? <FinalList view={view} /> : null}
      {tab === "siv" ? <SivList view={view} /> : null}
      {tab === "fim" ? <FimList view={view} /> : null}
    </div>
  );
}

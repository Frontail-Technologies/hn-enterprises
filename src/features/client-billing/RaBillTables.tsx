"use client";

import { useMemo, useState, type ReactNode } from "react";
import { UnderlineTabs } from "@/components/shared/UnderlineTabs";
import type { TablePrint } from "@/components/shared/table/SectionTablePrint";
import { SectionTable, type SectionColumn, type TableSection } from "@/components/shared/table/SectionTable";
import { TrashIcon } from "@phosphor-icons/react";
import { DeleteConfirmDialog } from "@/components/shared/DeleteConfirmDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { longDate, type LayingSheet, type RaBillView } from "./ra-bill";
import { qty, rupees } from "./sheet-ui";
import { MARKER_KEYS, MARKER_LABELS, SIV_MATERIALS, type MarkerKey, type SivMaterial } from "./types";
import { clientSheetDocument } from "./RaDocuments";

/**
 * The RA bill on screen as report tables: grouped headings (Quantity / Amount, Fittings, Valve
 * chambers...), rows in sections (an SOR item and its payment stages, a road and its shots...) with
 * subtotals, nothing cut (text wraps, columns widen by dragging). The client's exact sheet layout is
 * the Excel view / download.
 */

const three = (value: number) => (value ? qty(value) : "—");
const sum = <T,>(rows: T[], pick: (row: T) => number) => rows.reduce((total, row) => total + pick(row), 0);

function num<T>(id: string, header: string, pick: (row: T) => number, opts: { money?: boolean; width?: number; group?: string } = {}): SectionColumn<T> {
  return { id, header, group: opts.group, align: "center", width: opts.width ?? 110, sort: pick, cell: (row) => (opts.money ? rupees(pick(row)) : three(pick(row))) };
}
/** The same columns' totals over some rows. */
function totals<T>(columns: { id: string; pick: (row: T) => number; money?: boolean }[], rows: T[]) {
  return Object.fromEntries(columns.map(({ id, pick, money }) => [id, money ? rupees(sum(rows, pick)) : three(sum(rows, pick))]));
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

// ---------------------------------------------------------------- AOM / AOP

type AopRow = { id: string; stage: string; percent: number; rate: number; previous: number; current: number; cumulative: number; previousAmount: number; currentAmount: number; cumulativeAmount: number; from: "measure" | "typed" | "none"; search: string };

const AMOUNTS: { id: string; pick: (row: AopRow) => number; money: boolean }[] = [
  { id: "previousAmount", pick: (row) => row.previousAmount, money: true },
  { id: "currentAmount", pick: (row) => row.currentAmount, money: true },
  { id: "cumulativeAmount", pick: (row) => row.cumulativeAmount, money: true },
];

/**
 * AOM (abstract of measurement: quantities, typed here on a draft) or AOP (abstract of payment: the
 * same stages priced, with amounts and subtotals).
 */
function AopTable({
  kind,
  view,
  editable,
  typed,
  onType,
  print,
}: {
  print?: TablePrint;
  kind: "aom" | "aop";
  view: RaBillView;
  editable: boolean;
  typed: Record<string, number>;
  onType?: (breakupId: string, value: number | undefined) => void;
}) {
  const aop = kind === "aop";
  // Default: the items with work on them (previous or this bill); "All items" shows the whole schedule.
  const [show, setShow] = useState<"bill" | "work" | "all">("work");
  const sections = useMemo<TableSection<AopRow>[]>(
    () =>
      view.aom
        .map(({ item, rate, lines }) => {
          const rows = lines
            .map((line) => ({
              id: line.breakup.id,
              stage: line.breakup.label,
              percent: line.breakup.percent,
              rate: line.breakupRate,
              previous: line.previous,
              current: line.current,
              cumulative: line.cumulative,
              previousAmount: line.previousAmount,
              currentAmount: line.currentAmount,
              cumulativeAmount: line.cumulativeAmount,
              from: line.currentFrom,
              search: `${item.code} ${item.title} ${line.breakup.label}`,
            }))
            .filter((row) => show === "all" || (show === "bill" ? row.current || row.currentAmount : row.cumulative || row.cumulativeAmount));
          return {
            id: item.id,
            title: (
              <>
                <span className="text-muted-foreground">{item.code}</span> {item.title}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {item.unit ? `per ${item.unit} · ` : ""}rate {rupees(rate)}
                </span>
              </>
            ),
            summary: aop ? totals<AopRow>(AMOUNTS, rows) : undefined,
            rows,
          };
        })
        .filter((section) => section.rows.length),
    [view, show, aop],
  );
  const columns: SectionColumn<AopRow>[] = [
    {
      id: "stage",
      header: "Item / payment stage",
      width: 440,
      pin: true,
      text: (row) => row.search,
      cell: (row) => (
        <>
          <b className="tabular-nums">{Math.round(row.percent * 100)}%</b> <span className="text-muted-foreground">{row.stage}</span>
        </>
      ),
    },
    ...(aop ? [num<AopRow>("rate", "Stage rate", (row) => row.rate, { money: true })] : []),
    num("previous", "Previous", (row) => row.previous, { group: "Quantity" }),
    {
      id: "current",
      header: "This bill",
      group: "Quantity",
      align: "center",
      width: 120,
      cell: (row) =>
        !aop && editable && onType ? (
          <Input
            key={`${row.id}-${typed[row.id] ?? ""}`}
            type="number"
            step="any"
            defaultValue={typed[row.id] ?? ""}
            placeholder={row.from === "measure" ? qty(row.current) : "0"}
            className={cn("h-7 text-center tabular-nums", typed[row.id] !== undefined ? "text-[#c2410c]" : "placeholder:text-[#1d4ed8]")}
            onBlur={(event) => onType(row.id, event.target.value === "" ? undefined : Number(event.target.value))}
          />
        ) : (
          <b>{three(row.current)}</b>
        ),
    },
    num("cumulative", "Cumulative", (row) => row.cumulative, { group: "Quantity" }),
    ...(aop
      ? [
          num<AopRow>("previousAmount", "Previous", (row) => row.previousAmount, { group: "Amount (Rs.)", money: true, width: 140 }),
          { ...num<AopRow>("currentAmount", "This bill", (row) => row.currentAmount, { group: "Amount (Rs.)", money: true, width: 140 }), cell: (row: AopRow) => <b>{rupees(row.currentAmount)}</b> },
          num<AopRow>("cumulativeAmount", "Cumulative", (row) => row.cumulativeAmount, { group: "Amount (Rs.)", money: true, width: 150 }),
        ]
      : []),
  ];
  return (
    <div className="space-y-3">
      {editable && !aop ? (
        <p className="text-sm text-muted-foreground">
          Type a quantity in <b>This bill</b> to override it; left blank it uses <span className="text-[#1d4ed8]">the app&apos;s work</span>, typed shows <span className="text-[#c2410c]">orange</span>.
        </p>
      ) : null}
      <SectionTable
        print={print}
        storageKey={`ra-bill-${kind}`}
        columns={columns}
        sections={sections}
        searchPlaceholder="Search item or stage..."
        total={aop ? { stage: "TOTAL", previousAmount: rupees(view.totals.previous), currentAmount: rupees(view.totals.current), cumulativeAmount: rupees(view.totals.cumulative) } : undefined}
        toolbar={
          <div className="flex gap-1">
            {(
              [
                ["bill", "This bill"],
                ["work", "With work"],
                ["all", "All items"],
              ] as const
            ).map(([id, label]) => (
              <Button key={id} type="button" size="compact" variant={show === id ? "default" : "outline"} onClick={() => setShow(id)}>
                {label}
              </Button>
            ))}
          </div>
        }
      />
    </div>
  );
}

// ---------------------------------------------------------------- MOP

type MopLine = { id: string; label: string; previous: number; current: number; cumulative: number };

function MopTable({ view, print }: { view: RaBillView; print?: TablePrint }) {
  const m = view.mop;
  const line = (id: "workDone" | "extraWork" | "totalWork" | "sgst" | "cgst" | "totalInclGst" | "incomeTaxTds" | "gstTds" | "totalDeduction" | "retention" | "retentionRelease", label: string): MopLine => ({ id, label, ...m[id] });
  const sub = (row: MopLine) => ({ label: row.label, previous: rupees(row.previous), current: rupees(row.current), cumulative: rupees(row.cumulative) });
  const sections: TableSection<MopLine>[] = [
    { id: "work", title: "Work done", rows: [line("workDone", "Value of work done excl. GST"), line("extraWork", "Extra work excl. GST")], subtotal: sub(line("totalWork", "Total work done excl. GST")) },
    { id: "gst", title: "GST", rows: [line("sgst", `SGST @ ${view.header.gstPercent}%`), line("cgst", `CGST @ ${view.header.gstPercent}%`)], subtotal: sub(line("totalInclGst", "Total incl. GST")) },
    { id: "deduction", title: "Deductions", rows: [line("incomeTaxTds", "Income tax TDS"), line("gstTds", "GST TDS")], subtotal: sub(line("totalDeduction", "Total deduction")) },
    { id: "retention", title: "Retention (BOCW)", rows: [line("retention", "Retention"), line("retentionRelease", "Retention release")] },
  ];
  const columns: SectionColumn<MopLine>[] = [
    { id: "label", header: "Description", width: 320, pin: true, cell: (row) => row.label },
    num("previous", "Upto previous bill", (row) => row.previous, { group: "Amount (Rs.)", money: true, width: 180 }),
    num("current", "This bill", (row) => row.current, { group: "Amount (Rs.)", money: true, width: 180 }),
    num("cumulative", "Cumulative", (row) => row.cumulative, { group: "Amount (Rs.)", money: true, width: 180 }),
  ];
  return (
    <div className="space-y-3">
      <Facts
        items={[
          ["Contract value incl. GST", rupees(m.contractValue)],
          ["Work done (incl. GST) till date", `${rupees(m.totalInclGst.cumulative)} · ${(m.workDonePercent * 100).toFixed(2)}%`],
          ["Net payable in words", view.netWords],
        ]}
      />
      <SectionTable
        print={print}
        storageKey="ra-bill-mop"
        columns={columns}
        sections={sections}
        total={{ label: "NET PAYABLE", previous: rupees(m.netPayable.previous), current: rupees(m.netPayable.current), cumulative: rupees(m.netPayable.cumulative) }}
      />
    </div>
  );
}

// ---------------------------------------------------------------- laying / commissioning

type LayRow = LayingSheet["rows"][number] & { id: string };
const LAY_FIGURES: { id: keyof LayingSheet["total"]; header: string; group: string }[] = [
  { id: "openCut", header: "Open cut", group: "Pipe (m)" },
  { id: "hdd", header: "HDD", group: "Pipe (m)" },
  { id: "coupler", header: "Coupler", group: "Fittings" },
  { id: "tee", header: "Tee", group: "Fittings" },
  { id: "saddle", header: "Saddle", group: "Fittings" },
  { id: "endcap", header: "Endcap", group: "Fittings" },
  { id: "pcc", header: "PCC", group: "Restoration" },
];

function LayingTable({ sheet, kind, print }: { sheet: LayingSheet; kind: "laying" | "commissioning"; print?: TablePrint }) {
  // One section per road / area, its shots under it.
  const sections = useMemo<TableSection<LayRow>[]>(() => {
    const byPlace = new Map<string, LayRow[]>();
    sheet.rows.forEach((row) => {
      const key = row.location || "—";
      byPlace.set(key, [...(byPlace.get(key) ?? []), { ...row, id: row.shotId }]);
    });
    // Roads in the order their first shot was laid.
    return [...byPlace].sort(([, a], [, b]) => (a[0]?.date ?? "").localeCompare(b[0]?.date ?? "")).map(([place, rows]) => ({
      id: place,
      title: (
        <>
          {place} <span className="ml-1 text-xs font-normal text-muted-foreground">{rows.length} shot{rows.length === 1 ? "" : "s"}</span>
        </>
      ),
      summary: totals<LayRow>(LAY_FIGURES.map((figure) => ({ id: figure.id, pick: (row) => row[figure.id] })), rows),
      rows,
    }));
  }, [sheet]);
  const columns: SectionColumn<LayRow>[] = [
    { id: "date", header: "Date", width: 170, pin: true, text: (row) => `${row.location} ${row.reportNo}`, sort: (row) => row.date, cell: (row) => longDate(row.date) || "—" },
    { id: "reportNo", header: "Report no.", width: 160, sort: (row) => row.reportNo, cell: (row) => row.reportNo || "—" },
    ...LAY_FIGURES.map((figure) => num<LayRow>(figure.id, figure.header, (row) => row[figure.id], { group: figure.group, width: 100 })),
  ];
  const t = sheet.total;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {sheet.size} mm {kind === "laying" ? "laid" : "tested / commissioned"}: <b className="text-foreground tabular-nums">{qty(t.openCut + t.hdd)} m</b> (open cut {qty(t.openCut)} + HDD {qty(t.hdd)})
      </p>
      <SectionTable
        print={print}
        storageKey="ra-bill-laying"
        columns={columns}
        sections={sections}
        searchPlaceholder="Search road or report no..."
        empty="No shots in this bill's period."
        total={{ date: "TOTAL", ...Object.fromEntries(LAY_FIGURES.map((figure) => [figure.id, three(t[figure.id])])) }}
      />
    </div>
  );
}

// ---------------------------------------------------------------- markers

const MARKER_GROUPS: Record<MarkerKey, string> = {
  routeMarker: "Markers",
  poleMarker: "Markers",
  chamber1000: "Valve chambers",
  chamber600: "Valve chambers",
  valve32: "PE valves",
  valve63: "PE valves",
  valve90: "PE valves",
  valve125: "PE valves",
};
const MARKER_SHORT: Record<MarkerKey, string> = {
  routeMarker: "Route",
  poleMarker: "Pole",
  chamber1000: "1000×1000",
  chamber600: "600×600",
  valve32: "32 mm",
  valve63: "63 mm",
  valve90: "90 mm",
  valve125: "125 mm",
};

type MarkRow = RaBillView["markers"]["rows"][number];

function MarkerTable({ view, print }: { view: RaBillView; print?: TablePrint }) {
  const sections = useMemo<TableSection<MarkRow>[]>(() => {
    const byPlace = new Map<string, MarkRow[]>();
    [...view.markers.rows].sort((a, b) => a.date.localeCompare(b.date)).forEach((row) => byPlace.set(row.location || "—", [...(byPlace.get(row.location || "—") ?? []), row]));
    return [...byPlace].map(([place, rows]) => ({
      id: place,
      title: place,
      summary: totals<MarkRow>(MARKER_KEYS.map((key) => ({ id: key, pick: (row) => row.counts[key] })), rows),
      rows,
    }));
  }, [view]);
  const columns: SectionColumn<MarkRow>[] = [
    { id: "date", header: "Date", width: 170, pin: true, text: (row) => row.location, sort: (row) => row.date, cell: (row) => longDate(row.date) || "—" },
    ...MARKER_KEYS.map((key) => num<MarkRow>(key, MARKER_SHORT[key], (row) => row.counts[key], { group: MARKER_GROUPS[key], width: 100 })),
    { id: "latLng", header: "Lat / long", width: 200, cell: (row) => row.latLng || "—" },
  ];
  return (
    <SectionTable
      print={print}
      storageKey="ra-bill-markers"
      columns={columns}
      sections={sections}
      searchPlaceholder="Search road..."
      empty="No markers, chambers or valves in this bill's period."
      total={{ date: "TOTAL", ...Object.fromEntries(MARKER_KEYS.map((key) => [key, three(view.markers.total[key])])) }}
    />
  );
}

// ---------------------------------------------------------------- final summary

type FinalRow = RaBillView["finalSummary"][number] & { id: string };

function FinalTable({ view, print }: { view: RaBillView; print?: TablePrint }) {
  const rows: FinalRow[] = view.finalSummary.map((row) => ({ ...row, id: row.size }));
  const columns: SectionColumn<FinalRow>[] = [
    { id: "size", header: "Pipe", width: 90, pin: true, cell: (row) => <b>{row.size} mm</b> },
    { id: "location", header: "Location", width: 360, cell: (row) => row.location || "—" },
    { id: "reportRange", header: "Report no.", width: 230, cell: (row) => row.reportRange || "—" },
    num<FinalRow>("laying", "Laying", (row) => row.laying, { group: "Length (m)", width: 120 }),
    num<FinalRow>("commissioning", "Testing, commissioning", (row) => row.commissioning, { group: "Length (m)", width: 170 }),
  ];
  const marks = MARKER_KEYS.filter((key) => view.markers.total[key]);
  return (
    <div className="space-y-3">
      <SectionTable print={print} storageKey="ra-bill-final" columns={columns} sections={[{ id: "pipes", rows }]} empty="No laying or commissioning in this bill's period." />
      <Facts items={[["Restoration PCC", three(view.measures["restoration.pcc"] ?? 0)], ...marks.map((key): [string, ReactNode] => [MARKER_LABELS[key], three(view.markers.total[key])])]} />
    </div>
  );
}

// ---------------------------------------------------------------- SIV / FIM

const groupOf = (key: SivMaterial) => SIV_MATERIALS.find((material) => material.key === key)?.group ?? "";

type SivRow = RaBillView["siv"]["rows"][number];

/** Material issued: Inventory's PBG receipts and the rows imported from the Excel bill (those can be deleted here). */
function SivTable({ view, onDelete, print }: { view: RaBillView; onDelete?: (id: string) => void; print?: TablePrint }) {
  const used = SIV_MATERIALS;
  const [deleting, setDeleting] = useState<SivRow | null>(null);
  const columns: SectionColumn<SivRow>[] = [
    { id: "date", header: "Date", width: 110, pin: true, text: (row) => row.sivNo, sort: (row) => row.date, cell: (row) => longDate(row.date) || "—" },
    { id: "sivNo", header: "SIV no.", width: 210, pin: true, sort: (row) => row.sivNo, cell: (row) => <b>{row.sivNo}</b> },
    {
      id: "source",
      header: "From",
      width: 130,
      cell: (row) => (
        <span className="inline-flex items-center gap-1.5">
          <Badge variant={row.source === "inventory" ? "secondary" : "outline"}>{row.source === "inventory" ? "Inventory" : "Excel bill"}</Badge>
          {row.source !== "inventory" && onDelete ? (
            <Button type="button" size="icon-xs" variant="ghost" aria-label="Delete SIV" title="Delete this SIV row" onClick={() => setDeleting(row)}>
              <TrashIcon className="text-destructive" />
            </Button>
          ) : null}
        </span>
      ),
    },
    ...used.map(({ key, short, group }) => num<SivRow>(key, short, (row) => row.quantities[key] ?? 0, { group, width: 110 })),
  ];
  return (
    <>
    <DeleteConfirmDialog
      isOpen={Boolean(deleting)}
      onOpenChange={(open) => !open && setDeleting(null)}
      itemName={deleting ? `SIV ${deleting.sivNo}` : "SIV"}
      onConfirm={() => {
        if (deleting && onDelete) onDelete(deleting.id);
        setDeleting(null);
      }}
    />
    <SectionTable
      print={print}
      storageKey="ra-bill-siv"
      columns={columns}
      sections={[{ id: "siv", rows: view.siv.rows }]}
      searchPlaceholder="Search SIV no..."
      empty="No material issued yet."
      total={{ date: "TOTAL", ...Object.fromEntries(used.map(({ key }) => [key, three(view.siv.total[key])])) }}
    />
    </>
  );
}

type FimLine = RaBillView["fim"][number] & { id: string; earlier: number };

function FimTable({ view, print }: { view: RaBillView; print?: TablePrint }) {
  const sections = useMemo<TableSection<FimLine>[]>(() => {
    const rows = view.fim.filter((row) => row.issued || row.consumed || row.thisBill).map((row) => ({ ...row, id: row.key, earlier: row.consumed - row.thisBill }));
    const names = [...new Set(rows.map((row) => groupOf(row.key)))];
    return names.map((name) => ({ id: name, title: name, rows: rows.filter((row) => groupOf(row.key) === name) }));
  }, [view]);
  const columns: SectionColumn<FimLine>[] = [
    { id: "label", header: "Material", width: 230, pin: true, text: (row) => row.label, cell: (row) => row.label },
    { id: "unit", header: "Unit", width: 70, cell: (row) => row.unit },
    num<FimLine>("issued", "Issued (SIV)", (row) => row.issued, { width: 120 }),
    num<FimLine>("earlier", "Earlier bills", (row) => row.earlier, { group: "Used", width: 120 }),
    num<FimLine>("thisBill", "This bill", (row) => row.thisBill, { group: "Used", width: 110 }),
    num<FimLine>("returned", "Returned", (row) => row.returned, { width: 110 }),
    { id: "balance", header: "Balance", align: "center", width: 120, cell: (row) => <b className={cn(row.balance < 0 && "text-destructive")}>{qty(row.balance)}</b> },
  ];
  return <SectionTable print={print} storageKey="ra-bill-fim" columns={columns} sections={sections} empty="No material issued or used yet." />;
}

// ---------------------------------------------------------------- the view

export function RaBillTables({
  view,
  editable,
  typed,
  onType,
  onDeleteSiv,
  projectId,
  templateUrl,
}: {
  view: RaBillView;
  projectId: string;
  templateUrl?: string;
  editable: boolean;
  typed: Record<string, number>;
  onType?: (breakupId: string, value: number | undefined) => void;
  onDeleteSiv?: (id: string) => void;
}) {
  const sizes = view.laying.filter((sheet, index) => sheet.rows.length || view.commissioning[index]?.rows.length || ["32", "63", "90"].includes(sheet.size));
  // In the order of the client's workbook sheets.
  const tabs = [
    { id: "markers", label: "Pole & route marker summary" },
    ...sizes.flatMap((sheet) => [
      { id: `lay-${sheet.size}`, label: `${sheet.size} mm laying` },
      { id: `com-${sheet.size}`, label: `${sheet.size} mm commissioning` },
    ]),
    { id: "final", label: "Final measurement summary" },
    { id: "siv", label: "SIV summary" },
    { id: "fim", label: "FIM" },
    { id: "aom", label: "AOM" },
    { id: "aop", label: "AOP" },
    { id: "mop", label: "MOP" },
  ];
  const [tab, setTab] = useState("markers");
  const lay = view.laying.find((sheet) => `lay-${sheet.size}` === tab);
  const com = view.commissioning.find((sheet) => `com-${sheet.size}` === tab);
  // Print: the client's own sheet when its Excel is saved and the app fills that sheet, else the table.
  const label = (tabs.find((item) => item.id === tab)?.label ?? "").toUpperCase();
  const print: TablePrint = {
    title: label,
    subtitle: `${view.header.raNo}${view.header.periodText ? ` · ${view.header.periodText}` : ""}`,
    fileName: `${view.header.raNo}-${label}`,
    document: templateUrl ? () => clientSheetDocument(tab, view, { projectId, url: templateUrl }) : undefined,
  };
  return (
    <div className="space-y-3">
      <div>
        <UnderlineTabs items={tabs.map((item) => ({ ...item, label: item.label.toUpperCase() }))} active={tab} onChange={setTab} />
      </div>
      {tab === "aom" || tab === "aop" ? <AopTable key={tab} kind={tab} view={view} editable={editable} typed={typed} onType={onType} print={print} /> : null}
      {tab === "mop" ? <MopTable view={view} print={print} /> : null}
      {lay ? <LayingTable key={tab} sheet={lay} kind="laying" print={print} /> : null}
      {com ? <LayingTable key={tab} sheet={com} kind="commissioning" print={print} /> : null}
      {tab === "markers" ? <MarkerTable view={view} print={print} /> : null}
      {tab === "final" ? <FinalTable view={view} print={print} /> : null}
      {tab === "siv" ? <SivTable view={view} onDelete={onDeleteSiv} print={print} /> : null}
      {tab === "fim" ? <FimTable view={view} print={print} /> : null}
    </div>
  );
}

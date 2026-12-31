"use client";

import { useWatch } from "react-hook-form";
import { KeyValueGrid } from "@/components/shared/KeyValueGrid";
import { SectionCard } from "@/components/shared/SectionCard";
import { mdpeQty } from "../../fittings/fittings";
import type { CustomerFormValues } from "../../types/customer.types";

const num = (value: unknown) => {
  // Older sheet imports kept a quantity of 1 as true (and 0 as false).
  if (String(value) === "true") return 1;
  const parsed = Number(String(value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : 0;
};
const typed = (value: unknown) => String(value ?? "").trim() !== "" && (/^(true|false)$/.test(String(value)) || Number.isFinite(Number(String(value).replace(/,/g, "").trim())));
const two = (value: number) => value.toFixed(2);

/**
 * GC Work → what the GC report prints from it and the other tabs, as the form is now: the totals the
 * client's sheet works out (20 mm = under + above, RCC = TF, hard rock = PCC x 0.4 unless typed),
 * the 32 / 63 mm laid (GC Pipeline) and the GC fittings (GC Fittings).
 */
export function GcReportValues() {
  const values = useWatch() as CustomerFormValues;
  const lmc = values.lmcPipelineWork;
  if (!lmc) return null;
  const records = lmc.pipeRecords ?? [];
  const laid = (size: string) => records.filter((record) => record.pipeSize === size).reduce((acc, record) => acc + num(record.lengthMetres), 0);
  const tf = num(lmc.tfHalfInch) + num(lmc.tfOneInch);
  const pcc = typed(lmc.pcc) ? num(lmc.pcc) : null;
  const materials = values.mdpeFittings?.materials ?? {};
  const fitting = (name: string) => mdpeQty(materials, name) || "-";
  const how = (text: string) => <span className="text-xs text-muted-foreground"> ({text})</span>;

  return (
    <SectionCard title="On the GC report">
      <p className="mb-3 text-xs text-muted-foreground">Worked out from the fields above and the other tabs, as the GC report prints them.</p>
      <KeyValueGrid
        columns={3}
        items={[
          { label: "20MM (total)", value: <>{two(num(lmc.fourMetresUnderGc) + num(lmc.fourMetresAboveGc))}{how("Under + Above GC")}</> },
          { label: "32MM", value: <>{two(laid("32 mm"))}{how("GC Pipeline")}</> },
          { label: "63MM", value: <>{laid("63 mm") ? two(laid("63 mm")) : "-"}{how("GC Pipeline")}</> },
          { label: 'TF 1/2"/1"', value: <>{two(tf)}{how('TF 1/2" + TF 1"')}</> },
          { label: "RCC/NALA CROSSING", value: <>{typed(lmc.rccNalaCrossing) ? two(num(lmc.rccNalaCrossing)) : two(tf)}{how(typed(lmc.rccNalaCrossing) ? "typed" : "= TF")}</> },
          { label: "HARD ROCK (Cu M)", value: <>{typed(lmc.hardRock) ? two(num(lmc.hardRock)) : pcc != null ? two(pcc * 0.4) : "-"}{how(typed(lmc.hardRock) ? "typed" : pcc != null ? "PCC x 0.4" : "PCC blank: project default x 0.4")}</> },
          { label: "COUPLER 32/20MM", value: <>{fitting("REDUCER COUPLER 32X20")}{how("GC Fittings")}</> },
          { label: "SAD 32/20MM", value: <>{fitting("SADDLE 32X20")}{how("GC Fittings")}</> },
          { label: "SAD 63/20MM", value: <>{fitting("SADDLE 63X20")}{how("GC Fittings")}</> },
          { label: "TEE 32/20MM", value: <>{fitting("TEE 32X20")}{how("GC Fittings")}</> },
        ]}
      />
    </SectionCard>
  );
}

"use client";

import { useState } from "react";
import { DatePicker } from "@/components/shared/DatePicker";
import { FormField } from "@/components/shared/FormField";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { LmcPipeSize, LmcPipeSizeRecord, LmcPipelineWork } from "../../types/customer.types";
import { LmcPipelineForm } from "./LmcPipelineForm";

/** The main pipe sizes a customer's connection is taken from (90 / 125 mm are MDPE lines). */
const SIZES: LmcPipeSize[] = ["32 mm", "63 mm"];
const filled = (record: LmcPipeSizeRecord) => Boolean(String(record.lengthMetres ?? "").trim());

/**
 * GC → Pipeline: the 32 / 63 mm laid for the connection and one laying / testing / purging date
 * (stored in the pipe records as before; the stages follow the dates). Other sizes and each
 * record's own dates / photos stay under "All pipe records".
 */
export function GcPipelineForm({ values, onChange, customerId }: { values: LmcPipelineWork; onChange: (values: LmcPipelineWork) => void; customerId?: string }) {
  const records = values.pipeRecords ?? [];
  const recordOf = (size: LmcPipeSize) => records.find((record) => record.pipeSize === size);
  const withLength = records.filter(filled);
  const firstDate = (key: "layingDate" | "testingDate" | "purgingDate") => (withLength.find((record) => record[key]) ?? records.find((record) => record[key]))?.[key] ?? "";
  const others = records.filter((record) => !SIZES.includes(record.pipeSize) && (filled(record) || record.evidence.length));
  const [showAll, setShowAll] = useState(false);

  const stagesOf = (record: LmcPipeSizeRecord): LmcPipeSizeRecord => ({
    ...record,
    layingStatus: record.layingDate ? "Laying Completed" : filled(record) ? "In Progress" : record.layingStatus,
    testingStatus: record.testingDate ? "Testing Passed" : record.testingStatus,
    purgingStatus: record.purgingDate ? "Purging Completed" : record.purgingStatus,
  });
  const setLength = (size: LmcPipeSize, length: string) => {
    const dates = { layingDate: firstDate("layingDate"), testingDate: firstDate("testingDate"), purgingDate: firstDate("purgingDate") };
    onChange({
      ...values,
      pipeRecords: records.map((record) => (record.pipeSize === size ? stagesOf({ ...record, lengthMetres: length, ...(length ? dates : {}) }) : record)),
    });
  };
  const setDate = (key: "layingDate" | "testingDate" | "purgingDate", date: string) => {
    // One date for the connection: every size laid gets it.
    onChange({ ...values, pipeRecords: records.map((record) => (filled(record) ? stagesOf({ ...record, [key]: date }) : record)) });
  };

  return (
    <div className="space-y-4">
      <SectionCard title="GC Pipeline">
        <p className="-mt-1 mb-3 text-xs text-muted-foreground">The main pipe the connection is taken from. The 20 mm service is GC Work (4 MTR Under + Above GC).</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {SIZES.map((size) => (
            <FormField key={size} label={`${size.replace(" mm", "")} MM length (m)`}>
              <Input type="number" min={0} step="any" inputMode="decimal" className="h-9" value={recordOf(size)?.lengthMetres ?? ""} disabled={!recordOf(size)} onChange={(event) => setLength(size, event.target.value)} />
            </FormField>
          ))}
          <FormField label="Laying date">
            <DatePicker value={firstDate("layingDate")} onChange={(date) => setDate("layingDate", date ?? "")} />
          </FormField>
          <FormField label="Testing date">
            <DatePicker value={firstDate("testingDate")} onChange={(date) => setDate("testingDate", date ?? "")} />
          </FormField>
          <FormField label="Purging date">
            <DatePicker value={firstDate("purgingDate")} onChange={(date) => setDate("purgingDate", date ?? "")} />
          </FormField>
        </div>
        {!withLength.length ? <p className="mt-2 text-xs text-muted-foreground">Fill a length first; the dates go on the sizes laid.</p> : null}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {others.length ? <span>Also on record: {others.map((record) => `${record.pipeSize}${filled(record) ? ` ${record.lengthMetres} m` : ""}`).join(", ")}.</span> : null}
          <Button type="button" size="sm" variant="ghost" className="ml-auto" onClick={() => setShowAll((current) => !current)}>
            {showAll ? "Hide all pipe records" : "All pipe records (each size, photos)"}
          </Button>
        </div>
      </SectionCard>
      {showAll ? <LmcPipelineForm values={values} onChange={onChange} customerId={customerId} /> : null}
    </div>
  );
}

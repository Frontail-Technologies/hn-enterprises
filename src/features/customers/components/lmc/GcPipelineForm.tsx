"use client";

import { DatePicker } from "@/components/shared/DatePicker";
import { FormField } from "@/components/shared/FormField";
import { SectionCard } from "@/components/shared/SectionCard";
import { ImageUploadPreview, type ImagePreviewItem } from "@/components/shared/ImageUploadPreview";
import { Input } from "@/components/ui/input";
import type { LmcPipeSize, LmcPipeSizeRecord, LmcPipelineWork } from "../../types/customer.types";
import { evidenceFilesToFormImages, formImagesToEvidenceFiles } from "../../mappers/evidence.mapper";

/** The main pipe sizes laid for a customer's connection (20 mm is GC Work). */
const SIZES: LmcPipeSize[] = ["32 mm", "63 mm", "90 mm", "125 mm"];
const filled = (record: LmcPipeSizeRecord) => Boolean(String(record.lengthMetres ?? "").trim());

/**
 * GC → Pipeline: the 32 / 63 / 90 / 125 mm laid for the connection, one laying / testing / purging
 * date and the photos (stored in the pipe records as before; the stages follow the dates).
 */
export function GcPipelineForm({ values, onChange, customerId }: { values: LmcPipelineWork; onChange: (values: LmcPipelineWork) => void; customerId?: string }) {
  const records = values.pipeRecords ?? [];
  const recordOf = (size: LmcPipeSize) => records.find((record) => record.pipeSize === size);
  const withLength = records.filter(filled);
  const firstDate = (key: "layingDate" | "testingDate" | "purgingDate") => (withLength.find((record) => record[key]) ?? records.find((record) => record[key]))?.[key] ?? "";
  const others = records.filter((record) => !SIZES.includes(record.pipeSize) && filled(record));
  // Photos: every record's shown together; new ones go on the first size laid (else 32 mm).
  const holder = records.find((record) => SIZES.includes(record.pipeSize) && filled(record)) ?? recordOf("32 mm") ?? records[0];
  const photos = records.flatMap((record) => evidenceFilesToFormImages(record.evidence));
  const setPhotos = (images: ImagePreviewItem[]) => {
    const known = new Set(records.flatMap((record) => record.evidence.map((file) => file.id)));
    const added = images.filter((image) => !known.has(image.id));
    onChange({
      ...values,
      pipeRecords: records.map((record) => {
        const own = images.filter((image) => record.evidence.some((file) => file.id === image.id));
        return { ...record, evidence: formImagesToEvidenceFiles(record.id === holder?.id ? [...own, ...added] : own) };
      }),
    });
  };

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
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SIZES.map((size) => (
            <FormField key={size} label={`${size.replace(" mm", "")} MM LENGTH (M)`}>
              <Input type="number" min={0} step="any" inputMode="decimal" className="h-9" value={recordOf(size)?.lengthMetres ?? ""} disabled={!recordOf(size)} onChange={(event) => setLength(size, event.target.value)} />
            </FormField>
          ))}
          <FormField label="LAYING DATE">
            <DatePicker value={firstDate("layingDate")} onChange={(date) => setDate("layingDate", date ?? "")} />
          </FormField>
          <FormField label="TESTING DATE">
            <DatePicker value={firstDate("testingDate")} onChange={(date) => setDate("testingDate", date ?? "")} />
          </FormField>
          <FormField label="PURGING DATE">
            <DatePicker value={firstDate("purgingDate")} onChange={(date) => setDate("purgingDate", date ?? "")} />
          </FormField>
        </div>
        {!withLength.length ? <p className="mt-2 text-xs text-muted-foreground">Fill a length first; the dates go on the sizes laid.</p> : null}
        {others.length ? <p className="mt-2 text-xs text-muted-foreground">Also on record: {others.map((record) => `${record.pipeSize} ${record.lengthMetres} m`).join(", ")}.</p> : null}
        <div className="mt-4">
          <FormField label="GC PIPELINE PHOTOS">
            <ImageUploadPreview className="min-w-0" images={photos} onChange={setPhotos} module="customers" recordId={customerId} />
          </FormField>
        </div>
      </SectionCard>
    </div>
  );
}

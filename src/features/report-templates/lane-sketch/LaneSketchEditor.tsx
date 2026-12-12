"use client";

import { useMemo, useState } from "react";
import { ArrowDownIcon, ArrowUpIcon, FloppyDiskIcon, MapPinIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { FormField } from "@/components/shared/FormField";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { resolveFileUrl } from "@/lib/upload";
import { pictureToDataUrl } from "../components/BatchReport";
import { useSaveReportBatch } from "../hooks/useReportBatches";
import { MDPE_SIZES } from "../layout/fields";
import { resolveBatchReportData, type ReportBatchRecord } from "../layout/resolve";
import { fetchBatchCustomers } from "../services/report-templates.service";
import { customerGps, drawsLaneSketch, orderByGps, type LaneFlow, type LaneSide, type LaneSketch } from "./lane-sketch";
import { LaneSketchSvg } from "./LaneSketchSvg";

/** The PDF's sketch box (A4 landscape content width x the GCD PE drawing block). */
const BOX = { width: 796, height: 316 };

const FLOWS: { value: LaneFlow; label: string }[] = [
  { value: "right", label: "Left to right →" },
  { value: "left", label: "← Right to left" },
  { value: "none", label: "No flow arrows" },
];

/**
 * A GCD PE report's lane sketch: drawn from the report's customers (one house each, in order
 * along the lane), or a photo / scan. Belongs to the lane's report, not to one customer.
 */
export function LaneSketchEditor({ batch, onClose }: { batch: ReportBatchRecord; onClose: () => void }) {
  const customersQuery = useQuery({
    queryKey: ["report-batch-customers", batch.id, batch.customerIds.join(",")],
    queryFn: () => fetchBatchCustomers(batch.customerIds),
  });
  const customers = useMemo(() => customersQuery.data ?? [], [customersQuery.data]);
  const save = useSaveReportBatch(batch.projectId);
  const [sketch, setSketch] = useState<LaneSketch>(() => ({
    ...((batch.inputs?.laneSketch as LaneSketch | undefined) ?? {}),
    mode: drawsLaneSketch(batch.inputs) ? "auto" : "upload",
  }));
  const [picture, setPicture] = useState(typeof batch.inputs?.sketch === "string" ? batch.inputs.sketch : "");
  const [reading, setReading] = useState(false);

  // The same data the PDF prints, from the sketch as edited here.
  const view = useMemo(
    () => (customers.length ? resolveBatchReportData({ name: batch.name, inputs: { ...batch.inputs, laneSketch: { ...sketch, mode: "auto" } } }, customers).laneSketch : undefined),
    [batch.inputs, batch.name, customers, sketch],
  );
  const houses = view?.houses ?? [];
  const byId = new Map(customers.map((customer) => [customer.id, customer]));
  const withoutGps = customers.filter((customer) => !customerGps(customer)).length;

  const setHouses = (next: typeof houses) => setSketch((current) => ({ ...current, houses: next }));
  const move = (index: number, by: number) => {
    const next = [...houses];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    setHouses(next);
  };
  const patchHouse = (index: number, patch: { side?: LaneSide; label?: string }) => setHouses(houses.map((house, i) => (i === index ? { ...house, ...patch } : house)));
  const sortByGps = () => {
    const order = orderByGps(customers).map((customer) => customer.id);
    setHouses([...houses].sort((a, b) => order.indexOf(a.customerId) - order.indexOf(b.customerId)));
  };

  async function pick(files: File[]) {
    if (!files[0]) return;
    setReading(true);
    try {
      setPicture(await pictureToDataUrl(files[0], 1600));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't read the picture");
    } finally {
      setReading(false);
    }
  }

  async function submit() {
    if (sketch.mode === "upload" && !picture) {
      toast.error("Choose the photo / scan, or draw the sketch from the customers");
      return;
    }
    const laneSketch: LaneSketch = { ...sketch, houses: houses.map(({ customerId, side, label }) => ({ customerId, side, label })) };
    await save.mutateAsync({ id: batch.id, templateId: batch.templateId, kind: batch.kind, name: batch.name, customerIds: batch.customerIds, inputs: { ...batch.inputs, laneSketch, sketch: picture } });
    toast.success("Lane sketch saved");
    onClose();
  }

  return (
    <Sheet open onOpenChange={(next) => !next && !save.isPending && onClose()}>
      <SheetContent className="!w-[min(80rem,calc(100vw-1rem))] !max-w-none gap-0 border-l-0 shadow-none">
        <SheetHeader className="border-b border-border/70 px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pr-8">
            <div>
              <SheetTitle>Lane sketch</SheetTitle>
              <SheetDescription>
                {batch.name} · {batch.customerIds.length} customers · printed on the GCD PE report
              </SheetDescription>
            </div>
            <Button type="button" size="sm" disabled={save.isPending || !customers.length} onClick={() => void submit().catch(() => undefined)}>
              <FloppyDiskIcon size={14} /> {save.isPending ? "Saving..." : "Save"}
            </Button>
          </div>
        </SheetHeader>
        {customersQuery.isLoading ? (
          <div className="grid flex-1 place-items-center">
            <LoadingSpinner />
          </div>
        ) : customersQuery.isError ? (
          <p className="p-6 text-sm text-muted-foreground">Couldn&apos;t load the report&apos;s customers.</p>
        ) : (
          <div className="grid min-h-0 flex-1 gap-0 overflow-hidden lg:grid-cols-[360px_1fr]">
            <div className="space-y-4 overflow-y-auto border-r border-border p-4">
              <FormField label="Sketch">
                <Select value={sketch.mode ?? "auto"} onValueChange={(value) => value && setSketch((current) => ({ ...current, mode: value as LaneSketch["mode"] }))}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Draw from the customers</SelectItem>
                    <SelectItem value="upload">Photo / scan</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>

              {sketch.mode === "upload" ? (
                <div className="space-y-3">
                  <FileDropzone accept="image/*" busy={reading} label={picture ? "Change photo / scan" : "Choose photo / scan"} hint="JPG or PNG of the lane sketch" onFiles={(files) => void pick(files)} />
                  {picture ? (
                    <Button type="button" size="sm" variant="ghost" onClick={() => setPicture("")}>
                      Remove picture
                    </Button>
                  ) : null}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <FormField label="Lane name" className="col-span-2">
                      <Input className="h-9" value={sketch.laneName ?? ""} placeholder={batch.name} onChange={(event) => setSketch((current) => ({ ...current, laneName: event.target.value }))} />
                    </FormField>
                    <FormField label="Pipe size">
                      <Select value={sketch.pipeSize || "auto"} onValueChange={(value) => value && setSketch((current) => ({ ...current, pipeSize: value === "auto" ? undefined : String(value) }))}>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="auto">From the customers{view?.pipeSize ? ` (${view.pipeSize})` : ""}</SelectItem>
                          {MDPE_SIZES.map((size) => (
                            <SelectItem key={size.key} value={size.key}>
                              {size.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormField>
                    <FormField label="Gas flow">
                      <Select value={sketch.flow ?? "right"} onValueChange={(value) => value && setSketch((current) => ({ ...current, flow: value as LaneFlow }))}>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {FLOWS.map((flow) => (
                            <SelectItem key={flow.value} value={flow.value}>
                              {flow.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FormField>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Houses, left to right</p>
                      <Button type="button" size="sm" variant="outline" onClick={sortByGps}>
                        <MapPinIcon size={14} /> Order by GPS
                      </Button>
                    </div>
                    {withoutGps ? (
                      <p className="text-xs text-muted-foreground">
                        {withoutGps} customer{withoutGps === 1 ? " has" : "s have"} no survey GPS: placed at the end, move them with the arrows.
                      </p>
                    ) : null}
                    {houses.map((house, index) => {
                      const customer = byId.get(house.customerId);
                      return (
                        <div key={house.customerId} className="space-y-1.5 rounded-lg border border-border p-2">
                          <div className="flex items-center gap-1.5">
                            <span className="w-5 text-right text-xs tabular-nums text-muted-foreground">{index + 1}</span>
                            <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={customer?.customerConnection?.fullAddress}>
                              {customer?.customerConnection?.trBpNo || "-"} · {customer?.customerConnection?.customerName || "No name"}
                            </p>
                            <Button type="button" size="icon-xs" variant="ghost" aria-label="Move left" disabled={index === 0} onClick={() => move(index, -1)}>
                              <ArrowUpIcon />
                            </Button>
                            <Button type="button" size="icon-xs" variant="ghost" aria-label="Move right" disabled={index === houses.length - 1} onClick={() => move(index, 1)}>
                              <ArrowDownIcon />
                            </Button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Input className="h-8 min-w-0 flex-1" aria-label="Label" value={house.label} onChange={(event) => patchHouse(index, { label: event.target.value })} />
                            <Select value={house.side} onValueChange={(value) => value && patchHouse(index, { side: value as LaneSide })}>
                              <SelectTrigger size="sm" className="w-[104px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="above">Above</SelectItem>
                                <SelectItem value="below">Below</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
            <div className="overflow-auto bg-muted/40 p-4">
              <div className="mx-auto max-w-5xl rounded-sm border border-border bg-white shadow-card">
                {sketch.mode === "upload" ? (
                  picture ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a data URL picked here.
                    <img src={picture.startsWith("data:") ? picture : resolveFileUrl(picture)} alt="Lane sketch" className="aspect-[796/316] w-full object-contain" />
                  ) : (
                    <div className="grid aspect-[796/316] place-items-center text-sm text-muted-foreground">No picture yet</div>
                  )
                ) : view ? (
                  <LaneSketchSvg view={view} width={BOX.width} height={BOX.height} className="block h-auto w-full" />
                ) : null}
              </div>
              <p className="mt-2 text-center text-xs text-muted-foreground">As printed on the report (A4 landscape).</p>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

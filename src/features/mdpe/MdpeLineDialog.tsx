"use client";

import { useState } from "react";
import { DatePicker } from "@/components/shared/DatePicker";
import { FormField } from "@/components/shared/FormField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSaveMdpeLine } from "./useMdpe";
import { MDPE_PIPE_SIZES, type MdpeLine, type MdpePipeSize } from "./types";

const numberOrNull = (value: string) => (value.trim() && Number.isFinite(Number(value)) ? Number(value) : null);

/** Add or edit an MDPE line (a road / section of the network). */
export function MdpeLineDialog({
  projectId,
  line,
  open,
  onOpenChange,
  onSaved,
}: {
  projectId: string;
  line?: MdpeLine | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (line: MdpeLine) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {/* Keyed so the form starts from the line each time it opens. */}
        {open ? <LineForm key={line?.id ?? "new"} projectId={projectId} line={line} onDone={(saved) => {
              if (saved) onSaved?.(saved);
              onOpenChange(false);
            }} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function LineForm({ projectId, line, onDone }: { projectId: string; line?: MdpeLine | null; onDone: (saved?: MdpeLine) => void }) {
  const save = useSaveMdpeLine(projectId);
  const [form, setForm] = useState({
    name: line?.name ?? "",
    location: line?.location ?? "",
    area: line?.area ?? "",
    pipeSize: (line?.pipeSize ?? "") as MdpePipeSize | "",
    totalLengthMetres: line?.totalLengthMetres ?? "",
    hddLengthMetres: line?.hddLengthMetres ?? "",
    poNumber: line?.poNumber ?? "",
    poDate: line?.poDate ?? "",
  });
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));

  const submit = async () => {
    const saved = await save.mutateAsync({
      id: line?.id,
      name: form.name.trim(),
      location: form.location,
      area: form.area,
      pipeSize: form.pipeSize,
      totalLengthMetres: numberOrNull(form.totalLengthMetres),
      hddLengthMetres: numberOrNull(form.hddLengthMetres),
      poNumber: form.poNumber,
      poDate: form.poDate,
    });
    onDone(saved);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{line ? "Edit MDPE line" : "Add MDPE line"}</DialogTitle>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Road / section name" required className="col-span-2">
          <Input autoFocus value={form.name} placeholder="e.g. VIP Road, Six Mile" onChange={(event) => set({ name: event.target.value })} />
        </FormField>
        <FormField label="Location">
          <Input value={form.location} onChange={(event) => set({ location: event.target.value })} />
        </FormField>
        <FormField label="Area">
          <Input value={form.area} onChange={(event) => set({ area: event.target.value })} />
        </FormField>
        <FormField label="Pipe size">
          <Select value={form.pipeSize} onValueChange={(value) => set({ pipeSize: (value ?? "") as MdpePipeSize | "" })}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Pick" />
            </SelectTrigger>
            <SelectContent>
              {MDPE_PIPE_SIZES.map((size) => (
                <SelectItem key={size} value={size}>
                  {size} mm
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Total length (m)">
          <Input inputMode="decimal" value={form.totalLengthMetres} onChange={(event) => set({ totalLengthMetres: event.target.value })} />
        </FormField>
        <FormField label="HDD length (m)">
          <Input inputMode="decimal" value={form.hddLengthMetres} onChange={(event) => set({ hddLengthMetres: event.target.value })} />
        </FormField>
        <FormField label="PO / LOA no." helper="Printed as LOA NO on the HDD sheet and P.O.NO. on the AS GRAPH">
          <Input value={form.poNumber} onChange={(event) => set({ poNumber: event.target.value })} />
        </FormField>
        <FormField label="PO date" className="col-span-2">
          <DatePicker value={form.poDate} onChange={(poDate) => set({ poDate })} />
        </FormField>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={save.isPending} onClick={() => onDone()}>
          Cancel
        </Button>
        <Button type="button" disabled={!form.name.trim() || save.isPending} onClick={() => void submit().catch(() => undefined)}>
          {save.isPending ? "Saving..." : line ? "Save" : "Add line"}
        </Button>
      </DialogFooter>
    </>
  );
}

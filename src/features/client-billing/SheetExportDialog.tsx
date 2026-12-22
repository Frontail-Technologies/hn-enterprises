"use client";

import { useState } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/shared/FormField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useRaBills } from "./useClientBilling";

/** Asks for the RA bill no. (latest bill's by default) and measurement sheet no. printed on a sheet. */
export function SheetExportDialog({
  projectId,
  title,
  description,
  onClose,
  onExport,
}: {
  projectId: string;
  title: string;
  description: string;
  onClose: () => void;
  onExport: (raNo: string, sheetNo: string) => Promise<void>;
}) {
  const { data: bills = [] } = useRaBills(projectId);
  const [raNo, setRaNo] = useState<string | null>(null);
  const [sheetNo, setSheetNo] = useState("01");
  const [busy, setBusy] = useState(false);
  const shown = raNo ?? bills[0]?.raNo ?? "";
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
          <FormField label="RA bill no.">
            <Input className="h-9" value={shown} placeholder="RO-01 OF RA-10" onChange={(event) => setRaNo(event.target.value)} />
          </FormField>
          <FormField label="Measurement sheet">
            <Input className="h-9" value={sheetNo} onChange={(event) => setSheetNo(event.target.value)} />
          </FormField>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              onExport(shown.trim(), sheetNo.trim() || "01")
                .then(onClose)
                .catch((error: Error) => toast.error(error.message || "Couldn't make the Excel file"))
                .finally(() => setBusy(false));
            }}
          >
            {busy ? "Exporting..." : "Export"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

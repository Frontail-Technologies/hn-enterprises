"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { GcDrawingAction } from "../../types/customer-bulk.types";

const CHOICES: { value: GcDrawingAction; label: string; detail: string }[] = [
  { value: "remove", label: "Remove the drawing", detail: "The GC report prints an empty drawing box. What was drawn is kept, so it can be brought back." },
  { value: "restore", label: "Bring back removed drawings", detail: "As they were, hand changes included." },
  { value: "auto", label: "Back to the automatic drawing", detail: "Drawn from the customer's GC details again. Changes made by hand are dropped." },
];

/** The selected customers' GC drawings (the sketch on the GC report), all at once. */
export function BulkGcDrawingDialog({
  open,
  onOpenChange,
  selectedCount,
  isSubmitting,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedCount: number;
  isSubmitting: boolean;
  onSubmit: (action: GcDrawingAction) => void;
}) {
  const [action, setAction] = useState<GcDrawingAction>("remove");
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setAction("remove");
  }
  const people = `${selectedCount} customer${selectedCount === 1 ? "" : "s"}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>GC drawing of {people}</DialogTitle>
          <DialogDescription>For each customer&apos;s own GC report. Group reports keep their drawing.</DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label="GC drawing" className="space-y-2">
          {CHOICES.map((choice) => (
            <button
              key={choice.value}
              type="button"
              role="radio"
              aria-checked={action === choice.value}
              disabled={isSubmitting}
              onClick={() => setAction(choice.value)}
              className={cn("w-full rounded-lg border px-3 py-2 text-left transition-colors", action === choice.value ? "border-primary bg-primary/5" : "border-border hover:bg-muted")}
            >
              <span className="block text-sm font-medium text-foreground">{choice.label}</span>
              <span className="block text-xs text-muted-foreground">{choice.detail}</span>
            </button>
          ))}
        </div>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" disabled={isSubmitting} />}>Cancel</DialogClose>
          <Button type="button" variant={action === "remove" ? "destructive" : "default"} disabled={isSubmitting} onClick={() => onSubmit(action)}>
            {isSubmitting ? "Working..." : action === "remove" ? `Remove from ${people}` : action === "restore" ? "Bring back" : "Make automatic"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

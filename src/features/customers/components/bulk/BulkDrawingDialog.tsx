"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { DrawingAction, DrawingKind } from "../../types/customer-bulk.types";

const KINDS: { value: DrawingKind; label: string; about: string }[] = [
  { value: "gi", label: "GI drawing", about: "The isometric drawing on the job card and GI reports." },
  { value: "gc", label: "GC drawing", about: "The sketch on each customer's own GC report. Group reports keep their drawing." },
];

const CHOICES: Record<DrawingKind, { value: DrawingAction; label: string; detail: string }[]> = {
  gi: [
    { value: "remove", label: "Remove the drawing", detail: "The reports print an empty drawing box. The drawing is kept, so it can be brought back, and stock doesn't change." },
    { value: "restore", label: "Bring back removed drawings", detail: "As they were." },
  ],
  gc: [
    { value: "remove", label: "Remove the drawing", detail: "The GC report prints an empty drawing box. What was drawn is kept, so it can be brought back." },
    { value: "restore", label: "Bring back removed drawings", detail: "As they were, hand changes included." },
    { value: "auto", label: "Back to the automatic drawing", detail: "Drawn from the customer's GC details again. Changes made by hand are dropped." },
  ],
};

/** The selected customers' GI or GC drawings, all at once. */
export function BulkDrawingDialog({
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
  onSubmit: (kind: DrawingKind, action: DrawingAction) => void;
}) {
  const [kind, setKind] = useState<DrawingKind>("gi");
  const [action, setAction] = useState<DrawingAction>("remove");
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setKind("gi");
      setAction("remove");
    }
  }
  const people = `${selectedCount} customer${selectedCount === 1 ? "" : "s"}`;
  const label = kind === "gi" ? "GI" : "GC";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Drawings of {people}</DialogTitle>
          <DialogDescription>{KINDS.find((item) => item.value === kind)?.about}</DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label="Which drawing" className="grid grid-cols-2 gap-1.5">
          {KINDS.map((item) => (
            <Button
              key={item.value}
              type="button"
              role="radio"
              aria-checked={kind === item.value}
              variant={kind === item.value ? "default" : "outline"}
              disabled={isSubmitting}
              onClick={() => {
                setKind(item.value);
                setAction("remove");
              }}
            >
              {item.label}
            </Button>
          ))}
        </div>
        <div role="radiogroup" aria-label="What to do" className="space-y-2">
          {CHOICES[kind].map((choice) => (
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
          <Button type="button" variant={action === "remove" ? "destructive" : "default"} disabled={isSubmitting} onClick={() => onSubmit(kind, action)}>
            {isSubmitting ? "Working..." : action === "remove" ? `Remove ${label} drawing of ${people}` : action === "restore" ? `Bring back ${label} drawings` : "Make automatic"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

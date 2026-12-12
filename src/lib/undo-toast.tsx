"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-client";

/** Seconds the Undo button stays (the server allows 2 minutes; the toast is the short window). */
const UNDO_SECONDS = 10;

type UndoOptions = {
  /** What happened, e.g. "Bill BILL-001 deleted". */
  message: string;
  /** Puts it back. */
  undo: () => Promise<unknown>;
  /** After a successful undo (refresh the lists). */
  onUndone?: () => void;
  seconds?: number;
};

function UndoToast({ id, message, seconds, onUndo }: { id: string | number; message: string; seconds: number; onUndo: () => void }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const timer = setInterval(() => setLeft((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (left === 0) toast.dismiss(id);
  }, [left, id]);

  return (
    <div className="w-[340px] overflow-hidden rounded-lg border border-border bg-card shadow-floating">
      <div className="flex items-center gap-3 px-4 py-3">
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{message}</p>
        <button
          type="button"
          onClick={onUndo}
          className="shrink-0 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Undo ({left}s)
        </button>
      </div>
      {/* Shrinks over the seconds left. */}
      <div className="h-1 bg-muted">
        <div className="h-full bg-primary transition-[width] duration-1000 ease-linear" style={{ width: `${(left / seconds) * 100}%` }} />
      </div>
    </div>
  );
}

/** A toast with an Undo button and a countdown; Undo calls `undo` and says how it went. */
export function showUndoToast({ message, undo, onUndone, seconds = UNDO_SECONDS }: UndoOptions) {
  toast.custom(
    (id) => (
      <UndoToast
        id={id}
        message={message}
        seconds={seconds}
        onUndo={() => {
          toast.dismiss(id);
          void undo()
            .then(() => {
              toast.success("Undone");
              onUndone?.();
            })
            .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Unable to undo"));
        }}
      />
    ),
    { duration: (seconds + 1) * 1000 },
  );
}

/** Undo of a delete that went to the Recycle Bin (by the deleted records' ids). */
export const undoDelete = (entityIds: string[]) => apiRequest("/recycle-bin/undo", { method: "POST", body: JSON.stringify({ entityIds }) });

"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSetSectionCompletion } from "../../queries/useCustomerMutations";
import type { CompletionSectionKey, SectionCompletionResult } from "../../types/customer.types";

const COMPLETION_LABEL: Record<SectionCompletionResult["status"], string> = {
  NOT_STARTED: "Not Started",
  IN_PROGRESS: "In Progress",
  DONE: "Done",
};

export function SectionCompletionActions({
  customerId,
  sectionKey,
  sectionLabel,
  result,
  waiting = false,
  beforeComplete,
  completeLabel = "Mark Complete",
}: {
  customerId: string;
  sectionKey: CompletionSectionKey;
  sectionLabel: string;
  result?: SectionCompletionResult;
  /** Waiting for approval: Approve marks it complete, so there is no second button for that. */
  waiting?: boolean;
  /** Runs before marking complete (the edit page saves its changes first); false: don't mark. */
  beforeComplete?: () => Promise<boolean>;
  completeLabel?: string;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const mutation = useSetSectionCompletion(customerId, sectionLabel);
  const isDone = result?.status === "DONE";
  if (waiting || (isDone && result?.byData)) return <SectionStatusBadge result={result} />;

  return (
    <div className="flex items-center gap-2">
      <SectionStatusBadge result={result} />
      {isDone ? (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={mutation.isPending}
            onClick={() => setConfirmOpen(true)}
          >
            Reopen
          </Button>
          <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Reopen {sectionLabel}?</DialogTitle>
                <DialogDescription>
                  This will mark the section as In Progress. Existing data will be kept.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={mutation.isPending}
                  onClick={() =>
                    mutation.mutate(
                      { sectionKey, completed: false },
                      { onSuccess: () => setConfirmOpen(false) },
                    )
                  }
                >
                  Reopen
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={mutation.isPending || preparing}
          onClick={async () => {
            if (beforeComplete) {
              setPreparing(true);
              const ready = await beforeComplete().finally(() => setPreparing(false));
              if (!ready) return;
            }
            mutation.mutate({ sectionKey, completed: true });
          }}
        >
          {preparing ? "Saving..." : completeLabel}
        </Button>
      )}
    </div>
  );
}

export function SectionStatusBadge({ result }: { result?: SectionCompletionResult }) {
  if (!result) return null;
  const tone =
    result.status === "DONE"
      ? "border-success/25 bg-success-soft text-success-foreground"
      : result.status === "IN_PROGRESS"
        ? "border-warning/30 bg-warning-soft text-warning-foreground"
        : "border-border bg-muted/40 text-muted-foreground";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${tone}`}
      title={result.missingRequiredFields.length ? `Missing: ${result.missingRequiredFields.join(", ")}` : undefined}
    >
      {COMPLETION_LABEL[result.status]}
    </span>
  );
}

"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useBulkApprove } from "../../hooks/useCustomerBulk";

/** Asks, then approves what the supervisors submitted for these customers. `ids` null: closed. */
export function ApproveCustomersDialog({ ids, onClose, onDone }: { ids: string[] | null; onClose: () => void; onDone?: () => void }) {
  const approve = useBulkApprove();
  const count = ids?.length ?? 0;
  return (
    <Dialog open={Boolean(ids)} onOpenChange={(next) => !next && !approve.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Approve {count} customer{count === 1 ? "" : "s"}?</DialogTitle>
          <DialogDescription>
            Every section waiting for approval on {count === 1 ? "this customer" : "these customers"} is approved and marked done, and the supervisor is told. To send something back, open the customer.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" disabled={approve.isPending} />}>Cancel</DialogClose>
          <Button
            type="button"
            disabled={approve.isPending || !count}
            onClick={() =>
              approve.mutate(ids ?? [], {
                onSuccess: () => {
                  onDone?.();
                  onClose();
                },
              })
            }
          >
            {approve.isPending ? "Approving..." : "Approve"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

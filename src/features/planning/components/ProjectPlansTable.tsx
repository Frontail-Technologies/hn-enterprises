import { useState } from "react";
import Link from "next/link";
import { ArrowSquareOutIcon, ArrowUUpLeftIcon, CheckIcon, TrashIcon } from "@phosphor-icons/react";
import { DeleteConfirmDialog } from "@/components/shared/DeleteConfirmDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDeleteProjectPlan, useReviewProjectPlans } from "../hooks/useProjectPlanning";
import { planSummary } from "../model/project-tasks";
import { planningHref, planningKey, type ProjectDpr, type ProjectPlan } from "../types/project-planning.types";
import { PlanStatus, SendBackDialog } from "./PlanReview";

/**
 * Project plans with admin review: approve submitted plans (one by one or
 * selected together), send them back with a reason, open or delete one.
 */
export function ProjectPlansTable({
  rows,
  dprByKey,
  showDate = false,
}: {
  rows: ProjectPlan[];
  /** DPRs of the same project / supervisor / day (planningKey). */
  dprByKey: Map<string, ProjectDpr>;
  /** Date column (lists spanning several days). */
  showDate?: boolean;
}) {
  const review = useReviewProjectPlans();
  const deletePlan = useDeleteProjectPlan();
  const [selected, setSelected] = useState<string[]>([]);
  const [sendBack, setSendBack] = useState<string[] | null>(null);
  const [toDelete, setToDelete] = useState<ProjectPlan | null>(null);

  const submittedIds = rows.filter((row) => row.status === "submitted").map((row) => row.id);
  const chosen = selected.filter((id) => submittedIds.includes(id));
  const allChosen = submittedIds.length > 0 && chosen.length === submittedIds.length;
  const toggle = (id: string) => setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  const unselect = (ids: string[]) => setSelected((current) => current.filter((id) => !ids.includes(id)));

  async function approve(ids: string[]) {
    try {
      await review.mutateAsync({ ids, action: "approve" });
      unselect(ids);
    } catch {
      // The hook shows the error.
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {chosen.length ? (
        <div className="m-2 flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
          <span className="text-sm font-medium">{chosen.length} selected</span>
          <Button type="button" size="compact" disabled={review.isPending} onClick={() => void approve(chosen)}>
            <CheckIcon size={13} />
            Approve
          </Button>
          <Button type="button" size="compact" variant="outline" disabled={review.isPending} onClick={() => setSendBack(chosen)}>
            <ArrowUUpLeftIcon size={13} />
            Send back
          </Button>
          <Button type="button" size="compact" variant="ghost" onClick={() => setSelected([])}>
            Clear
          </Button>
        </div>
      ) : null}

      <Table className="min-w-[1080px]">
        <TableHeader>
          <TableRow className="bg-table-header/85 text-xs font-semibold text-muted-foreground">
            <TableHead className="w-10">
              <Checkbox
                checked={allChosen}
                disabled={!submittedIds.length}
                onCheckedChange={() => setSelected(allChosen ? [] : submittedIds)}
                aria-label="Select all submitted plans"
              />
            </TableHead>
            {showDate ? <TableHead className="w-28">Date</TableHead> : null}
            <TableHead>Project</TableHead>
            <TableHead>Supervisor</TableHead>
            <TableHead>Planned work</TableHead>
            <TableHead className="w-48">Status</TableHead>
            <TableHead className="w-28">DPR</TableHead>
            <TableHead className="w-64">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const summary = planSummary(row.tasks);
            const dpr = dprByKey.get(planningKey(row));
            const isSubmitted = row.status === "submitted";
            return (
              <TableRow key={row.id} className="bg-card hover:bg-muted/25">
                <TableCell>
                  {isSubmitted ? <Checkbox checked={chosen.includes(row.id)} onCheckedChange={() => toggle(row.id)} aria-label="Select plan" /> : null}
                </TableCell>
                {showDate ? <TableCell className="tabular-nums text-muted-foreground">{row.date}</TableCell> : null}
                <TableCell className="whitespace-normal font-medium text-foreground">{row.projectName || "—"}</TableCell>
                <TableCell className="whitespace-normal text-muted-foreground">{row.supervisorName || "—"}</TableCell>
                <TableCell className="max-w-[320px] truncate text-muted-foreground" title={summary}>
                  {summary || "—"}
                </TableCell>
                <TableCell>
                  <PlanStatus plan={row} />
                </TableCell>
                <TableCell>
                  {dpr ? (
                    <Link href={planningHref("dpr", row)} className="hover:underline">
                      <StatusBadge status={dpr.status === "draft" ? "Draft" : "Submitted"} />
                    </Link>
                  ) : (
                    <StatusBadge status="Pending" />
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    {isSubmitted ? (
                      <>
                        <Button type="button" size="sm" variant="ghost" className="gap-1 text-success" disabled={review.isPending} onClick={() => void approve([row.id])}>
                          <CheckIcon size={14} />
                          Approve
                        </Button>
                        <Button type="button" size="sm" variant="ghost" className="gap-1 text-destructive" disabled={review.isPending} onClick={() => setSendBack([row.id])}>
                          <ArrowUUpLeftIcon size={14} />
                          Send back
                        </Button>
                      </>
                    ) : null}
                    <Link href={planningHref("plan", row)} className="inline-flex items-center gap-1 px-1 text-xs font-semibold text-primary hover:underline">
                      Open <ArrowSquareOutIcon size={12} />
                    </Link>
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      aria-label="Delete plan"
                      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => setToDelete(row)}
                    >
                      <TrashIcon size={13} />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      {sendBack ? (
        <SendBackDialog
          count={sendBack.length}
          busy={review.isPending}
          onClose={() => setSendBack(null)}
          onConfirm={async (note) => {
            try {
              await review.mutateAsync({ ids: sendBack, action: "reject", note });
              unselect(sendBack);
              setSendBack(null);
            } catch {
              // The hook shows the error.
            }
          }}
        />
      ) : null}

      <DeleteConfirmDialog
        itemName={toDelete ? `plan of ${toDelete.projectName || "this project"} (${toDelete.date})` : "plan"}
        isOpen={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        isConfirming={deletePlan.isPending}
        description="The plan is removed for good (the deletion is kept in the audit log)."
        onConfirm={() => {
          if (!toDelete) return;
          deletePlan.mutate(toDelete.id, {
            onSuccess: () => {
              unselect([toDelete.id]);
              setToDelete(null);
            },
          });
        }}
      />
    </div>
  );
}

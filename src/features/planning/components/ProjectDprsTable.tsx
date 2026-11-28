import { useState } from "react";
import Link from "next/link";
import { ArrowSquareOutIcon, TrashIcon } from "@phosphor-icons/react";
import { DeleteConfirmDialog } from "@/components/shared/DeleteConfirmDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDeleteProjectDpr } from "../hooks/useProjectPlanning";
import { dprSummary } from "../model/project-tasks";
import { planningHref, planningKey, type ProjectDpr, type ProjectPlan } from "../types/project-planning.types";

/** Project DPRs: done vs planned per task, manpower and remarks; open or delete one. */
export function ProjectDprsTable({
  rows,
  planByKey,
  showDate = false,
}: {
  rows: ProjectDpr[];
  /** Plans of the same project / supervisor / day (planningKey). */
  planByKey?: Map<string, ProjectPlan>;
  showDate?: boolean;
}) {
  const deleteDpr = useDeleteProjectDpr();
  const [toDelete, setToDelete] = useState<ProjectDpr | null>(null);

  return (
    <>
      <Table className="min-w-[1080px]">
        <TableHeader>
          <TableRow className="bg-table-header/85 text-xs font-semibold text-muted-foreground">
            {showDate ? <TableHead className="w-28">Date</TableHead> : null}
            <TableHead>Project</TableHead>
            <TableHead>Supervisor</TableHead>
            <TableHead>Done / planned</TableHead>
            <TableHead className="w-24 text-center">Manpower</TableHead>
            <TableHead className="w-32">Status</TableHead>
            <TableHead>Remarks</TableHead>
            <TableHead className="w-28">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const summary = dprSummary(row.tasks);
            const hasPlan = planByKey ? planByKey.has(planningKey(row)) : true;
            return (
              <TableRow key={row.id} className="bg-card hover:bg-muted/25">
                {showDate ? <TableCell className="tabular-nums text-muted-foreground">{row.date}</TableCell> : null}
                <TableCell className="whitespace-normal font-medium text-foreground">{row.projectName || "—"}</TableCell>
                <TableCell className="whitespace-normal text-muted-foreground">{row.supervisorName || "—"}</TableCell>
                <TableCell className="max-w-[320px] truncate text-muted-foreground" title={summary}>
                  {summary || "—"}
                </TableCell>
                <TableCell className="text-center tabular-nums text-muted-foreground">{row.manpower.length || "—"}</TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    <StatusBadge status={row.status === "draft" ? "Draft" : "Submitted"} />
                    {!hasPlan ? <span className="text-xs text-muted-foreground">No plan filed</span> : null}
                  </div>
                </TableCell>
                <TableCell className="max-w-[220px] truncate text-muted-foreground" title={row.remarks ?? undefined}>
                  {row.remarks || "—"}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    <Link href={planningHref("dpr", row)} className="inline-flex items-center gap-1 px-1 text-xs font-semibold text-primary hover:underline">
                      Open <ArrowSquareOutIcon size={12} />
                    </Link>
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      aria-label="Delete DPR"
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

      <DeleteConfirmDialog
        itemName={toDelete ? `DPR of ${toDelete.projectName || "this project"} (${toDelete.date})` : "DPR"}
        isOpen={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        isConfirming={deleteDpr.isPending}
        description="The DPR is removed for good (the deletion is kept in the audit log)."
        onConfirm={() => {
          if (!toDelete) return;
          deleteDpr.mutate(toDelete.id, { onSuccess: () => setToDelete(null) });
        }}
      />
    </>
  );
}

"use client";

import { round2 } from "@/lib/format";
import { FormField } from "@/components/shared/FormField";
import { TaskWorkersEditor } from "./TaskWorkersEditor";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUUpLeftIcon, CheckIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DeleteConfirmDialog } from "@/components/shared/DeleteConfirmDialog";
import { PageLoading } from "@/components/shared/PageLoading";
import { PageShell } from "@/components/shared/PageShell";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDeleteProjectPlan, useProjectPlansQuery, useReviewProjectPlans, useUpdateProjectPlan } from "../hooks/useProjectPlanning";
import { PROJECT_TASKS } from "../model/project-tasks";
import { planningHref, type ProjectTaskWorker } from "../types/project-planning.types";
import { PlanStatus, SendBackDialog } from "./PlanReview";
import { InfoItem, InfoStrip } from "./planning-detail";

/** One supervisor's plan for a project and day: task quantities, review, admin edit / delete. */
export function PlanningPlanPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = searchParams.get("projectId") ?? "";
  const supervisorId = searchParams.get("supervisorId") ?? "";
  const date = searchParams.get("date") ?? "";

  const { data: plans = [], isLoading } = useProjectPlansQuery(
    { projectId, supervisorId: supervisorId || undefined, date },
    { enabled: Boolean(projectId && date) },
  );
  const plan = plans[0];

  const review = useReviewProjectPlans();
  const updatePlan = useUpdateProjectPlan();
  const deletePlan = useDeleteProjectPlan();
  const [draft, setDraft] = useState<{ qty: Record<string, string>; workers: Record<string, ProjectTaskWorker[]>; remarks: string } | null>(null);
  const [sendBackOpen, setSendBackOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const editing = draft !== null;

  const qtyOf = (id: string) => (draft ? (draft.qty[id] ?? "") : (plan?.tasks.find((task) => task.id === id)?.qty ?? ""));
  const totalQty = PROJECT_TASKS.reduce((sum, task) => sum + (Number(qtyOf(task.id)) || 0), 0);

  function startEdit() {
    if (!plan) return;
    setDraft({
      qty: Object.fromEntries(plan.tasks.map((task) => [task.id, task.qty ?? ""])),
      workers: Object.fromEntries(plan.tasks.map((task) => [task.id, task.workers ?? []])),
      remarks: plan.remarks ?? "",
    });
  }

  function save() {
    if (!plan || !draft) return;
    const tasks = PROJECT_TASKS.map((task) => ({
      id: task.id,
      qty: (draft.qty[task.id] ?? "").trim(),
      workers: draft.workers[task.id] ?? [],
    })).filter((task) => task.qty || task.workers.length);
    updatePlan.mutate({ id: plan.id, input: { tasks, remarks: draft.remarks } }, { onSuccess: () => setDraft(null) });
  }

  return (
    <PageShell
      title="Plan"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {plan && editing ? (
            <>
              <Button type="button" variant="outline" disabled={updatePlan.isPending} onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <Button type="button" disabled={updatePlan.isPending} onClick={save}>
                {updatePlan.isPending ? "Saving..." : "Save"}
              </Button>
            </>
          ) : plan ? (
            <>
              {plan.status === "submitted" ? (
                <>
                  <Button type="button" disabled={review.isPending} onClick={() => review.mutate({ ids: [plan.id], action: "approve" })}>
                    <CheckIcon size={15} />
                    Approve
                  </Button>
                  <Button type="button" variant="outline" disabled={review.isPending} onClick={() => setSendBackOpen(true)}>
                    <ArrowUUpLeftIcon size={15} />
                    Send back
                  </Button>
                </>
              ) : null}
              <Button type="button" variant="outline" onClick={startEdit}>
                <PencilSimpleIcon size={15} />
                Edit
              </Button>
              <Button
                type="button"
                variant="outline"
                className="border-destructive/30 text-destructive hover:bg-destructive/5 hover:text-destructive"
                onClick={() => setDeleteOpen(true)}
              >
                <TrashIcon size={15} />
                Delete
              </Button>
              <Link href={planningHref("dpr", plan)} className={buttonVariants({ variant: "outline" })}>
                Open DPR
              </Link>
            </>
          ) : null}
        </div>
      }
    >
      <div className="space-y-3">
        <InfoStrip>
          <InfoItem label="Project" value={plan?.projectName || "—"} />
          <InfoItem label="Supervisor" value={plan?.supervisorName || "—"} />
          <InfoItem label="Date" value={date || "—"} />
          <InfoItem label="Total planned qty" value={String(round2(totalQty))} accent />
          {plan ? (
            <div>
              <p className="mb-0.5 text-xs font-medium text-muted-foreground">Status</p>
              <PlanStatus plan={plan} />
            </div>
          ) : null}
        </InfoStrip>

        {isLoading ? (
          <PageLoading className="min-h-24 rounded-card border border-border bg-card shadow-card" />
        ) : !plan ? (
          <p className="rounded-card border border-border bg-card px-3 py-4 text-sm text-muted-foreground shadow-card">
            No plan filed for this project, supervisor and day.
          </p>
        ) : (
          <>
            <section className="overflow-x-auto rounded-card border border-border bg-card shadow-card">
              <Table className="min-w-130">
                <TableHeader>
                  <TableRow className="bg-table-header/80 text-xs font-semibold text-muted-foreground">
                    <TableHead>Task</TableHead>
                    <TableHead className="w-40 text-center">Planned qty</TableHead>
                    <TableHead>Plumber / Labour</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PROJECT_TASKS.map((task) => (
                    <TableRow key={task.id} className="bg-card">
                      <TableCell className="font-medium text-foreground">
                        {task.label}
                        {task.unit ? <span className="ml-1 text-xs text-muted-foreground">({task.unit})</span> : null}
                      </TableCell>
                      <TableCell className="text-center tabular-nums">
                        {editing ? (
                          <Input
                            value={qtyOf(task.id)}
                            onChange={(event) =>
                              setDraft((current) => (current ? { ...current, qty: { ...current.qty, [task.id]: event.target.value } } : current))
                            }
                            inputMode="decimal"
                            aria-label={`${task.label} qty`}
                            className="mx-auto h-8 w-28 text-center"
                          />
                        ) : (
                          qtyOf(task.id) || "-"
                        )}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        {editing ? (
                          <TaskWorkersEditor
                            projectId={projectId}
                            workers={draft?.workers[task.id] ?? []}
                            onChange={(workers) =>
                              setDraft((current) => (current ? { ...current, workers: { ...current.workers, [task.id]: workers } } : current))
                            }
                          />
                        ) : (
                          <WorkerNames workers={plan?.tasks.find((item) => item.id === task.id)?.workers} />
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </section>
            <section className="rounded-card border border-border bg-card px-3 py-2.5 shadow-card">
              {editing ? null : <p className="mb-1 text-xs font-medium text-muted-foreground">Remarks</p>}
              {editing ? (
                <FormField label="Remarks">
                  <Textarea
                    value={draft?.remarks ?? ""}
                    onChange={(event) => setDraft((current) => (current ? { ...current, remarks: event.target.value } : current))}
                    className="min-h-20"
                  />
                </FormField>
              ) : (
                <p className="text-sm whitespace-pre-wrap text-foreground">{plan.remarks || "—"}</p>
              )}
            </section>
          </>
        )}
      </div>

      {plan && sendBackOpen ? (
        <SendBackDialog
          count={1}
          busy={review.isPending}
          onClose={() => setSendBackOpen(false)}
          onConfirm={async (note) => {
            try {
              await review.mutateAsync({ ids: [plan.id], action: "reject", note });
              setSendBackOpen(false);
            } catch {
              // The hook shows the error.
            }
          }}
        />
      ) : null}

      <DeleteConfirmDialog
        itemName="this plan"
        isOpen={deleteOpen}
        onOpenChange={setDeleteOpen}
        isConfirming={deletePlan.isPending}
        description="The plan is removed for good (the deletion is kept in the audit log)."
        onConfirm={() => {
          if (!plan) return;
          deletePlan.mutate(plan.id, {
            onSuccess: () => {
              setDeleteOpen(false);
              router.push("/planning");
            },
          });
        }}
      />
    </PageShell>
  );
}

/** Names of the people on a task, labour marked. */
export function WorkerNames({ workers }: { workers?: { name: string; category?: string }[] }) {
  if (!workers?.length) return <span className="text-muted-foreground">-</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {workers.map((worker, index) => (
        <span key={`${worker.name}-${index}`} className="rounded-md bg-muted px-1.5 py-0.5 text-xs text-foreground">
          {worker.name}
          {worker.category === "labour" ? <span className="text-muted-foreground"> (Labour)</span> : null}
        </span>
      ))}
    </span>
  );
}

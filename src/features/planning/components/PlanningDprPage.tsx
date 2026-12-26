"use client";

import { FormField } from "@/components/shared/FormField";
import { WorkerNames } from "./PlanningPlanPage";
import { TaskWorkersEditor } from "./TaskWorkersEditor";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PencilSimpleIcon, PlusIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DeleteConfirmDialog } from "@/components/shared/DeleteConfirmDialog";
import { PageLoading } from "@/components/shared/PageLoading";
import { PageShell } from "@/components/shared/PageShell";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { resolveFileUrl } from "@/lib/upload";
import { useDeleteProjectDpr, useProjectDprsQuery, useUpdateProjectDpr } from "../hooks/useProjectPlanning";
import { PROJECT_TASKS } from "../model/project-tasks";
import { planningHref, type ProjectDprManpower, type ProjectDprTask } from "../types/project-planning.types";
import { InfoItem, InfoStrip } from "./planning-detail";

type Draft = { tasks: Record<string, ProjectDprTask>; manpower: ProjectDprManpower[]; remarks: string };

/** One supervisor's DPR for a project and day: done vs planned, manpower, photos; admin edit / delete. */
export function PlanningDprPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = searchParams.get("projectId") ?? "";
  const supervisorId = searchParams.get("supervisorId") ?? "";
  const date = searchParams.get("date") ?? "";

  const { data: dprs = [], isLoading } = useProjectDprsQuery(
    { projectId, supervisorId: supervisorId || undefined, date },
    { enabled: Boolean(projectId && date) },
  );
  const dpr = dprs[0];

  const updateDpr = useUpdateProjectDpr();
  const deleteDpr = useDeleteProjectDpr();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const editing = draft !== null;

  const taskOf = (id: string): ProjectDprTask => (draft ? draft.tasks[id] : dpr?.tasks.find((task) => task.id === id)) ?? { id };
  const totals = PROJECT_TASKS.reduce(
    (sum, task) => ({ planned: sum.planned + (Number(taskOf(task.id).plannedQty) || 0), done: sum.done + (Number(taskOf(task.id).doneQty) || 0) }),
    { planned: 0, done: 0 },
  );
  const manpower = draft ? draft.manpower : (dpr?.manpower ?? []);

  function startEdit() {
    if (!dpr) return;
    setDraft({
      tasks: Object.fromEntries(PROJECT_TASKS.map((task) => [task.id, dpr.tasks.find((item) => item.id === task.id) ?? { id: task.id }])),
      manpower: dpr.manpower.map((person) => ({ ...person })),
      remarks: dpr.remarks ?? "",
    });
  }

  function setTask(id: string, patch: Partial<ProjectDprTask>) {
    setDraft((current) => (current ? { ...current, tasks: { ...current.tasks, [id]: { ...current.tasks[id], ...patch } } } : current));
  }

  function save() {
    if (!dpr || !draft) return;
    const tasks = PROJECT_TASKS.map((task) => draft.tasks[task.id]).filter((task) => task && (task.plannedQty || task.doneQty || task.delayReason || task.workers?.length));
    updateDpr.mutate(
      { id: dpr.id, input: { tasks, manpower: draft.manpower.filter((person) => person.name.trim()), remarks: draft.remarks } },
      { onSuccess: () => setDraft(null) },
    );
  }

  const cellInput = (id: string, field: "plannedQty" | "doneQty" | "delayReason", label: string, wide = false) =>
    editing ? (
      <Input
        value={taskOf(id)[field] ?? ""}
        onChange={(event) => setTask(id, { [field]: event.target.value })}
        inputMode={field === "delayReason" ? undefined : "decimal"}
        aria-label={label}
        className={wide ? "h-8" : "mx-auto h-8 w-24 text-center"}
      />
    ) : (
      taskOf(id)[field] || "-"
    );

  return (
    <PageShell
      title="DPR"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {dpr && editing ? (
            <>
              <Button type="button" variant="outline" disabled={updateDpr.isPending} onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <Button type="button" disabled={updateDpr.isPending} onClick={save}>
                {updateDpr.isPending ? "Saving..." : "Save"}
              </Button>
            </>
          ) : dpr ? (
            <>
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
              <Link href={planningHref("plan", dpr)} className={buttonVariants({ variant: "outline" })}>
                Open plan
              </Link>
            </>
          ) : null}
        </div>
      }
    >
      <div className="space-y-3">
        <InfoStrip>
          <InfoItem label="Project" value={dpr?.projectName || "—"} />
          <InfoItem label="Supervisor" value={dpr?.supervisorName || "—"} />
          <InfoItem label="Date" value={date || "—"} />
          <InfoItem label="Done / planned" value={`${totals.done} / ${totals.planned}`} accent />
          <InfoItem label="Manpower" value={String(manpower.length)} />
          {dpr ? (
            <div>
              <p className="mb-0.5 text-xs font-medium text-muted-foreground">Status</p>
              <StatusBadge status={dpr.status === "draft" ? "Draft" : "Submitted"} />
            </div>
          ) : null}
        </InfoStrip>

        {isLoading ? (
          <PageLoading className="min-h-24 rounded-card border border-border bg-card shadow-card" />
        ) : !dpr ? (
          <p className="rounded-card border border-border bg-card px-3 py-4 text-sm text-muted-foreground shadow-card">
            No DPR filed for this project, supervisor and day.
          </p>
        ) : (
          <>
            <section className="overflow-x-auto rounded-card border border-border bg-card shadow-card">
              <Table className="min-w-180">
                <TableHeader>
                  <TableRow className="bg-table-header/80 text-xs font-semibold text-muted-foreground">
                    <TableHead>Task</TableHead>
                    <TableHead className="w-32 text-center">Planned</TableHead>
                    <TableHead className="w-32 text-center">Done</TableHead>
                    <TableHead className="w-72">Delay reason</TableHead>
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
                      <TableCell className="text-center tabular-nums">{cellInput(task.id, "plannedQty", `${task.label} planned`)}</TableCell>
                      <TableCell className="text-center tabular-nums">{cellInput(task.id, "doneQty", `${task.label} done`)}</TableCell>
                      <TableCell className="whitespace-normal text-muted-foreground">
                        {cellInput(task.id, "delayReason", `${task.label} delay reason`, true)}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        {editing ? (
                          <TaskWorkersEditor
                            projectId={projectId}
                            workers={taskOf(task.id).workers ?? []}
                            onChange={(workers) => setTask(task.id, { workers })}
                          />
                        ) : (
                          <WorkerNames workers={taskOf(task.id).workers} />
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </section>

            <div className="grid gap-3 lg:grid-cols-2">
              <section className="rounded-card border border-border bg-card px-3 py-2.5 shadow-card">
                <p className="mb-2 text-xs font-medium text-muted-foreground">Manpower ({manpower.length})</p>
                {editing && draft ? (
                  <div className="flex flex-col gap-1.5">
                    {draft.manpower.map((person, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <Input
                          value={person.name}
                          onChange={(event) =>
                            setDraft((current) =>
                              current
                                ? { ...current, manpower: current.manpower.map((item, i) => (i === index ? { ...item, name: event.target.value, plumberId: undefined } : item)) }
                                : current,
                            )
                          }
                          aria-label="Name"
                          className="h-8"
                        />
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          aria-label="Remove"
                          onClick={() => setDraft((current) => (current ? { ...current, manpower: current.manpower.filter((_, i) => i !== index) } : current))}
                        >
                          <XIcon size={13} />
                        </Button>
                      </div>
                    ))}
                    <Button
                      type="button"
                      size="compact"
                      variant="outline"
                      className="self-start"
                      onClick={() => setDraft((current) => (current ? { ...current, manpower: [...current.manpower, { name: "" }] } : current))}
                    >
                      <PlusIcon size={13} />
                      Add person
                    </Button>
                  </div>
                ) : manpower.length ? (
                  <ul className="flex flex-wrap gap-1.5">
                    {manpower.map((person, index) => (
                      <li key={index} className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                        {person.name}
                        {person.category === "labour" ? <span className="text-muted-foreground"> (Labour)</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">—</p>
                )}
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
                  <p className="text-sm whitespace-pre-wrap text-foreground">{dpr.remarks || "—"}</p>
                )}
              </section>
            </div>

            {dpr.evidence.length ? (
              <section className="rounded-card border border-border bg-card px-3 py-2 shadow-card">
                <p className="text-xs font-medium text-muted-foreground">Photos ({dpr.evidence.length})</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {dpr.evidence.map((file) => (
                    <a
                      key={file.id}
                      href={resolveFileUrl(file.fileUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="block h-20 w-20 overflow-hidden rounded-md border border-border"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={resolveFileUrl(file.fileUrl)} alt={file.fileName} className="h-full w-full object-cover" />
                    </a>
                  ))}
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>

      <DeleteConfirmDialog
        itemName="this DPR"
        isOpen={deleteOpen}
        onOpenChange={setDeleteOpen}
        isConfirming={deleteDpr.isPending}
        description="The DPR is removed for good (the deletion is kept in the audit log)."
        onConfirm={() => {
          if (!dpr) return;
          deleteDpr.mutate(dpr.id, {
            onSuccess: () => {
              setDeleteOpen(false);
              router.push("/planning?tab=dprs");
            },
          });
        }}
      />
    </PageShell>
  );
}

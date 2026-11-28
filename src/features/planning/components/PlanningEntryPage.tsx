"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { CalendarCheckIcon, CheckCircleIcon, ClipboardTextIcon, DownloadSimpleIcon, HourglassIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { CompactStatGrid } from "@/components/shared/CompactStatGrid";
import { DashboardStatCard } from "@/components/shared/DashboardStatCard";
import { DatePicker } from "@/components/shared/DatePicker";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageLoading } from "@/components/shared/PageLoading";
import { PageShell } from "@/components/shared/PageShell";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { UnderlineTabs } from "@/components/shared/UnderlineTabs";
import { formatCompactCount } from "@/lib/format";
import { exportRowsToExcel } from "@/lib/export-excel";
import { useProjectsQuery } from "@/features/projects/hooks/useProjects";
import { useRosterQuery } from "@/features/management/hooks/useAttendance";
import { projectOption } from "@/features/projects/utils/project-option";
import { useUrlTab } from "@/hooks/useUrlTab";
import { useProjectDprsQuery, useProjectPlansQuery } from "../hooks/useProjectPlanning";
import { PROJECT_TASKS } from "../model/project-tasks";
import { planningKey, type ProjectDpr, type ProjectPlan } from "../types/project-planning.types";
import { ProjectDprsTable } from "./ProjectDprsTable";
import { ProjectPlansTable } from "./ProjectPlansTable";

type ViewTab = "plans" | "dprs" | "approval";

const STATUS_TEXT = { submitted: "Submitted", approved: "Approved", sent_back: "Sent back" } as const;

function exportPlans(rows: ProjectPlan[], date: string) {
  return exportRowsToExcel(
    `plans-${date}.xlsx`,
    [
      { label: "Date", getValue: (row: ProjectPlan) => row.date },
      { label: "Project", getValue: (row: ProjectPlan) => row.projectName ?? "" },
      { label: "Supervisor", getValue: (row: ProjectPlan) => row.supervisorName ?? "" },
      ...PROJECT_TASKS.map((task) => ({
        label: task.unit ? `${task.label} (${task.unit})` : task.label,
        getValue: (row: ProjectPlan) => row.tasks.find((item) => item.id === task.id)?.qty ?? "",
      })),
      { label: "Status", getValue: (row: ProjectPlan) => STATUS_TEXT[row.status] },
      { label: "Sent back reason", getValue: (row: ProjectPlan) => row.reviewNote ?? "" },
      { label: "Remarks", getValue: (row: ProjectPlan) => row.remarks ?? "" },
    ],
    rows,
  );
}

function exportDprs(rows: ProjectDpr[], date: string) {
  return exportRowsToExcel(
    `dprs-${date}.xlsx`,
    [
      { label: "Date", getValue: (row: ProjectDpr) => row.date },
      { label: "Project", getValue: (row: ProjectDpr) => row.projectName ?? "" },
      { label: "Supervisor", getValue: (row: ProjectDpr) => row.supervisorName ?? "" },
      ...PROJECT_TASKS.map((task) => ({
        label: `${task.label} done / planned`,
        getValue: (row: ProjectDpr) => {
          const item = row.tasks.find((entry) => entry.id === task.id);
          return item && (item.doneQty || item.plannedQty) ? `${item.doneQty || 0} / ${item.plannedQty || 0}` : "";
        },
      })),
      { label: "Manpower", getValue: (row: ProjectDpr) => row.manpower.map((person) => person.name).join(", ") },
      { label: "Remarks", getValue: (row: ProjectDpr) => row.remarks ?? "" },
    ],
    rows,
  );
}

/**
 * DPR / Planning: each supervisor's plan (morning) and DPR (evening) per
 * project for one day, plus every plan still waiting for approval.
 */
export function PlanningEntryPage() {
  const [date, setDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  // Opened from a project page: start filtered to that project.
  const searchParams = useSearchParams();
  const [projectId, setProjectId] = useState(() => searchParams.get("projectId") ?? "");
  const [supervisorId, setSupervisorId] = useState("");
  const [activeTab, setActiveTab] = useUrlTab<ViewTab>(["plans", "dprs", "approval"], "plans");
  const [exporting, setExporting] = useState(false);

  const { data: projects = [] } = useProjectsQuery();
  const { data: supervisors = [] } = useRosterQuery("supervisor");

  const filters = { projectId: projectId || undefined, supervisorId: supervisorId || undefined };
  const plansQuery = useProjectPlansQuery({ ...filters, date });
  const dprsQuery = useProjectDprsQuery({ ...filters, date });
  // Every submitted plan waiting for an admin, any date (same project / supervisor filter).
  const approvalQuery = useProjectPlansQuery({ ...filters, status: "submitted" });

  const plans = useMemo(() => plansQuery.data ?? [], [plansQuery.data]);
  const dprs = useMemo(() => dprsQuery.data ?? [], [dprsQuery.data]);
  const awaiting = useMemo(() => [...(approvalQuery.data ?? [])].sort((a, b) => b.date.localeCompare(a.date)), [approvalQuery.data]);
  const dprByKey = useMemo(() => new Map(dprs.map((row) => [planningKey(row), row])), [dprs]);
  const planByKey = useMemo(() => new Map(plans.map((row) => [planningKey(row), row])), [plans]);

  // DPRs for the days the awaiting list covers (the "DPR filed?" column).
  const awaitingDates = awaiting.map((row) => row.date).sort();
  const awaitingDprsQuery = useProjectDprsQuery(
    { ...filters, from: awaitingDates[0], to: awaitingDates[awaitingDates.length - 1] },
    { enabled: activeTab === "approval" && awaitingDates.length > 0 },
  );
  const awaitingDprByKey = useMemo(() => new Map((awaitingDprsQuery.data ?? []).map((row) => [planningKey(row), row])), [awaitingDprsQuery.data]);

  const tabs: Array<{ id: ViewTab; label: string }> = [
    { id: "plans", label: plans.length ? `Plans (${plans.length})` : "Plans" },
    { id: "dprs", label: dprs.length ? `DPRs (${dprs.length})` : "DPRs" },
    { id: "approval", label: awaiting.length ? `Awaiting approval (${awaiting.length})` : "Awaiting approval" },
  ];

  const activeQuery = activeTab === "plans" ? plansQuery : activeTab === "dprs" ? dprsQuery : approvalQuery;
  const activeRows = activeTab === "plans" ? plans : activeTab === "dprs" ? dprs : awaiting;
  const dayLabel = format(parseISO(date), "dd MMM yyyy");

  async function handleExport() {
    setExporting(true);
    try {
      if (activeTab === "dprs") await exportDprs(dprs, date);
      else await exportPlans(activeTab === "plans" ? plans : awaiting, activeTab === "plans" ? date : "awaiting-approval");
    } finally {
      setExporting(false);
    }
  }

  return (
    <PageShell
      title="DPR / Planning"
      description="Each supervisor's plan and daily progress report per project."
      actions={
        <>
          <DatePicker value={date} onChange={setDate} className="h-8 w-full sm:w-44" />

          <div className="grid grid-cols-2 gap-2 sm:contents [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
            <SearchableSelect
              value={projectId || "all"}
              onValueChange={(value) => setProjectId(value === "all" ? "" : (value ?? ""))}
              options={[{ value: "all", label: "All projects" }, ...projects.map(projectOption)]}
              placeholder="All projects"
              searchPlaceholder="Search projects..."
              className="h-8 w-full text-[13px] sm:w-48"
            />
            <SearchableSelect
              value={supervisorId || "all"}
              onValueChange={(value) => setSupervisorId(value === "all" ? "" : (value ?? ""))}
              options={[{ value: "all", label: "All supervisors" }, ...supervisors.map((sup) => ({ value: sup.id, label: sup.name }))]}
              placeholder="All supervisors"
              searchPlaceholder="Search supervisors..."
              className="h-8 w-full text-[13px] sm:w-44"
            />

            <Button type="button" variant="outline" size="compact" disabled={exporting || activeRows.length === 0} onClick={() => void handleExport()}>
              <DownloadSimpleIcon size={12} />
              {exporting ? "Exporting..." : "Export"}
            </Button>
          </div>
        </>
      }
    >
      <div className="space-y-4">
        <CompactStatGrid columns={4}>
          <DashboardStatCard label="Plans filed" value={formatCompactCount(plans.length)} icon={ClipboardTextIcon} tone="info" dense />
          <DashboardStatCard label="Approved" value={formatCompactCount(plans.filter((row) => row.status === "approved").length)} icon={CheckCircleIcon} tone="success" dense />
          <DashboardStatCard label="Awaiting approval" value={formatCompactCount(awaiting.length)} icon={HourglassIcon} tone="warning" dense />
          <DashboardStatCard label="DPRs submitted" value={formatCompactCount(dprs.filter((row) => row.status !== "draft").length)} icon={CalendarCheckIcon} tone="primary" dense />
        </CompactStatGrid>

        <UnderlineTabs items={tabs} active={activeTab} onChange={(id) => setActiveTab(id as ViewTab)} />

        <section className="overflow-x-auto rounded-card border border-border bg-card shadow-card">
          {activeQuery.isLoading ? (
            <PageLoading className="min-h-24" />
          ) : activeQuery.isError ? (
            <EmptyState
              illustration="error"
              title={activeTab === "dprs" ? "Couldn't load DPRs" : "Couldn't load plans"}
              description="Check your connection and try again."
              action={{ label: "Retry", onClick: () => void activeQuery.refetch() }}
            />
          ) : activeRows.length === 0 ? (
            activeTab === "approval" ? (
              <EmptyState illustration="allClear" title="No plans waiting for approval" />
            ) : (
              <EmptyState
                illustration="calendar"
                title={`No ${activeTab === "dprs" ? "DPRs" : "plans"} for ${dayLabel}`}
                description={projectId || supervisorId ? "Try another day or clear the project / supervisor filter." : "Pick another day to see its plans and reports."}
              />
            )
          ) : activeTab === "plans" ? (
            <ProjectPlansTable rows={plans} dprByKey={dprByKey} />
          ) : activeTab === "dprs" ? (
            <ProjectDprsTable rows={dprs} planByKey={planByKey} />
          ) : (
            <ProjectPlansTable rows={awaiting} dprByKey={awaitingDprByKey} showDate />
          )}
        </section>
      </div>
    </PageShell>
  );
}

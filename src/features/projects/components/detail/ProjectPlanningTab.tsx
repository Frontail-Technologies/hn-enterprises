"use client";

import { useMemo } from "react";
import { format, subDays } from "date-fns";
import { ArrowUUpLeftIcon, CheckCircleIcon, ClipboardTextIcon, HourglassIcon } from "@phosphor-icons/react";
import { DashboardStatCard } from "@/components/shared/DashboardStatCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageLoading } from "@/components/shared/PageLoading";
import { UnderlineTabs } from "@/components/shared/UnderlineTabs";
import { useUrlTab } from "@/hooks/useUrlTab";
import { formatCompactCount } from "@/lib/format";
import { ProjectDprsTable } from "@/features/planning/components/ProjectDprsTable";
import { ProjectPlansTable } from "@/features/planning/components/ProjectPlansTable";
import { useProjectDprsQuery, useProjectPlansQuery } from "@/features/planning/hooks/useProjectPlanning";
import { planningKey } from "@/features/planning/types/project-planning.types";
import type { ProjectSummary } from "../../types/project.types";

type View = "awaiting" | "sent-back" | "approved" | "dprs";

const EMPTY_TITLE: Record<View, string> = {
  awaiting: "No plans waiting for approval",
  "sent-back": "No plans sent back",
  approved: "No plans approved in the last 30 days",
  dprs: "No DPRs in the last 30 days",
};

/**
 * The project's daily plans and DPRs (one per supervisor per day): approve or
 * send back submitted plans, see what was sent back or approved, and the
 * latest DPRs (last 30 days).
 */
export function ProjectPlanningTab({ projectId }: { projectId: string; summary?: ProjectSummary }) {
  const [view, setView] = useUrlTab<View>(["awaiting", "sent-back", "approved", "dprs"], "awaiting", "planning");
  const since = useMemo(() => format(subDays(new Date(), 30), "yyyy-MM-dd"), []);

  const recentPlansQuery = useProjectPlansQuery({ projectId, from: since });
  // Waiting plans of any date (an old one may still be unreviewed).
  const awaitingQuery = useProjectPlansQuery({ projectId, status: "submitted" });
  const dprsQuery = useProjectDprsQuery({ projectId, from: since });

  const recentPlans = useMemo(() => recentPlansQuery.data ?? [], [recentPlansQuery.data]);
  const awaiting = useMemo(() => awaitingQuery.data ?? [], [awaitingQuery.data]);
  const dprs = useMemo(() => dprsQuery.data ?? [], [dprsQuery.data]);
  const sentBack = recentPlans.filter((row) => row.status === "sent_back");
  const approved = recentPlans.filter((row) => row.status === "approved");
  const dprByKey = useMemo(() => new Map(dprs.map((row) => [planningKey(row), row])), [dprs]);
  const planByKey = useMemo(() => new Map(recentPlans.map((row) => [planningKey(row), row])), [recentPlans]);

  const tabs: { id: View; label: string }[] = [
    { id: "awaiting", label: `Awaiting approval${awaiting.length ? ` (${awaiting.length})` : ""}` },
    { id: "sent-back", label: `Sent back${sentBack.length ? ` (${sentBack.length})` : ""}` },
    { id: "approved", label: "Approved plans (30 days)" },
    { id: "dprs", label: "DPRs (30 days)" },
  ];

  const active = view === "dprs" ? dprsQuery : view === "awaiting" ? awaitingQuery : recentPlansQuery;
  const planRows = view === "awaiting" ? awaiting : view === "sent-back" ? sentBack : approved;
  const hasRows = view === "dprs" ? dprs.length > 0 : planRows.length > 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <DashboardStatCard dense tone="warning" label="Plans awaiting approval" value={formatCompactCount(awaiting.length)} icon={HourglassIcon} />
        <DashboardStatCard dense tone="success" label="Approved (30 days)" value={formatCompactCount(approved.length)} icon={CheckCircleIcon} />
        <DashboardStatCard dense tone="danger" label="Sent back (30 days)" value={formatCompactCount(sentBack.length)} icon={ArrowUUpLeftIcon} />
        <DashboardStatCard dense tone="info" label="DPRs (30 days)" value={formatCompactCount(dprs.length)} icon={ClipboardTextIcon} />
      </div>

      <UnderlineTabs items={tabs} active={view} onChange={(id) => setView(id as View)} />

      <section className="overflow-x-auto rounded-card border border-border bg-card shadow-card">
        {active.isLoading ? (
          <PageLoading className="min-h-24" />
        ) : active.isError ? (
          <EmptyState
            illustration="error"
            title={view === "dprs" ? "Couldn't load DPRs" : "Couldn't load plans"}
            action={{ label: "Retry", onClick: () => void active.refetch() }}
          />
        ) : !hasRows ? (
          <EmptyState illustration={view === "awaiting" ? "allClear" : "records"} title={EMPTY_TITLE[view]} />
        ) : view === "dprs" ? (
          <ProjectDprsTable rows={dprs} planByKey={planByKey} showDate />
        ) : (
          <ProjectPlansTable rows={planRows} dprByKey={dprByKey} showDate />
        )}
      </section>
    </div>
  );
}

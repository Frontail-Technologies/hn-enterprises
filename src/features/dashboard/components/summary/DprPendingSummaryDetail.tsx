"use client";

import { useMemo } from "react";
import { format } from "date-fns";
import type { ListColumn } from "@/components/shared/list";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatDate } from "@/features/commercial/utils/format";
import type { DashboardMetricPeriod } from "@/features/dashboard/data/dashboard.data";
import { getPeriodRange } from "@/features/dashboard/services/dashboard.selectors";
import { getAdminSummaryStatDefinition } from "@/features/dashboard/services/dashboard-summary-stats.service";
import { useProjectDprsQuery, useProjectPlansQuery } from "@/features/planning/hooks/useProjectPlanning";
import { planSummary } from "@/features/planning/model/project-tasks";
import { planningHref, planningKey, type ProjectPlan } from "@/features/planning/types/project-planning.types";
import { SummaryStatShell } from "../SummaryStatShell";

type Row = ProjectPlan & { planned: string };

const columns: ListColumn<Row>[] = [
  { id: "projectName", header: "Project", width: 230, isTitle: true, hideable: false, sortable: true, columnFilter: true, value: (row) => row.projectName ?? "" },
  { id: "supervisorName", header: "Supervisor", width: 170, sortable: true, columnFilter: true, value: (row) => row.supervisorName ?? "" },
  { id: "date", header: "Date", width: 130, sortable: true, columnFilter: true, value: (row) => row.date, cell: (row) => formatDate(row.date) },
  {
    id: "status",
    header: "Plan",
    width: 130,
    sortable: true,
    columnFilter: true,
    value: (row) => (row.status === "approved" ? "Approved" : "Submitted"),
    cell: (row) => <StatusBadge status={row.status === "approved" ? "Approved" : "Submitted"} />,
  },
  { id: "planned", header: "Planned work", width: 280, grow: true, columnFilter: true, value: (row) => row.planned },
];

/**
 * DPR pending: plans filed in the period (not sent back) whose supervisor has
 * not yet submitted the DPR for that project and day (same rule as the card).
 */
export function DprPendingSummaryDetail({ period }: { period: DashboardMetricPeriod }) {
  const range = getPeriodRange(period);
  const filters = { from: format(range.from, "yyyy-MM-dd"), to: format(range.to, "yyyy-MM-dd") };
  const plansQuery = useProjectPlansQuery(filters);
  const dprsQuery = useProjectDprsQuery(filters);

  const rows = useMemo<Row[]>(() => {
    const reported = new Set((dprsQuery.data ?? []).filter((dpr) => dpr.status !== "draft").map(planningKey));
    return (plansQuery.data ?? [])
      .filter((plan) => plan.status !== "sent_back" && !reported.has(planningKey(plan)))
      .map((plan) => ({ ...plan, planned: planSummary(plan.tasks) }));
  }, [plansQuery.data, dprsQuery.data]);

  return (
    <SummaryStatShell
      title={getAdminSummaryStatDefinition("dpr-pending").title}
      searchPlaceholder="Search project or supervisor..."
      columns={columns}
      rows={rows}
      isLoading={plansQuery.isLoading || dprsQuery.isLoading}
      isError={plansQuery.isError || dprsQuery.isError}
      onRetry={() => {
        void plansQuery.refetch();
        void dprsQuery.refetch();
      }}
      getRowHref={(row) => planningHref("plan", row)}
      emptyIllustration="allClear"
      emptyTitle="Every filed plan has its DPR for the selected period"
    />
  );
}

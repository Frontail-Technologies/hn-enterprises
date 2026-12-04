"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useIsSuperAdmin } from "@/features/auth/hooks/useIsSuperAdmin";
import { ClipboardTextIcon, PackageIcon, PathIcon, PipeIcon } from "@phosphor-icons/react";
import { DashboardStatCard } from "@/components/shared/DashboardStatCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { DetailRows, ProgressList } from "@/components/shared/record";
import { SectionCard } from "@/components/shared/SectionCard";
import { formatCompactCount } from "@/lib/format";
import type { Project, ProjectSummary } from "../../types/project.types";

const FIELD_STAGES: { key: string; label: string }[] = [
  { key: "survey-done", label: "Survey" },
  { key: "laying-done", label: "Laying" },
  { key: "flushing-testing-done", label: "Flushing / Testing" },
  { key: "pre-commissioning-done", label: "Pre-commissioning" },
  { key: "gi-done", label: "GI" },
  { key: "gc-done", label: "GC" },
  { key: "valve-chamber-done", label: "Valve chamber" },
  { key: "route-marker-done", label: "Route marker" },
  { key: "pole-marker-done", label: "Pole marker" },
  { key: "commissioning", label: "Commissioning" },
  { key: "conversion-done", label: "Conversion" },
  { key: "jmr-done", label: "JMR" },
];

const metres = (value: number) => `${value.toLocaleString("en-IN", { maximumFractionDigits: 1 })} m`;
const pipeLabel = (size: string) => size.replace("_", " ").replace("other", "Other");

/**
 * What has been done on site: metres laid, every field stage (click a stage
 * for the customers and their status), LMC/GI by size and progress per site.
 */
export function ProjectWorkTab({ project, summary }: { project: Project; summary: ProjectSummary }) {
  const router = useRouter();
  const isSuperAdmin = useIsSuperAdmin();
  const stage = (statKey: string) => `/dashboard/stats/${statKey}?projectId=${encodeURIComponent(project.id)}`;
  const scoped = (path: string) => `${path}?projectId=${encodeURIComponent(project.id)}`;
  const total = summary.customers.total;
  const work = summary.work;
  const stages = summary.customers.stages ?? {};

  const cards = (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <DashboardStatCard dense tone="info" label="LMC laid" value={work ? metres(work.lmc.totalMetres) : "—"} icon={PathIcon} />
      <DashboardStatCard dense tone="primary" label="GI laid" value={work ? metres(work.gi.totalMetres) : "—"} icon={PipeIcon} />
      <Link href={`/projects/${project.id}?tab=planning`} className="block rounded-card outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <DashboardStatCard
          dense
          tone="warning"
          label="Plans awaiting approval"
          value={formatCompactCount(summary.dpr.plans?.awaitingApproval ?? 0)}
          icon={ClipboardTextIcon}
        />
      </Link>
      {isSuperAdmin ? (
        <Link href={scoped("/inventory")} className="block rounded-card outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <DashboardStatCard dense tone="danger" label="Stock alerts" value={formatCompactCount(summary.materials.lowStockAlerts)} icon={PackageIcon} />
        </Link>
      ) : null}
    </div>
  );

  if (!total) {
    return (
      <div className="flex flex-col gap-5">
        {cards}
        <div className="rounded-card border border-border bg-card shadow-card">
          <EmptyState
            illustration="customers"
            title="No customers in this project yet"
            description="Field work and metres laid appear here once customers are added."
            action={
              isSuperAdmin
                ? { label: "Import customers", onClick: () => router.push(`/customers/import?projectId=${encodeURIComponent(project.id)}`) }
                : undefined
            }
          />
        </div>
      </div>
    );
  }

  const half = Math.ceil(FIELD_STAGES.length / 2);
  const stageItems = FIELD_STAGES.map((item) => ({ label: item.label, value: stages[item.key] ?? 0, total, href: stage(item.key) }));

  return (
    <div className="flex flex-col gap-5">
      {cards}

      <SectionCard title="Field work">
        <div className="grid gap-x-8 lg:grid-cols-2">
          <ProgressList items={stageItems.slice(0, half)} />
          <ProgressList items={stageItems.slice(half)} />
        </div>
      </SectionCard>

      <SectionCard
        title="Plans & DPR"
        action={
          <Link href={`/projects/${project.id}?tab=planning`} className="text-[13px] font-medium text-primary hover:underline">
            Review plans
          </Link>
        }
      >
        <DetailRows
          rows={[
            { label: "Plans awaiting approval", value: formatCompactCount(summary.dpr.plans?.awaitingApproval ?? 0) },
            { label: "Approved plans", value: formatCompactCount(summary.dpr.plans?.approved ?? 0) },
            { label: "Plans sent back", value: formatCompactCount(summary.dpr.plans?.sentBack ?? 0) },
            { label: "DPRs submitted this month", value: formatCompactCount(summary.dpr.submittedThisMonth) },
          ]}
        />
      </SectionCard>

      {work ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <SectionCard
            title="LMC by pipe size"
            action={
              <Link href={stage("laying-done")} className="text-[13px] font-medium text-primary hover:underline">
                Laying status
              </Link>
            }
          >
            <DetailRows
              rows={[
                ...(work.lmc.bySize.length
                  ? work.lmc.bySize.map((row) => ({
                      label: pipeLabel(row.pipeSize),
                      value: `${metres(row.metres)} · ${formatCompactCount(row.customers)} customers`,
                    }))
                  : [{ label: "LMC", value: "No LMC recorded yet" }]),
                { label: "Total", value: metres(work.lmc.totalMetres) },
              ]}
            />
          </SectionCard>
          <SectionCard title="GI by size">
            <DetailRows
              rows={[
                { label: '½"', value: metres(work.gi.halfInch) },
                ...(work.gi.threeQuarterInch ? [{ label: '¾"', value: metres(work.gi.threeQuarterInch) }] : []),
                ...(work.gi.oneInch ? [{ label: '1"', value: metres(work.gi.oneInch) }] : []),
                ...(work.gi.oneAndHalfInch ? [{ label: '1½"', value: metres(work.gi.oneAndHalfInch) }] : []),
                ...(work.gi.twoInch ? [{ label: '2"', value: metres(work.gi.twoInch) }] : []),
                { label: "Total", value: metres(work.gi.totalMetres) },
              ]}
            />
          </SectionCard>
        </div>
      ) : null}

    </div>
  );
}

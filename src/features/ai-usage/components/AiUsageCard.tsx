"use client";

import Link from "next/link";
import { ArrowRightIcon, SparkleIcon } from "@phosphor-icons/react";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { formatInr, formatUsd, useAiUsage } from "../ai-usage.service";

/** Dashboard card: AI meter scans in the last 30 days and the credit left. Admins only. */
export function AiUsageCard() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin" || user?.role === "super_admin";
  const { data, isLoading, isError } = useAiUsage(30, { enabled: isAdmin });
  if (!isAdmin || isError) return null;

  const credit = data?.credit;
  const usedShare = credit && credit.balanceUsd > 0 ? Math.min(credit.usedSinceUsd / credit.balanceUsd, 1) : 0;
  const low = credit ? credit.remainingUsd < 1 : false;

  return (
    <section className="rounded-card border border-border bg-card p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <SparkleIcon size={18} weight="fill" />
          </span>
          <div>
            <h2 className="text-section-title">AI meter scans</h2>
            <p className="text-xs text-muted-foreground">Last 30 days</p>
          </div>
        </div>
        <Link href="/dashboard/ai-usage" className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline">
          Details <ArrowRightIcon size={13} />
        </Link>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-3">
        <div>
          <dt className="text-xs text-muted-foreground">Scans</dt>
          <dd className="text-lg font-semibold tabular-nums">{isLoading ? "-" : data?.totals.scans ?? 0}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Cost</dt>
          <dd className="text-lg font-semibold tabular-nums">{isLoading ? "-" : formatUsd(data?.totals.costUsd ?? 0)}</dd>
          {data ? <dd className="text-[11px] text-muted-foreground">{formatInr(data.totals.costUsd)}</dd> : null}
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Credit left</dt>
          <dd className={`text-lg font-semibold tabular-nums ${low ? "text-destructive" : ""}`}>
            {isLoading ? "-" : credit ? formatUsd(credit.remainingUsd) : "Not set"}
          </dd>
          {credit ? <dd className="text-[11px] text-muted-foreground">of {formatUsd(credit.balanceUsd)}</dd> : null}
        </div>
      </dl>

      {credit ? (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div className={`h-full rounded-full ${low ? "bg-destructive" : "bg-primary"}`} style={{ width: `${(1 - usedShare) * 100}%` }} />
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          Enter the balance from the Anthropic Console on the details page to track credit left.
        </p>
      )}
    </section>
  );
}

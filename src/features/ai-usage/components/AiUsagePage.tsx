"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CoinsIcon, PencilSimpleIcon, ScanIcon, SparkleIcon, WarningIcon } from "@phosphor-icons/react";
import { DashboardStatCard } from "@/components/shared/DashboardStatCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageLoading } from "@/components/shared/PageLoading";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatInr, formatUsd, useAiUsage, useSaveAiCredit, type AiUsage } from "../ai-usage.service";

const PERIODS = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
];

const dateTime = (value: string) =>
  new Date(value).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export function AiUsagePage() {
  const [days, setDays] = useState(30);
  const [creditOpen, setCreditOpen] = useState(false);
  const { data, isLoading, isError, refetch } = useAiUsage(days);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="AI meter scans"
        description="Who scanned which meter, what it cost, and how much Anthropic credit is left."
        backHref="/dashboard"
        actions={
          <div className="flex rounded-lg border border-border bg-card p-0.5" role="group" aria-label="Period">
            {PERIODS.map((period) => (
              <button
                key={period.days}
                type="button"
                onClick={() => setDays(period.days)}
                aria-pressed={days === period.days}
                className={cn(
                  "rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors",
                  days === period.days ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {period.label}
              </button>
            ))}
          </div>
        }
      />

      {isLoading ? (
        <PageLoading className="min-h-[40vh]" />
      ) : isError || !data ? (
        <div className="rounded-card border border-border bg-card shadow-card">
          <EmptyState
            illustration="error"
            title="Couldn't load AI usage"
            description="The server may not be updated yet."
            action={{ label: "Retry", onClick: () => void refetch() }}
          />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <DashboardStatCard label="Scans" value={data.totals.scans} icon={ScanIcon} tone="primary"
              helperText={data.totals.failed ? `${data.totals.failed} failed` : "All read"} />
            <DashboardStatCard label="Cost" value={formatUsd(data.totals.costUsd)} icon={CoinsIcon} tone="info"
              helperText={formatInr(data.totals.costUsd)} />
            <DashboardStatCard label="Read again by Sonnet" value={data.totals.careful} icon={SparkleIcon} tone="warning"
              helperText="When the first read wasn't sure" />
            <CreditTile credit={data.credit} onEdit={() => setCreditOpen(true)} />
          </div>

          <DailyBars daily={data.daily} />

          <div className="grid items-start gap-5 xl:grid-cols-[0.9fr_1.6fr]">
            <SectionCard title="By person" className="min-w-0 overflow-hidden">
              {data.byUser.length ? (
                <div className="-mx-5 -mb-5 overflow-x-auto border-t border-border">
                  <Table>
                    <TableHeader className="bg-surface-muted text-xs">
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead className="text-right">Scans</TableHead>
                        <TableHead className="text-right">Cost</TableHead>
                        <TableHead>Last scan</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.byUser.map((row) => (
                        <TableRow key={row.userId ?? row.name}>
                          <TableCell className="font-medium">{row.name}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.scans}
                            {row.failed ? <span className="text-xs text-destructive"> ({row.failed} failed)</span> : null}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{formatUsd(row.costUsd)}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">{dateTime(row.lastScanAt)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No scans in this period.</p>
              )}
            </SectionCard>

            <SectionCard title="Recent scans" className="min-w-0 overflow-hidden">
              {data.recent.length ? (
                <div className="-mx-5 -mb-5 overflow-x-auto border-t border-border">
                  <Table className="min-w-[760px]">
                    <TableHeader className="bg-surface-muted text-xs">
                      <TableRow>
                        <TableHead>When</TableHead>
                        <TableHead>By</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Read</TableHead>
                        <TableHead className="text-right">Cost</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.recent.map((row) => (
                        <TableRow key={row.id} className="align-top">
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{dateTime(row.createdAt)}</TableCell>
                          <TableCell className="text-sm">{row.userName ?? "-"}</TableCell>
                          <TableCell className="text-sm">
                            {row.customerId && row.customerName ? (
                              <Link href={`/customers/${row.customerId}`} className="font-medium text-primary hover:underline">
                                {row.customerName}
                              </Link>
                            ) : (
                              "-"
                            )}
                            {row.trBpNumber ? <div className="text-xs text-muted-foreground">{row.trBpNumber}</div> : null}
                          </TableCell>
                          <TableCell className="text-xs">
                            {row.status === "failed" ? (
                              <span className="inline-flex items-center gap-1 text-destructive">
                                <WarningIcon size={13} /> {row.error ?? "Failed"}
                              </span>
                            ) : (
                              <ScanResult result={row.result} />
                            )}
                            <div className="mt-0.5 text-[11px] text-muted-foreground">{row.models.replaceAll("claude-", "")}</div>
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums">{formatUsd(row.costUsd)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No scans in this period.</p>
              )}
            </SectionCard>
          </div>

          <CreditDialog key={creditOpen ? "open" : "closed"} open={creditOpen} onOpenChange={setCreditOpen} credit={data.credit} />
        </>
      )}
    </div>
  );
}

function ScanResult({ result }: { result: AiUsage["recent"][number]["result"] }) {
  if (!result) return <span className="text-muted-foreground">-</span>;
  const unsure = (key: "meterNo" | "reading") => result.confidence?.[key] && result.confidence[key] !== "high";
  return (
    <div className="space-y-0.5">
      <div>
        Meter <span className={cn("font-mono", unsure("meterNo") && "text-warning-foreground")}>{result.meterNo || "-"}</span>
        {result.duplicate ? <span className="ml-1 text-destructive">(duplicate)</span> : null}
      </div>
      <div>
        Reading <span className={cn("font-mono", unsure("reading") && "text-warning-foreground")}>{result.reading || "-"}</span>
        {result.meterType ? <span className="text-muted-foreground"> · {result.meterType}</span> : null}
      </div>
    </div>
  );
}

function CreditTile({ credit, onEdit }: { credit: AiUsage["credit"]; onEdit: () => void }) {
  const low = credit ? credit.remainingUsd < 1 : false;
  return (
    <div className={cn("rounded-card border bg-card p-4 shadow-card", low ? "border-destructive/50" : "border-border")}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs text-muted-foreground">Credit left (estimate)</p>
        <Button variant="ghost" size="icon-sm" aria-label="Update credit balance" title="Update credit balance" onClick={onEdit}>
          <PencilSimpleIcon size={14} />
        </Button>
      </div>
      {credit ? (
        <>
          <p className={cn("text-2xl font-semibold tabular-nums", low && "text-destructive")}>{formatUsd(credit.remainingUsd)}</p>
          <p className="text-xs text-muted-foreground">
            {formatUsd(credit.balanceUsd)} on {new Date(credit.asOf).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })} −{" "}
            {formatUsd(credit.usedSinceUsd)} used since
          </p>
        </>
      ) : (
        <>
          <p className="text-2xl font-semibold">Not set</p>
          <button type="button" onClick={onEdit} className="text-xs font-medium text-primary hover:underline">
            Enter the balance from the Anthropic Console
          </button>
        </>
      )}
    </div>
  );
}

function DailyBars({ daily }: { daily: AiUsage["daily"] }) {
  if (!daily.length) return null;
  const max = Math.max(...daily.map((day) => day.scans), 1);
  return (
    <SectionCard title="Scans per day">
      <div className="flex h-28 items-end gap-1" role="img" aria-label="Scans per day">
        {daily.map((day) => (
          <div
            key={day.day}
            title={`${day.day}: ${day.scans} scans, ${formatUsd(day.costUsd)}`}
            className="min-w-1 flex-1 rounded-t bg-primary/80 hover:bg-primary"
            style={{ height: `${Math.max((day.scans / max) * 100, 4)}%` }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
        <span>{daily[0]!.day}</span>
        <span>{daily.at(-1)!.day}</span>
      </div>
    </SectionCard>
  );
}

function CreditDialog({
  open,
  onOpenChange,
  credit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  credit: AiUsage["credit"];
}) {
  const save = useSaveAiCredit();
  const [balance, setBalance] = useState(credit ? credit.remainingUsd.toFixed(2) : "");

  async function submit() {
    const value = Number(balance);
    if (!Number.isFinite(value) || value < 0) {
      toast.error("Enter the balance in dollars, e.g. 5 or 4.82");
      return;
    }
    try {
      await save.mutateAsync({ balanceUsd: value, asOf: new Date().toISOString() });
      toast.success("Credit balance saved");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save the balance");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Update AI credit balance</DialogTitle>
          <DialogDescription>
            Open console.anthropic.com → Billing and type the credit balance shown there. Scans after now are taken
            off it. Update it again after adding credit.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="ai-credit">Balance (USD)</Label>
          <Input id="ai-credit" inputMode="decimal" value={balance} placeholder="5.00" onChange={(event) => setBalance(event.target.value)} />
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={() => void submit()} disabled={save.isPending}>
            {save.isPending ? "Saving..." : "Save balance"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

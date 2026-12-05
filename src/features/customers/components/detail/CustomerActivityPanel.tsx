"use client";

import { useMemo } from "react";
import { format } from "date-fns";
import { ListTable, useListState, type ListColumn } from "@/components/shared/list";
import { useRecentActivityQuery } from "@/features/dashboard/queries/useRecentActivityQuery";
import type { RecentActivityRow } from "@/features/dashboard/services/recent-activity.api";
import {
  activityActorLabel,
  activityRowClass,
  activityTypeLabel,
} from "@/features/dashboard/services/recent-activity.presentation";

/** Everything that happened to one customer (the Recent Activity feed, filtered to it). */
export function CustomerActivityPanel({ customerId }: { customerId: string }) {
  const list = useListState({ pageSize: 25, storageKey: "customer-activity" });
  const { data: result, isLoading, isError, refetch } = useRecentActivityQuery({
    customerId,
    page: list.page,
    limit: list.pageSize,
    search: list.debouncedSearch || undefined,
    sort: "newest",
  });
  const rows = useMemo(() => result?.data ?? [], [result]);

  return (
    <ListTable
      itemLabel="activity"
      rows={rows}
      total={result?.pagination?.total ?? rows.length}
      columns={columns}
      state={list}
      searchPlaceholder="Search this customer's activity..."
      isLoading={isLoading}
      isError={isError}
      onRetry={() => void refetch()}
      getRowClassName={activityRowClass}
      empty={{ illustration: "checklist", title: "No activity yet", description: "Changes to this customer will show up here." }}
    />
  );
}

const columns: ListColumn<RecentActivityRow>[] = [
  { id: "occurredAt", header: "Date / time", width: 170, hideable: false, value: (row) => formatDate(row.occurredAt) },
  { id: "title", header: "Activity", width: 230, isTitle: true, hideable: false, value: (row) => row.title },
  { id: "type", header: "Type", width: 110, value: (row) => activityTypeLabel(row.type) },
  { id: "actor", header: "By", width: 190, value: (row) => activityActorLabel(row) },
  { id: "description", header: "Details", width: 360, grow: true, value: (row) => row.description },
];

function formatDate(occurredAt: string) {
  const date = new Date(occurredAt.replace(" ", "T"));
  return Number.isNaN(date.getTime()) ? occurredAt || "—" : format(date, "dd MMM yyyy, hh:mm a");
}

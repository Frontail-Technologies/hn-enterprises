"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircleIcon, EyeIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import type { ListColumn } from "@/components/shared/list";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { useBillsQuery } from "@/features/commercial/hooks/useBills";
import { usePaymentsQuery } from "@/features/commercial/hooks/usePayments";
import { getBillHref } from "@/features/commercial/utils/billing.utils";
import { formatDate, money } from "@/features/commercial/utils/format";
import { ApproveCustomersDialog } from "@/features/customers/components/bulk/ApproveCustomersDialog";
import { useCustomersQuery } from "@/features/customers/queries/useCustomersQuery";
import { SectionReviewPanel } from "@/features/customers/review/SectionReviewPanel";
import { REVIEW_SECTIONS, type ReviewSectionKey } from "@/features/customers/review/section-review";
import { getAdminSummaryStatDefinition } from "@/features/dashboard/services/dashboard-summary-stats.service";
import { SummaryStatShell } from "../SummaryStatShell";

type PendingApprovalRow = {
  id: string;
  /** Set on a customer row: it can be approved from here. */
  customerId?: string;
  type: "Customer" | "Payment" | "Bill";
  reference: string;
  detail: string;
  amount: string;
  /** Raw amount for sorting; null for surveys (shown as "-"). */
  amountValue: number | null;
  status: string;
  date: string;
  actionHref: string;
};

const columns: ListColumn<PendingApprovalRow>[] = [
  { id: "type", header: "Type", width: 110, pin: true, sortable: true, columnFilter: true, value: (row) => row.type },
  {
    id: "reference",
    header: "Reference",
    width: 220,
    pin: true,
    hideable: false,
    sortable: true,
    columnFilter: true,
    value: (row) => row.reference,
    cell: (row) => (
      <Link href={row.actionHref} className="font-semibold text-foreground hover:text-primary">
        {row.reference}
      </Link>
    ),
  },
  { id: "detail", header: "Detail", width: 160, grow: true, columnFilter: true, value: (row) => row.detail },
  { id: "amount", header: "Amount", width: 130, align: "end", sortable: true, columnFilter: true, value: (row) => row.amountValue, cell: (row) => row.amount },
  { id: "date", header: "Date", width: 130, sortable: true, columnFilter: true, value: (row) => row.date, cell: (row) => formatDate(row.date) },
  { id: "status", header: "Status", width: 340, sortable: true, columnFilter: true, value: (row) => row.status, cell: (row) => <StatusBadge status={row.status} /> },
];

export function PendingApprovalsSummaryDetail({ projectId, city }: { projectId: string; city: string }) {
  const scopedProjectId = projectId === "all" ? undefined : projectId;
  const scopedCity = city === "all" ? undefined : city;

  // Server-scoped: only customers with a pending survey approval, in this
  // project/city - not the full customer table.
  const customersQuery = useCustomersQuery({
    projectId: scopedProjectId,
    city: scopedCity,
    statKey: "pending-survey-approval",
  });
  const paymentsQuery = usePaymentsQuery({
    projectId: scopedProjectId,
    city: scopedCity,
    status: "Submitted",
  });
  const billsQuery = useBillsQuery({
    projectId: scopedProjectId,
    status: "Submitted",
  });
  const pendingSurveyCustomers = useMemo(() => customersQuery.data ?? [], [customersQuery.data]);
  const payments = useMemo(() => paymentsQuery.data ?? [], [paymentsQuery.data]);
  const bills = useMemo(() => billsQuery.data ?? [], [billsQuery.data]);

  const rows = useMemo<PendingApprovalRow[]>(() => {
    const surveyRows: PendingApprovalRow[] = pendingSurveyCustomers.map((customer) => {
      const name = customer.customerConnection.customerName;
      const trBp = customer.customerConnection.trBpNo;
      // Sections a supervisor submitted that wait for approval.
      const waiting = Object.entries(customer.reviews ?? {}).filter(([, review]) => review.state === "submitted");
      const latest = waiting.map(([, review]) => review.submittedAt ?? "").sort().pop() ?? "";
      return {
        id: `survey-${customer.id}`,
        customerId: customer.id,
        type: "Customer",
        reference: trBp ? `${name} (${trBp})` : name,
        detail: customer.projectName,
        amount: "-",
        amountValue: null,
        status: waiting.length
          ? `Waiting: ${waiting.map(([key]) => REVIEW_SECTIONS[key as ReviewSectionKey]).join(", ")}`
          : "Submitted",
        date: latest ? latest.slice(0, 10) : "",
        actionHref: `/customers/${customer.id}`,
      };
    });

    const paymentRows: PendingApprovalRow[] = payments.map((payment) => ({
        id: `payment-${payment.id}`,
        type: "Payment",
        reference: payment.paidTo,
        detail: payment.purpose || payment.category,
        amount: money(payment.amount),
        amountValue: payment.amount,
        status: payment.status,
        date: payment.paymentDate,
        actionHref: "/payments",
      }));

    const billRows: PendingApprovalRow[] = bills.map((bill) => ({
      id: `bill-${bill.id}`,
      type: "Bill",
      reference: bill.billNumber,
      detail: bill.dueDate ? `Due ${formatDate(bill.dueDate)}` : "-",
      amount: money(bill.totalAmount),
      amountValue: bill.totalAmount,
      status: bill.status,
      date: bill.billDate,
      actionHref: getBillHref(bill),
    }));

    return [...surveyRows, ...paymentRows, ...billRows].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }, [pendingSurveyCustomers, payments, bills]);

  const [approving, setApproving] = useState<{ ids: string[]; clear?: () => void } | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const customerIdOf = new Map(rows.flatMap((row) => (row.customerId ? [[row.id, row.customerId] as const] : [])));

  return (
    <>
    <SummaryStatShell
      title={getAdminSummaryStatDefinition("pending-approvals").title}
      searchPlaceholder="Search pending approvals..."
      columns={columns}
      rows={rows}
      getRowHref={(row) => row.actionHref}
      isLoading={customersQuery.isLoading || paymentsQuery.isLoading || billsQuery.isLoading}
      isError={customersQuery.isError || paymentsQuery.isError || billsQuery.isError}
      onRetry={() => {
        void customersQuery.refetch();
        void paymentsQuery.refetch();
        void billsQuery.refetch();
      }}
      emptyIllustration="allClear"
      emptyTitle="No approvals pending"
      onRowOpen={(row) => {
        if (!row.customerId) return false;
        setViewing(row.customerId);
        return true;
      }}
      rowActions={(row) => [
        { id: "view", label: "See what was filled", icon: EyeIcon, hidden: !row.customerId, onSelect: () => setViewing(row.customerId!) },
        { id: "approve", label: "Approve", icon: CheckCircleIcon, hidden: !row.customerId, onSelect: () => setApproving({ ids: [row.customerId!] }) },
      ]}
      bulkActions={(selectedIds, clear) => {
        // Payments and bills are approved on their own pages.
        const ids = selectedIds.flatMap((id) => customerIdOf.get(id) ?? []);
        return (
          <Button type="button" size="sm" disabled={!ids.length} onClick={() => setApproving({ ids, clear })}>
            <CheckCircleIcon size={14} /> Approve {ids.length || ""} customer{ids.length === 1 ? "" : "s"}
          </Button>
        );
      }}
    />
    <ApproveCustomersDialog ids={approving?.ids ?? null} onClose={() => setApproving(null)} onDone={approving?.clear} />
    <SectionReviewPanel customerId={viewing} onClose={() => setViewing(null)} />
    </>
  );
}

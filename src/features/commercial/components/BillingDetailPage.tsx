"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BuildingsIcon, CalendarBlankIcon, ClockIcon, DownloadSimpleIcon, NotePencilIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { ListTable, useClientRows, useListState, type ListColumn } from "@/components/shared/list";
import { DeleteConfirmDialog } from "@/components/shared/DeleteConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { DetailRows, ProgressList, RecordHeader, RecordLayout } from "@/components/shared/record";
import { LockedMark, LockToggle } from "@/components/shared/RecordLock";
import { SectionCard } from "@/components/shared/SectionCard";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { exportGridToExcel } from "@/lib/export-excel";
import { useProjectQuery } from "@/features/projects/hooks/useProjects";
import { useBillPaymentsQuery, useBillQuery, useDeleteBill, useDeleteBillPayment, useUpdateBillPaymentStatus } from "../hooks/useBills";
import { getBillingPaymentColumns } from "../hooks/billing-payment.columns";
import { buildInvoiceGrid } from "../mappers/billing-invoice.mapper";
import type { BillPayment, BillPaymentStatus } from "../types/bill.types";
import { pendingClass, receivedClass } from "../utils/billing.utils";
import { formatDate, money } from "../utils/format";
import { BillDialog } from "./billing/BillDialog";
import { PaymentDialog } from "./billing/PaymentDialog";
import { PageLoading } from "@/components/shared/PageLoading";
import { isPdfName, resolveFileUrl } from "@/lib/upload";
import { useBreadcrumbLabel } from "@/components/layout/BreadcrumbLabelContext";
import { ReleaseAmountDialog } from "./billing/ReleaseAmountDialog";
import { FileTypeIcon } from "@/components/shared/FileTypeIcon";

export function BillingDetailPage({
  id,
  basePath = "/billing",
  royaltyMode = false,
  client = false,
}: {
  id: string;
  basePath?: string;
  royaltyMode?: boolean;
  /** A bill raised to the client (Billing → Client Billing). */
  client?: boolean;
}) {
  const router = useRouter();
  const billingType = royaltyMode ? "hn" : client ? "client" : "standard";
  const { data: bill, isLoading, isError } = useBillQuery(id, billingType);
  const {
    data: payments = [],
    isLoading: paymentsLoading,
    isError: paymentsError,
    refetch: refetchPayments,
  } = useBillPaymentsQuery(id);
  const { data: project } = useProjectQuery(bill?.projectId ?? "");
  const deleteMutation = useDeleteBill();
  const updatePaymentStatus = useUpdateBillPaymentStatus(id);
  const deletePayment = useDeleteBillPayment(id);
  useBreadcrumbLabel(id, bill?.billNumber);

  if (isLoading) {
    return <PageLoading />;
  }

  if (isError || !bill) {
    return (
      <EmptyState
        illustration="error"
        title="Couldn't load this bill"
        description="It may have been removed, or the connection failed."
        action={{ label: `Back to ${royaltyMode ? "HN Billing" : client ? "Client Billing" : "billing"}`, onClick: () => router.push(basePath) }}
      />
    );
  }

  function handleStatusChange(paymentId: string, status: BillPaymentStatus) {
    updatePaymentStatus.mutate({ paymentId, status });
  }

  const columns = getBillingPaymentColumns({
    billId: bill.id,
    onStatusChange: handleStatusChange,
    onDelete: (paymentId) => deletePayment.mutate(paymentId),
    readOnly: bill.isLocked,
  });

  function handleDownloadInvoice() {
    if (!bill) return;
    const grid = buildInvoiceGrid(bill, project?.name, payments);
    void exportGridToExcel(`invoice-${bill.billNumber}.xlsx`, grid);
  }

  // Paid + pending is the amount billed (as the API reports it), so the bar always reaches 100% when settled.
  const billed = bill.paidAmount + bill.pendingAmount;

  return (
    <div className="flex flex-col gap-5">
      <RecordHeader
        title={bill.billNumber}
        badges={
          <>
            <StatusBadge status={bill.displayStatus} />
            <LockedMark record={bill} />
          </>
        }
        meta={[
          { icon: BuildingsIcon, label: bill.projectName },
          { icon: CalendarBlankIcon, label: `Billed ${formatDate(bill.billDate)}` },
          { icon: ClockIcon, label: bill.dueDate ? `Due ${formatDate(bill.dueDate)}` : null },
        ]}
        figure={{
          label: "Balance due",
          value: <span className={pendingClass(bill)}>{money(bill.pendingAmount)}</span>,
        }}
        actions={
          <>
            <LockToggle full type="bill" id={bill.id} record={bill} />
            {bill.isLocked ? null : (
              <>
                <BillDialog
                  bill={bill}
                  triggerLabel="Edit Bill"
                  icon={<NotePencilIcon size={15} />}
                  tdsGstLabel={royaltyMode ? "Royalty" : "TDS (GST)"}
                  billingType={billingType}
                />
                <DeleteConfirmDialog
                  itemName={`Bill ${bill.billNumber}`}
                  description="It moves to the Recycle Bin with its payments and can be restored within 30 days."
                  variant="full"
                  onConfirm={() =>
                    deleteMutation.mutate(bill.id, {
                      onSuccess: () => router.push(basePath),
                    })
                  }
                />
              </>
            )}
          </>
        }
      />

      <RecordLayout
        rail={
          <div className="flex flex-col gap-5">
          <SectionCard title="Bill summary">
            <div className="flex flex-col gap-4">
              <ProgressList items={[{ label: "Collected", value: bill.paidAmount, total: billed }]} />
              <DetailRows
                rows={[
                  { label: "Bill amount", value: money(bill.totalAmount) },
                  { label: "Tax", value: money(bill.tax) },
                  { label: "TDS (Income tax)", value: money(bill.tdsIncome) },
                  { label: royaltyMode ? "Royalty" : "TDS (GST)", value: money(bill.tdsGst) },
                  { label: "PRS", value: money(bill.prs) },
                  {
                    label: "Bank guarantee",
                    value: (
                      <span className="flex items-center justify-end gap-2">
                        {money(bill.bgHeld)} held{bill.bgReleased ? ` · ${money(bill.bgReleased)} released` : ""}
                        {bill.bgHeld > 0 && !bill.isLocked ? <ReleaseAmountDialog billId={bill.id} kind="bg" held={bill.bgHeld} /> : null}
                      </span>
                    ),
                  },
                  {
                    label: "Hold amount",
                    value: (
                      <span className="flex items-center justify-end gap-2">
                        {money(bill.holdHeld)} held{bill.holdReleased ? ` · ${money(bill.holdReleased)} released` : ""}
                        {bill.holdHeld > 0 && !bill.isLocked ? <ReleaseAmountDialog billId={bill.id} kind="hold" held={bill.holdHeld} /> : null}
                      </span>
                    ),
                  },
                  { label: "Net to receive", value: money(bill.netPayable) },
                  { label: "Received", value: <span className={receivedClass(bill)}>{money(bill.paidAmount)}</span> },
                  { label: "Pending", value: <span className={pendingClass(bill)}>{money(bill.pendingAmount)}</span> },
                  { label: "Bill date", value: formatDate(bill.billDate) },
                  { label: "Due date", value: bill.dueDate ? formatDate(bill.dueDate) : null },
                  { label: "Remarks", value: bill.remarks },
                ]}
              />
            </div>
          </SectionCard>
          {bill.attachments.length ? (
            <SectionCard title="Bill attachments">
              <ul className="grid grid-cols-3 gap-2">
                {bill.attachments.map((item) => (
                  <li key={item.id}>
                    <a
                      href={resolveFileUrl(item.fileUrl)}
                      target="_blank"
                      rel="noreferrer"
                      title={item.label || item.fileName}
                      className="block aspect-square overflow-hidden rounded-md border border-border bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      {isPdfName(item.fileName) || isPdfName(item.fileUrl) ? (
                        <span className="flex size-full flex-col items-center justify-center gap-1 p-1 text-center">
                          <FileTypeIcon name={item.fileName || item.fileUrl} size={36} />
                          <span className="line-clamp-2 text-[11px] text-muted-foreground">{item.label || "PDF"}</span>
                        </span>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={resolveFileUrl(item.fileUrl)} alt={item.label || "Bill photo"} className="size-full object-cover" />
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            </SectionCard>
          ) : null}
          </div>
        }
      >
        <section className="flex flex-col gap-3">
          <h2 className="text-section-title">Payment history</h2>
          <PaymentHistory
            payments={payments}
            columns={columns}
            isLoading={paymentsLoading}
            isError={paymentsError}
            onRetry={() => void refetchPayments()}
            actions={
              <>
                {bill.isLocked ? null : <PaymentDialog billId={bill.id} />}
                <Button type="button" variant="outline" size="compact" onClick={handleDownloadInvoice}>
                  <DownloadSimpleIcon size={14} />
                  Download Invoice
                </Button>
              </>
            }
          />
        </section>
      </RecordLayout>
    </div>
  );
}

function PaymentHistory({
  payments,
  columns,
  isLoading,
  isError,
  onRetry,
  actions,
}: {
  payments: BillPayment[];
  columns: ListColumn<BillPayment>[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  actions: ReactNode;
}) {
  const list = useListState({ pageSize: 25, storageKey: "bill-payments" });
  const { pageRows, total } = useClientRows(payments, list, { columns });

  return (
    <ListTable
      itemLabel="payment"
      rows={pageRows}
      total={total}
      columns={columns}
      state={list}
      searchPlaceholder="Search payments..."
      isLoading={isLoading}
      isError={isError}
      onRetry={onRetry}
      actions={actions}
      empty={{ illustration: "billing", title: "No payments recorded", description: "Payments added against this bill will appear here." }}
    />
  );
}

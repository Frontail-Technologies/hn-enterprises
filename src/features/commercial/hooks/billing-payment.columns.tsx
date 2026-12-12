import type { ListColumn } from "@/components/shared/list";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DeleteConfirmDialog } from "@/components/shared/DeleteConfirmDialog";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PaymentDialog } from "../components/billing/PaymentDialog";
import type { BillPayment, BillPaymentStatus } from "../types/bill.types";
import { formatDate, money } from "../utils/format";

/** Bank guarantee / hold releases change the released figures too: those are deleted and recorded again, not edited. */
const isRelease = (row: BillPayment) => /^(Bank guarantee|Hold amount) released/.test(row.remarks ?? "");

const paymentStatuses: BillPaymentStatus[] = ["Cleared", "Pending", "Bounced"];

export function getBillingPaymentColumns(params: {
  billId: string;
  onStatusChange: (paymentId: string, status: BillPaymentStatus) => void;
  onDelete: (paymentId: string) => void;
  /** Locked bill: the status is only shown. */
  readOnly?: boolean;
}): ListColumn<BillPayment>[] {
  const { billId, onStatusChange, onDelete, readOnly = false } = params;

  return [
    {
      id: "paymentDate",
      header: "Date",
      width: 130,
      sortable: true,
      hideable: false,
      value: (row) => row.paymentDate,
      cell: (row) => formatDate(row.paymentDate),
    },
    {
      id: "amount",
      header: "Amount",
      width: 140,
      align: "end",
      sortable: true,
      value: (row) => row.amount,
      cell: (row) => <span className="font-semibold">{money(row.amount)}</span>,
    },
    { id: "mode", header: "Payment Method", width: 150, sortable: true, value: (row) => row.mode },
    {
      id: "referenceNumber",
      header: "Payment Reference",
      width: 190,
      sortable: true,
      value: (row) => row.referenceNumber,
      cell: (row) => row.referenceNumber || "-",
    },
    {
      id: "status",
      header: "Status",
      width: 150,
      sortable: true,
      value: (row) => row.status,
      cell: (row) => readOnly ? <StatusBadge status={row.status} /> : (
        <Select
          value={row.status}
          onValueChange={(status) => {
            if (status && status !== row.status) {
              onStatusChange(row.id, status as BillPaymentStatus);
            }
          }}
        >
          <SelectTrigger
            size="xs"
            aria-label="Payment status"
            className="cursor-pointer border-0 bg-transparent text-sm shadow-none data-[size=xs]:px-0 data-[size=xs]:text-sm hover:text-primary dark:bg-transparent dark:hover:bg-transparent"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {paymentStatuses.map((status) => (
              <SelectItem key={status} value={status}>
                {status}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ),
    },
    { id: "remarks", header: "Remarks", width: 260, grow: true, value: (row) => row.remarks },
    ...(readOnly
      ? []
      : [
          {
            id: "actions",
            header: "Actions",
            width: 96,
            hideable: false,
            cell: (row: BillPayment) => (
              <div className="flex items-center gap-1">
                {isRelease(row) ? null : <PaymentDialog billId={billId} payment={row} />}
                <DeleteConfirmDialog
                  itemName={`the payment of ${money(row.amount)}`}
                  description={
                    isRelease(row)
                      ? "The released amount goes back to held, and received / pending on the bill are worked out again. You can undo it right after, or restore it from the Recycle Bin."
                      : "Received / pending on the bill are worked out again. You can undo it right after, or restore it from the Recycle Bin."
                  }
                  onConfirm={() => onDelete(row.id)}
                />
              </div>
            ),
          } satisfies ListColumn<BillPayment>,
        ]),
  ];
}

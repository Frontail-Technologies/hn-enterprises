import type { ImagePreviewItem } from "@/components/shared/ImageUploadPreview";

export type BillStatus = "Draft" | "Submitted" | "Completed" | "Overdue";
export type BillType = "standard" | "hn" | "client";
export type BillPaymentStatus = "Pending" | "Cleared" | "Bounced";
export type PaymentMode = string;

export type Bill = {
  id: string;
  billType: BillType;
  projectId: string;
  /** Server-joined from projects - no need to load the full projects list to resolve this. */
  projectName: string;
  billNumber: string;
  billDate: string;
  dueDate: string;
  totalAmount: number;
  tax: number;
  /** Deductions by the client. */
  tdsIncome: number;
  tdsGst: number;
  prs: number;
  bankGuarantee: number;
  bgReleased: number;
  holdAmount: number;
  holdReleased: number;
  /** Bank guarantee / hold amounts the client still keeps. */
  bgHeld: number;
  holdHeld: number;
  /** total + tax - TDS - PRS - BG held - hold held. */
  netPayable: number;
  paidAmount: number;
  pendingAmount: number;
  /** Fully received (a few rupees of rounding aside). */
  isSettled: boolean;
  /** As picked by hand in the form. */
  status: BillStatus;
  /** What lists show and count: Overdue / Completed follow the due date and the money received. */
  displayStatus: BillStatus;
  isLocked: boolean;
  lockedByName: string;
  remarks: string;
  /** Bill photos. */
  attachments: ImagePreviewItem[];
};

export type BillFormValues = {
  projectId: string;
  billNumber: string;
  billDate: string;
  dueDate: string;
  totalAmount: string;
  tax: string;
  tdsIncome: string;
  tdsGst: string;
  prs: string;
  bankGuarantee: string;
  holdAmount: string;
  status: BillStatus;
  remarks: string;
  attachments: ImagePreviewItem[];
};

export type BillPayment = {
  id: string;
  billId: string;
  amount: number;
  paymentDate: string;
  mode: PaymentMode;
  referenceNumber: string;
  status: BillPaymentStatus;
  remarks: string;
};

export type BillPaymentFormValues = {
  amount: string;
  paymentDate: string;
  mode: PaymentMode;
  referenceNumber: string;
  status: BillPaymentStatus;
  remarks: string;
};

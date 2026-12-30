"use client";

import { FormField } from "@/components/shared/FormField";
import { useState, type ReactNode } from "react";
import { ArrowUUpLeftIcon, CheckCircleIcon, ClockIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { cn } from "@/lib/utils";
import { useReviewSection } from "../queries/useCustomerMutations";
import { REVIEW_SECTIONS, type ReviewSectionKey, type SectionReview } from "./section-review";

const when = (value: string | null) =>
  value ? new Date(value).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
const byLine = (name: string | null, at: string | null) => [name, when(at)].filter(Boolean).join(" · ");

/**
 * Above a customer section: whether a supervisor's submission waits for approval, was
 * approved or sent back - with Approve / Send back for admins. Nothing for a draft.
 */
export function SectionReviewBar({
  customerId,
  sectionKey,
  review,
  plain = false,
  title,
  showState = false,
  action,
  beforeApprove,
  approveLabel = "Approve",
}: {
  customerId: string;
  sectionKey: ReviewSectionKey;
  review?: SectionReview;
  /** The heading of a card where everything waits for approval: no coloured strip, quieter buttons. */
  plain?: boolean;
  /** Plain only: the card's own title, a badge with the state, and the card's own buttons. */
  title?: string;
  showState?: boolean;
  action?: ReactNode;
  /** Runs before Approve (the edit page saves its changes first); false: don't approve. */
  beforeApprove?: () => Promise<boolean>;
  approveLabel?: string;
}) {
  const { user } = useAuth();
  const canReview = user?.role === "admin" || user?.role === "super_admin";
  const mutation = useReviewSection(customerId);
  const [sendBackOpen, setSendBackOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  if (!review || review.state === "draft") return null;

  const label = REVIEW_SECTIONS[sectionKey];
  const look = {
    submitted: {
      Icon: ClockIcon,
      box: "bg-status-info/10 text-foreground",
      icon: "text-status-info",
      state: "Waiting for approval",
      title: `${label}: waiting for approval`,
      detail: byLine(review.submittedByName, review.submittedAt) ? `Submitted ${review.submittedByName ? "by " : ""}${byLine(review.submittedByName, review.submittedAt)}` : "Submitted from the mobile app",
    },
    approved: {
      Icon: CheckCircleIcon,
      box: "bg-success-soft text-foreground",
      icon: "text-success",
      state: "Approved",
      title: `${label}: approved`,
      detail: [byLine(review.reviewedByName, review.reviewedAt), review.comment].filter(Boolean).join(" - "),
    },
    sent_back: {
      Icon: ArrowUUpLeftIcon,
      box: "bg-destructive/10 text-foreground",
      icon: "text-destructive",
      state: "Sent back",
      title: `${label}: sent back`,
      detail: [review.comment, byLine(review.reviewedByName, review.reviewedAt)].filter(Boolean).join(" · ") + " · waiting for the supervisor",
    },
  }[review.state];
  const { Icon } = look;

  return (
    <div className={cn("flex flex-wrap items-center gap-3 text-sm", !plain && ["rounded-card px-4 py-3", look.box])}>
      {plain ? null : <Icon size={20} weight="fill" className={cn("shrink-0", look.icon)} />}
      <div className="min-w-0 flex-1">
        {plain ? (
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={title ? "text-section-title" : "text-card-title"}>{title ?? label}</h3>
            {showState ? <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", look.box, look.icon)}>{look.state}</span> : null}
          </div>
        ) : <p className="font-semibold">{look.title}</p>}
        {look.detail ? <p className="text-xs text-muted-foreground">{look.detail}</p> : null}
      </div>
      {action}
      {canReview ? (
        <div className="flex shrink-0 items-center gap-2">
          {review.state !== "sent_back" ? (
            <Button type="button" size="sm" variant={plain ? "ghost" : "outline"} disabled={mutation.isPending} onClick={() => setSendBackOpen(true)}>
              <ArrowUUpLeftIcon /> Send back
            </Button>
          ) : null}
          {review.state !== "approved" ? (
            <Button
              type="button"
              size="sm"
              variant={plain ? "outline" : "default"}
              disabled={mutation.isPending || preparing}
              onClick={async () => {
                if (beforeApprove) {
                  setPreparing(true);
                  const ready = await beforeApprove().finally(() => setPreparing(false));
                  if (!ready) return;
                }
                mutation.mutate({ sectionKey, decision: "approve" });
              }}
            >
              <CheckCircleIcon /> {preparing ? "Saving..." : approveLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
      {sendBackOpen ? (
        <SendBackDialog
          label={label}
          pending={mutation.isPending}
          onClose={() => setSendBackOpen(false)}
          onSend={(comment) =>
            mutation.mutate({ sectionKey, decision: "send_back", comment }, { onSuccess: () => setSendBackOpen(false) })
          }
        />
      ) : null}
    </div>
  );
}

function SendBackDialog({
  label,
  pending,
  onClose,
  onSend,
}: {
  label: string;
  pending: boolean;
  onClose: () => void;
  onSend: (comment: string) => void;
}) {
  const [comment, setComment] = useState("");
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Send back {label}</DialogTitle>
          <DialogDescription>
            The supervisor sees this reason in the mobile app, fixes the section and submits it again.
          </DialogDescription>
        </DialogHeader>
        <FormField label="Reason">
          <Textarea
            autoFocus
            rows={4}
            placeholder="What needs to be fixed?"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
        </FormField>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="button" onClick={() => onSend(comment)} disabled={pending || !comment.trim()}>
            <ArrowUUpLeftIcon /> {pending ? "Sending..." : "Send back"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

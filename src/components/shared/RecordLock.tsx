"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CopySimpleIcon, KeyIcon, LockSimpleIcon, LockSimpleOpenIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { ActionTooltip } from "@/components/shared/ActionTooltip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { apiRequest } from "@/lib/api-client";

export type LockState = { isLocked: boolean; lockedByName: string };
/** Records an admin can lock (backend: modules/locks). */
export type LockableType = "customer" | "project" | "bill" | "expense";

/** Records the mobile app can open with a PIN (customers, expenses); bills and projects aren't edited there. */
const PIN_TYPES = new Set<LockableType>(["customer", "expense"]);

const LABEL: Record<LockableType, string> = { customer: "customer", project: "project", bill: "bill", expense: "expense" };
/** Query caches to refresh after a lock change. */
const QUERY_ROOT: Record<LockableType, string> = { customer: "customers", project: "projects", bill: "bills", expense: "payments" };
const MINUTE_CHOICES = [5, 15, 30, 60, 120] as const;
const minutesLabel = (minutes: number) => (minutes < 60 ? `${minutes} minutes` : `${minutes / 60} hour${minutes === 60 ? "" : "s"}`);

const lockedText = (record: LockState) => `Locked${record.lockedByName ? ` by ${record.lockedByName}` : ""}`;

/** Small lock shown next to a locked record's title. */
export function LockedMark({ record }: { record: LockState }) {
  if (!record.isLocked) return null;
  return (
    <ActionTooltip label={lockedText(record)}>
      <span className="inline-flex shrink-0 text-warning-foreground" role="img" aria-label={lockedText(record)}>
        <LockSimpleIcon size={14} weight="fill" />
      </span>
    </ActionTooltip>
  );
}

function useSetLock(type: LockableType) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; locked: boolean; editMinutes?: number }) =>
      apiRequest(`/locks/${type}/${id}`, { method: "POST", body: JSON.stringify(body) }),
    onSuccess: (_result, { locked }) => {
      void queryClient.invalidateQueries({ queryKey: [QUERY_ROOT[type]] });
      if (type === "bill") void queryClient.invalidateQueries({ queryKey: ["projects"] });
      // Client Billing's RA bills are locked through their Payments row (a bill).
      if (type === "bill") void queryClient.invalidateQueries({ queryKey: ["client-billing"] });
      toast.success(locked ? `${LABEL[type].charAt(0).toUpperCase()}${LABEL[type].slice(1)} locked` : `${LABEL[type].charAt(0).toUpperCase()}${LABEL[type].slice(1)} unlocked`);
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't change the lock"),
  });
}

/**
 * Lock / Unlock button (admins only), and on a locked record a "PIN" button: it makes
 * a one-time PIN a supervisor types in the mobile app to edit the record for the
 * lock's time. Deleting always needs an unlock.
 */
export function LockToggle({
  type,
  id,
  record,
  full = false,
}: {
  type: LockableType;
  id: string;
  record: LockState;
  /** Button with text, for record pages. */
  full?: boolean;
}) {
  const { user } = useAuth();
  const setLock = useSetLock(type);
  const [open, setOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  if (user?.role !== "admin" && user?.role !== "super_admin") return null;

  const label = record.isLocked ? "Unlock" : "Lock";
  const Icon = record.isLocked ? LockSimpleIcon : LockSimpleOpenIcon;
  const button = (
    <Button
      type="button"
      variant={full ? "outline" : "ghost"}
      size={full ? "default" : "icon-sm"}
      aria-label={label}
      disabled={setLock.isPending}
      onClick={() => (record.isLocked ? setLock.mutate({ id, locked: false }) : setOpen(true))}
      className={record.isLocked ? "text-warning-foreground" : undefined}
    >
      <Icon size={15} weight={record.isLocked ? "fill" : "regular"} />
      {full ? label : null}
    </Button>
  );

  const pinButton = record.isLocked && PIN_TYPES.has(type) ? (
    <Button
      type="button"
      variant={full ? "outline" : "ghost"}
      size={full ? "default" : "icon-sm"}
      aria-label="Make a PIN"
      onClick={() => setPinOpen(true)}
    >
      <KeyIcon size={15} />
      {full ? "PIN" : null}
    </Button>
  ) : null;

  return (
    <>
      {pinButton ? (full ? pinButton : <ActionTooltip label="One-time PIN for the mobile app">{pinButton}</ActionTooltip>) : null}
      {full ? button : <ActionTooltip label={record.isLocked ? `Unlock (${lockedText(record)})` : "Lock"}>{button}</ActionTooltip>}
      {open ? (
        <LockDialog
          type={type}
          pending={setLock.isPending}
          onClose={() => setOpen(false)}
          onLock={async (editMinutes) => {
            await setLock.mutateAsync({ id, locked: true, editMinutes });
            setOpen(false);
          }}
        />
      ) : null}
      {pinOpen ? <PinDialog type={type} id={id} onClose={() => setPinOpen(false)} /> : null}
    </>
  );
}

function LockDialog({
  type,
  count,
  pending,
  onClose,
  onLock,
}: {
  type: LockableType;
  /** Locking several at once (list checkboxes). */
  count?: number;
  pending: boolean;
  onClose: () => void;
  onLock: (editMinutes: number) => Promise<void>;
}) {
  const [minutes, setMinutes] = useState("15");

  const submit = async () => {
    try {
      await onLock(Number(minutes));
    } catch {
      // The mutation shows the error.
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{count ? `Lock ${count} ${LABEL[type]}${count === 1 ? "" : "s"}` : `Lock this ${LABEL[type]}`}</DialogTitle>
          <DialogDescription>
            {!PIN_TYPES.has(type)
              ? `Nobody can change ${count ? "them" : "it"} while ${count ? "they are" : "it is"} locked. Unlock to edit or delete.`
              : count
              ? `Nobody can change them while they are locked. When a supervisor needs to edit one, make a one-time PIN on that ${LABEL[type]}'s page: it opens it in the mobile app for the time below.`
              : "Nobody can change it while it is locked. When a supervisor needs to edit it, make them a one-time PIN with the PIN button: it opens it in the mobile app for the time below. Deleting it needs an unlock."}
          </DialogDescription>
        </DialogHeader>
        {PIN_TYPES.has(type) ? (
        <div className="space-y-1.5 text-sm font-medium">
          <span>A PIN opens it for</span>
          <Select value={minutes} onValueChange={(value) => value && setMinutes(String(value))}>
            <SelectTrigger className="w-full" aria-label="A PIN opens it for">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MINUTE_CHOICES.map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {minutesLabel(value)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={pending}>
            <LockSimpleIcon size={15} weight="fill" /> {pending ? "Locking..." : "Lock"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Lock / Unlock for the rows ticked in a list (admins only). PINs stay per record:
 * they are made on the record's own page.
 */
export function BulkLockButtons({
  type,
  ids,
  onDone,
  size = "compact",
}: {
  type: LockableType;
  ids: string[];
  onDone?: () => void;
  size?: "compact" | "sm";
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const mutation = useMutation({
    mutationFn: (body: { locked: boolean; editMinutes?: number }) =>
      apiRequest<{ changed: number; skipped: number }>(`/locks/bulk/${type}`, { method: "POST", body: JSON.stringify({ ids, ...body }) }),
    onSuccess: (result, { locked }) => {
      void queryClient.invalidateQueries({ queryKey: [QUERY_ROOT[type]] });
      void queryClient.invalidateQueries({ queryKey: ["activity"] });
      const word = locked ? "locked" : "unlocked";
      const noun = (n: number) => `${LABEL[type]}${n === 1 ? "" : "s"}`;
      toast.success(
        `${result.changed} ${noun(result.changed)} ${word}${result.skipped ? ` · ${result.skipped} already ${word}` : ""}`,
      );
      onDone?.();
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't change the locks"),
  });
  if (user?.role !== "admin" && user?.role !== "super_admin") return null;
  const buttonClass = size === "sm" ? "h-8 gap-1 text-xs" : "gap-1";

  return (
    <>
      <Button type="button" variant="outline" size={size} className={buttonClass} disabled={mutation.isPending || !ids.length} onClick={() => setOpen(true)}>
        <LockSimpleIcon size={14} weight="fill" /> Lock
      </Button>
      <Button
        type="button"
        variant="outline"
        size={size}
        className={buttonClass}
        disabled={mutation.isPending || !ids.length}
        onClick={() => mutation.mutate({ locked: false })}
      >
        <LockSimpleOpenIcon size={14} /> Unlock
      </Button>
      {open ? (
        <LockDialog
          type={type}
          count={ids.length}
          pending={mutation.isPending}
          onClose={() => setOpen(false)}
          onLock={async (editMinutes) => {
            await mutation.mutateAsync({ locked: true, editMinutes });
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

type MadePin = { pin: string; expiresAt: string; forUserName: string | null };

/** Makes a one-time PIN for the locked record, optionally for one supervisor, and shows it once. */
function PinDialog({ type, id, onClose }: { type: LockableType; id: string; onClose: () => void }) {
  const [forUserId, setForUserId] = useState("any");
  const [made, setMade] = useState<MadePin | null>(null);
  const supervisors = useQuery({
    queryKey: ["locks", type, id, "supervisors"],
    queryFn: () => apiRequest<Array<{ id: string; name: string }>>(`/locks/${type}/${id}/supervisors`),
  });
  const status = useQuery({
    queryKey: ["locks", type, id, "status"],
    queryFn: () => apiRequest<{ editMinutes: number | null }>(`/locks/${type}/${id}`),
  });
  const makePin = useMutation({
    mutationFn: () =>
      apiRequest<MadePin>(`/locks/${type}/${id}/pin`, {
        method: "POST",
        body: JSON.stringify({ forUserId: forUserId === "any" ? null : forUserId }),
      }),
    onSuccess: setMade,
    onError: (error: Error) => toast.error(error.message || "Couldn't make a PIN"),
  });
  const editMinutes = status.data?.editMinutes ?? 15;

  const copy = async () => {
    if (!made) return;
    try {
      await navigator.clipboard.writeText(made.pin);
      toast.success("PIN copied");
    } catch {
      toast.error("Couldn't copy - read it out instead");
    }
  };

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>One-time PIN</DialogTitle>
          <DialogDescription>
            Give it to the supervisor who needs to edit this {LABEL[type]}. In the mobile app it opens it for{" "}
            {minutesLabel(editMinutes)}. It works once and stops working if it isn&apos;t used within 30 minutes.
          </DialogDescription>
        </DialogHeader>
        {made ? (
          <div className="space-y-3 text-center">
            <p className="font-mono text-4xl font-bold tracking-[0.3em] tabular-nums">{made.pin}</p>
            <p className="text-xs text-muted-foreground">
              {made.forUserName ? `Only for ${made.forUserName} · ` : "For any supervisor of this project · "}
              valid till {new Date(made.expiresAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
            </p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => void copy()}>
                <CopySimpleIcon size={15} /> Copy
              </Button>
              <Button type="button" onClick={onClose}>
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <>
            <div className="space-y-1.5 text-sm font-medium">
              <span>For</span>
              <Select value={forUserId} onValueChange={(value) => value && setForUserId(String(value))}>
                <SelectTrigger className="w-full" aria-label="PIN for">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any supervisor of this project</SelectItem>
                  {(supervisors.data ?? []).map((person) => (
                    <SelectItem key={person.id} value={person.id}>
                      Only {person.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="button" onClick={() => makePin.mutate()} disabled={makePin.isPending}>
                <KeyIcon size={15} /> {makePin.isPending ? "Making..." : "Make PIN"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

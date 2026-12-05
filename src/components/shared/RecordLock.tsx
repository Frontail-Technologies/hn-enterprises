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

  const pinButton = record.isLocked ? (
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
  pending,
  onClose,
  onLock,
}: {
  type: LockableType;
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
          <DialogTitle>Lock this {LABEL[type]}</DialogTitle>
          <DialogDescription>
            Nobody can change it while it is locked. When a supervisor needs to edit it, make them a one-time PIN with the
            PIN button: it opens it in the mobile app for the time below. Deleting it needs an unlock.
          </DialogDescription>
        </DialogHeader>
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

"use client";

import { LockSimpleIcon, LockSimpleOpenIcon } from "@phosphor-icons/react";
import { ActionTooltip } from "@/components/shared/ActionTooltip";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/hooks/useAuth";

export type LockState = { isLocked: boolean; lockedByName: string };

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

/** Lock / Unlock button (admins only): a locked record can't be edited or deleted by anyone. */
export function LockToggle({
  record,
  onToggle,
  isPending,
  full = false,
}: {
  record: LockState;
  onToggle: (locked: boolean) => void;
  isPending: boolean;
  /** Button with text, for record pages. */
  full?: boolean;
}) {
  const { user } = useAuth();
  if (user?.role !== "admin" && user?.role !== "super_admin") return null;
  const label = record.isLocked ? "Unlock" : "Lock";
  const Icon = record.isLocked ? LockSimpleIcon : LockSimpleOpenIcon;
  const button = (
    <Button
      type="button"
      variant={full ? "outline" : "ghost"}
      size={full ? "sm" : "icon-sm"}
      aria-label={label}
      disabled={isPending}
      onClick={() => onToggle(!record.isLocked)}
      className={record.isLocked ? "text-warning-foreground" : undefined}
    >
      <Icon size={15} weight={record.isLocked ? "fill" : "regular"} />
      {full ? label : null}
    </Button>
  );
  return full ? button : <ActionTooltip label={record.isLocked ? `Unlock (${lockedText(record)})` : "Lock"}>{button}</ActionTooltip>;
}

"use client";

import Link from "next/link";
import { BuildingsIcon, HashIcon, MapPinIcon, NotePencilIcon, PhoneIcon } from "@phosphor-icons/react";
import { buttonVariants } from "@/components/ui/button";
import { RecordHeader } from "@/components/shared/record";
import { LockedMark, LockToggle } from "@/components/shared/RecordLock";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { Customer } from "../../types/customer.types";

export function CustomerDetailHeader({ customer }: { customer: Customer }) {
  const connection = customer.customerConnection;
  const place = customer.city;

  return (
    <RecordHeader
      title={connection.customerName}
      badges={
        <>
          <StatusBadge status={connection.connectionType} />
          <StatusBadge status={customer.status} />
          <LockedMark record={{ isLocked: Boolean(customer.isLocked), lockedByName: customer.lockedByName ?? "" }} />
        </>
      }
      meta={[
        { icon: HashIcon, label: connection.trBpNo ? `TR/BP ${connection.trBpNo}` : null },
        { icon: PhoneIcon, label: connection.mobileNo },
        {
          icon: BuildingsIcon,
          label: customer.projectName ? (
            <Link href={`/projects/${customer.projectId}`} className="hover:text-foreground hover:underline">
              {customer.projectName}
            </Link>
          ) : null,
        },
        { icon: MapPinIcon, label: place },
      ]}
      actions={
        <>
          <LockToggle full type="customer" id={customer.id} record={{ isLocked: Boolean(customer.isLocked), lockedByName: customer.lockedByName ?? "" }} />
          {customer.isLocked ? null : (
            <Link href={`/customers/${customer.id}?mode=edit`} className={buttonVariants({ variant: "default" })}>
              <NotePencilIcon size={15} />
              Edit
            </Link>
          )}
        </>
      }
    />
  );
}

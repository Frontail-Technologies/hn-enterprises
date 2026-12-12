"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { SectionCard } from "@/components/shared/SectionCard";
import { formatDate } from "@/features/commercial/utils/format";
import { AppUpdateCard } from "./AppUpdateCard";
import { CHANGELOG } from "./changelog";

const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "";

/** Updates: install the latest version, and what changed in each version (newest first). */
export function WhatsNewPage() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Updates" iconName="announcements" />
      <AppUpdateCard />
      <h2 className="text-sm font-semibold text-muted-foreground">What changed in each version</h2>
      {CHANGELOG.map((entry) => (
        <SectionCard
          key={entry.version}
          title={`Version ${entry.version}`}
          action={
            <span className="text-xs text-muted-foreground">
              {formatDate(entry.date)}
              {entry.version === APP_VERSION ? <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">You are on this version</span> : null}
            </span>
          }
        >
          <ul className="space-y-3">
            {entry.items.map((item) => (
              <li key={item.title} className="flex gap-3">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                <div>
                  <p className="text-sm font-semibold">{item.title}</p>
                  {item.detail ? <p className="text-sm text-muted-foreground">{item.detail}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>
      ))}
    </div>
  );
}

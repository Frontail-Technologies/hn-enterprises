"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { UnderlineTabs } from "./UnderlineTabs";

export type SideTabGroup = { label?: string; items: Array<{ id: string; label: string; /** Waiting for approval, shown beside the name. */ count?: number }> };

/**
 * Tabs listed down the left side, for pages with too many tabs for one row
 * (Masters). Below lg they fall back to the scrolling top tabs.
 */
export function SideTabs({
  groups,
  active,
  onChange,
  children,
}: {
  groups: SideTabGroup[];
  active: string;
  onChange: (id: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-6">
      <div className="border-b border-border lg:hidden">
        <UnderlineTabs items={groups.flatMap((group) => group.items)} active={active} onChange={onChange} />
      </div>
      <nav aria-label="Sections" className="hidden lg:block">
        <div className="sticky top-4 space-y-3 rounded-card bg-card p-2">
          {groups.map((group, index) => (
            <div key={group.label ?? index} className="space-y-0.5">
              {group.label ? (
                <p className="px-3 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{group.label}</p>
              ) : null}
              {group.items.map((item) => {
                const selected = item.id === active;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={selected ? "page" : undefined}
                    onClick={() => onChange(item.id)}
                    className={cn(
                      "relative flex h-10 w-full items-center rounded-lg px-3 text-left text-sm font-medium transition-colors",
                      selected
                        ? "bg-primary/10 font-semibold text-primary before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-primary"
                        : "text-foreground/80 hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <span className="truncate">{item.label}</span>
                    {item.count ? (
                      <span title={`${item.count} waiting for approval`} className="ml-auto rounded-full bg-status-info/10 px-1.5 py-0.5 text-xs font-medium text-status-info">
                        {item.count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </nav>
      <div className="min-w-0 space-y-3">{children}</div>
    </div>
  );
}

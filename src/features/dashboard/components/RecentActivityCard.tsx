import Link from "next/link";
import { ArrowRightIcon } from "@phosphor-icons/react";
import { Card, CardHeader, CardTitle, CardAction, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ActivityItem } from "../data/dashboard.data";
import type { ActivityType } from "../services/activity.service";

interface RecentActivityCardProps {
  items: ActivityItem[];
}

const TYPE_ICON_CLASSES: Record<ActivityType, string> = {
  Work: "bg-info-soft text-info-foreground",
  Survey: "bg-status-purple-bg text-status-purple-fg",
  DPR: "bg-warning-soft text-warning-foreground",
  Billing: "bg-success-soft text-success-foreground",
  System: "bg-surface-muted text-muted-foreground",
};

export function RecentActivityCard({ items }: RecentActivityCardProps) {
  return (
    <Card className="h-full gap-4 py-5 [--card-spacing:--spacing(5)]">
      <CardHeader>
        <CardTitle className="text-section-title">Recent Activity</CardTitle>
        <CardAction>
          <Link href="/activity" className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline">
            View all <ArrowRightIcon size={13} />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
        {items.length ? (
          <div className="relative space-y-2.5 before:absolute before:top-1 before:bottom-1 before:left-3.25 before:w-px before:bg-border">
            {items.map((activity, index) => {
              const Icon = activity.icon;

              return (
                <div
                  key={("id" in activity ? String(activity.id) : "") || `${activity.title}-${activity.time}-${index}`}
                  className="relative flex items-center gap-3 pl-0"
                >
                  <span
                    className={cn(
                      "relative z-10 flex size-6.5 shrink-0 items-center justify-center rounded-full ring-2 ring-card",
                      TYPE_ICON_CLASSES[activity.type],
                    )}
                  >
                    <Icon size={13} weight="bold" />
                  </span>
                  <p className="min-w-0 flex-1 truncate text-body-small font-semibold text-foreground">
                    {activity.title}
                  </p>
                  <span className="shrink-0 text-meta text-muted-foreground/70 whitespace-nowrap">{activity.time}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="py-6 text-center text-body-small text-muted-foreground">No recent activity.</p>
        )}
      </CardContent>
    </Card>
  );
}

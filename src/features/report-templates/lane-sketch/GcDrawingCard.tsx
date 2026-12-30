"use client";

import Link from "next/link";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import type { Customer } from "@/features/customers/types/customer.types";
import { useProjectQuery } from "@/features/projects/hooks/useProjects";
import { useReportBatches } from "../hooks/useReportBatches";
import { resolveCustomerReportData } from "../layout/resolve";
import { gcDrawingOf } from "../services/report-templates.service";
import type { LaneSketch } from "./lane-sketch";
import { LaneSketchSvg } from "./LaneSketchSvg";

/** GC tab: the customer's GC drawing as the GC report prints it (from the data, or as edited), and the button to the editor. */
export function GcDrawingCard({ customer }: { customer: Customer }) {
  const { data: project } = useProjectQuery(customer.projectId);
  const { data: batches } = useReportBatches(customer.projectId);
  const saved = gcDrawingOf(batches, customer.id);
  const removed = (saved?.inputs?.laneSketch as LaneSketch | undefined)?.mode === "none";
  const view = resolveCustomerReportData(customer, project, { gcDrawing: saved?.inputs?.laneSketch as LaneSketch | undefined }).laneSketch;
  const href = `/customers/${customer.id}/gc-drawing`;

  return (
    <SectionCard
      title="GC Drawing"
      action={
        <Button size="sm" variant="outline" render={<Link href={href} />} nativeButton={false}>
          <ArrowSquareOutIcon /> Open drawing
        </Button>
      }
    >
      <p className="-mt-1 mb-3 text-xs text-muted-foreground">{removed ? "Removed: the GC report prints an empty box. Open the drawing and save it to use it again." : saved ? "Edited by hand; houses keep this customer's 20 mm and TF up to date." : "Drawn from the fields above; open it to change anything."}</p>
      {view ? (
        <Link href={href} className="block max-w-3xl overflow-hidden rounded-lg border border-border bg-white transition-shadow hover:shadow-card">
          <LaneSketchSvg view={view} width={796} height={281} className="block h-auto w-full" />
        </Link>
      ) : null}
    </SectionCard>
  );
}

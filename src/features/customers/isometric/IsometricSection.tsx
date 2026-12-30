"use client";

import Link from "next/link";
import { ArrowSquareOutIcon, PlusIcon } from "@phosphor-icons/react";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import type { Customer } from "../types/customer.types";
import { countElbows, formatMetres, totalsBySize } from "./isometric";
import { isometricSheetInfo } from "./IsometricPage";
import { DrawingMaterials } from "./DrawingMaterials";
import { StockFromDrawing } from "./StockFromDrawing";
import { IsometricSheet } from "./IsometricSheet";

/** Customer page: a small preview; the drawing itself lives on its own page. */
export function IsometricSection({ customer, canEdit }: { customer: Customer; canEdit: boolean }) {
  const drawing = customer.isometricDrawing;
  const hasDrawing = Boolean(drawing?.steps.length);
  const href = `/customers/${customer.id}/isometric`;
  const info = isometricSheetInfo(customer);

  return (
    <SectionCard
      title="Isometric Drawing"
      action={
        hasDrawing || canEdit ? (
          <Button size="sm" variant={hasDrawing ? "outline" : "default"} render={<Link href={href} />} nativeButton={false}>
            {hasDrawing ? <ArrowSquareOutIcon /> : <PlusIcon />}
            {hasDrawing ? "Open drawing" : "Create drawing"}
          </Button>
        ) : null
      }
    >
      {hasDrawing && drawing?.hidden ? (
        <p className="-mt-1 mb-3 text-xs text-muted-foreground">Removed from the reports: they print an empty drawing box. Open the drawing, edit and save it to use it again.</p>
      ) : null}
      {hasDrawing && drawing ? (
        <div className="flex flex-wrap items-start gap-5">
          <Link href={href} className="block w-[220px] shrink-0 overflow-hidden rounded-lg border border-border bg-white transition-shadow hover:shadow-card">
            <IsometricSheet drawing={drawing} info={info} className="block h-auto w-full" />
          </Link>
          <dl className="grid min-w-[220px] flex-1 grid-cols-2 gap-x-6 gap-y-3 text-sm">
            {totalsBySize(drawing.steps).map((total) => (
              <div key={total.value}>
                <dt className="text-xs text-muted-foreground">{total.label} pipe</dt>
                <dd className="font-semibold">{formatMetres(total.metres)} m</dd>
              </div>
            ))}
            <div>
              <dt className="text-xs text-muted-foreground">Elbow</dt>
              <dd className="font-semibold">{drawing.elbow?.trim() || info.elbowCount || countElbows(drawing.steps)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Clamp / Nipple</dt>
              <dd className="font-semibold">{drawing.clamp?.trim() || info.clampCount || "-"} / {drawing.nipple?.trim() || info.nippleCount || "-"}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-muted-foreground">Drawn by</dt>
              <dd className="font-semibold">
                {drawing.updatedByName || "-"}
                {drawing.updatedAt ? ` · ${new Date(drawing.updatedAt).toLocaleDateString("en-IN")}` : ""}
              </dd>
            </div>
          </dl>
          <div className="w-full max-w-xl">
            <DrawingMaterials steps={drawing.steps} customer={customer} canFill={canEdit} />
            {canEdit ? <StockFromDrawing steps={drawing.steps} customer={customer} /> : null}
          </div>
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No isometric drawing yet.
        </p>
      )}
    </SectionCard>
  );
}

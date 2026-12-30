"use client";

import Link from "next/link";
import { useState } from "react";
import { CaretRightIcon, PathIcon, PlusIcon } from "@phosphor-icons/react";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import type { Project } from "@/features/projects/types/project.types";
import { MdpeLineDialog } from "./MdpeLineDialog";
import { useMdpeLines } from "./useMdpe";

/** Project → MDPE Lines: the roads / sections of the network, each with its HDD shots. */
export function MdpeLinesTab({ project }: { project: Project }) {
  const [adding, setAdding] = useState(false);

  return (
    <SectionCard
      title="MDPE Lines"
      action={
        <Button type="button" size="sm" onClick={() => setAdding(true)}>
          <PlusIcon /> Add line
        </Button>
      }
    >
      <MdpeLinesList project={project} />
      <MdpeLineDialog projectId={project.id} open={adding} onOpenChange={setAdding} />
    </SectionCard>
  );
}

/** The project's lines (no card / title): the MDPE page puts its own header around it. */
export function MdpeLinesList({ project }: { project: Project }) {
  const { data: lines = [], isLoading } = useMdpeLines(project.id);

  return (
    <>
      <p className="mb-3 text-xs text-muted-foreground">One line per road / section. Open a line to add its HDD shots and make the bore plan sheets.</p>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : lines.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No MDPE lines yet.</p>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
          {lines.map((line) => (
            <Link key={line.id} href={`/projects/${project.id}/mdpe/${line.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-muted/50">
              <PathIcon size={20} className="shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{line.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {[line.pipeSize && `${line.pipeSize} mm`, line.area].filter(Boolean).join(" · ") || "—"}
                </p>
              </div>
              <div className="text-right text-xs text-muted-foreground">
                <p className="font-semibold text-foreground tabular-nums">{line.shotCount ?? 0} {line.shotCount === 1 ? "shot" : "shots"}</p>
                <p className="tabular-nums">{(line.drilledMetres ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })} m drilled</p>
              </div>
              <CaretRightIcon size={16} className="text-muted-foreground" />
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

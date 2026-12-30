"use client";

import { useState } from "react";
import { FormField } from "@/components/shared/FormField";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useProjectsQuery } from "@/features/projects/hooks/useProjects";
import type { MdpeLine } from "./types";
import { useMoveMdpeLine } from "./useMdpe";

/** Moves a line added under the wrong project to the right one. */
export function MoveMdpeLineDialog({
  line,
  shotCount,
  open,
  onOpenChange,
  onMoved,
}: {
  line: MdpeLine;
  shotCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMoved: (line: MdpeLine) => void;
}) {
  const { data: projects = [], isLoading } = useProjectsQuery();
  const move = useMoveMdpeLine(line.projectId);
  const [projectId, setProjectId] = useState("");
  const change = (next: boolean) => {
    if (move.isPending) return;
    if (!next) setProjectId("");
    onOpenChange(next);
  };
  const submit = async () => {
    const moved = await move.mutateAsync({ id: line.id, projectId });
    setProjectId("");
    onOpenChange(false);
    onMoved(moved);
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Move to another project</DialogTitle>
          <DialogDescription>
            {`${line.name} moves with its ${shotCount} HDD ${shotCount === 1 ? "shot" : "shots"}, AS GRAPH and map marks. Draft RA bills of both projects change with it.`}
          </DialogDescription>
        </DialogHeader>
        <FormField label="Project" required>
          <SearchableSelect
            options={projects.filter((project) => project.id !== line.projectId).map((project) => ({ value: project.id, label: project.name }))}
            value={projectId}
            onValueChange={setProjectId}
            placeholder={isLoading ? "Loading projects..." : "Select project"}
            searchPlaceholder="Search project..."
          />
        </FormField>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={move.isPending} onClick={() => change(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={!projectId || move.isPending} onClick={() => void submit().catch(() => undefined)}>
            {move.isPending ? "Moving..." : "Move line"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

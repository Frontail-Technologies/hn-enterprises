"use client";

import { useQuery } from "@tanstack/react-query";
import { XIcon } from "@phosphor-icons/react";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { plumbersApi } from "@/features/plumbers/services/plumbers.service";
import type { ProjectTaskWorker } from "../types/project-planning.types";

/** The project's plumbers / labour, shared by every task row on the page. */
export function useProjectPeople(projectId: string) {
  return useQuery({
    queryKey: ["plumbers", "project", projectId],
    queryFn: () => plumbersApi.listForProject(projectId),
    enabled: Boolean(projectId),
  });
}

/**
 * Admin editor for the people on one plan / DPR task: chips with remove, and
 * a picker of the project's plumbers / labour not on the task yet.
 */
export function TaskWorkersEditor({
  projectId,
  workers,
  onChange,
}: {
  projectId: string;
  workers: ProjectTaskWorker[];
  onChange: (workers: ProjectTaskWorker[]) => void;
}) {
  const { data: people = [], isLoading } = useProjectPeople(projectId);
  const taken = new Set(workers.map((worker) => worker.plumberId ?? worker.name.toLowerCase()));
  const options = people
    .filter((person) => !taken.has(person.id))
    .map((person) => ({ value: person.id, label: person.category === "labour" ? `${person.name} (Labour)` : person.name }));

  return (
    <div className="flex flex-wrap items-center gap-1">
      {workers.map((worker, index) => (
        <span key={`${worker.plumberId ?? worker.name}-${index}`} className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs text-foreground">
          {worker.name}
          {worker.category === "labour" ? <span className="text-muted-foreground">(Labour)</span> : null}
          <button
            type="button"
            aria-label={`Remove ${worker.name}`}
            className="rounded text-muted-foreground hover:text-destructive"
            onClick={() => onChange(workers.filter((_, i) => i !== index))}
          >
            <XIcon size={11} />
          </button>
        </span>
      ))}
      <SearchableSelect
        value={undefined}
        onValueChange={(id) => {
          const person = people.find((item) => item.id === id);
          if (person) onChange([...workers, { plumberId: person.id, name: person.name, category: person.category }]);
        }}
        options={options}
        placeholder={isLoading ? "Loading..." : options.length ? "+ Add" : workers.length ? "Everyone added" : "Nobody on this project"}
        searchPlaceholder="Search plumber / labour..."
        className="h-7 w-32 text-xs"
      />
    </div>
  );
}

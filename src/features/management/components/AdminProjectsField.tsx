"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useProjectsQuery } from "@/features/projects/hooks/useProjects";

/** Which projects an admin may see. They see nothing outside the ticked ones. */
export function AdminProjectsField({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const { data: projects = [], isLoading, isError } = useProjectsQuery();
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const shown = projects.filter((project) => !query || `${project.name} ${project.code} ${project.city}`.toLowerCase().includes(query));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id]);

  return (
    <fieldset className="rounded-lg border border-border">
      <legend className="sr-only">Projects this admin can see</legend>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
        <p className="text-sm font-medium text-foreground">
          Projects <span className="text-destructive">*</span>
          <span className="ms-2 text-xs font-normal text-muted-foreground">{value.length ? `${value.length} selected` : "Sees only the ones ticked here"}</span>
        </p>
        {projects.length > 6 ? (
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects..." aria-label="Search projects" className="h-8 w-full sm:w-48" />
        ) : null}
      </div>
      <ul className="max-h-48 overflow-y-auto p-1.5">
        {shown.map((project) => (
          <li key={project.id}>
            <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted">
              <Checkbox checked={value.includes(project.id)} onCheckedChange={() => toggle(project.id)} />
              <span className="min-w-0 flex-1 truncate text-sm">{project.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{project.code}</span>
            </label>
          </li>
        ))}
        {!shown.length ? (
          <li className="px-2 py-3 text-center text-sm text-muted-foreground">
            {isLoading ? "Loading..." : isError ? "Couldn't load the projects. Close and try again." : query ? "No match." : "Create a project first."}
          </li>
        ) : null}
      </ul>
    </fieldset>
  );
}

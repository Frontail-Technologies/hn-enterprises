"use client";

import { useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { useProjectsQuery } from "@/features/projects/hooks/useProjects";
import { MdpeLinesTab } from "./MdpeLinesTab";

const LAST_PROJECT = "hn:mdpe:project";

/**
 * MDPE / HDD on its own page: pick the project, then its lines (roads / sections) with their
 * HDD shots, bore plan sheets and AS GRAPH, the same as the project's MDPE tab.
 */
export function MdpePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: projects = [], isLoading } = useProjectsQuery();
  const fromUrl = searchParams.get("project");

  // No project in the address: the one used last, else the first.
  useEffect(() => {
    if (fromUrl || !projects.length) return;
    const last = typeof window === "undefined" ? null : window.localStorage.getItem(LAST_PROJECT);
    const pick = projects.find((project) => project.id === last) ?? projects[0];
    router.replace(`/mdpe?project=${pick.id}`);
  }, [fromUrl, projects, router]);

  const project = useMemo(() => projects.find((item) => item.id === fromUrl), [projects, fromUrl]);

  const choose = (id: string) => {
    window.localStorage.setItem(LAST_PROJECT, id);
    router.replace(`/mdpe?project=${id}`);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="MDPE / HDD"
        iconName="projects"
        actions={
          <div className="w-72">
            <SearchableSelect
              options={projects.map((item) => ({ value: item.id, label: item.name }))}
              value={project?.id ?? ""}
              onValueChange={(id) => id && choose(id)}
              placeholder={isLoading ? "Loading projects..." : "Select project"}
              searchPlaceholder="Search project..."
            />
          </div>
        }
      />
      {project ? (
        <MdpeLinesTab project={project} />
      ) : !isLoading && !projects.length ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No projects yet.</p>
      ) : null}
    </div>
  );
}

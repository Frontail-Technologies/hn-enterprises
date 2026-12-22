"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/shared/PageHeader";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import Link from "next/link";
import { MapTrifoldIcon, PlusIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { MdpeLineDialog } from "./MdpeLineDialog";
import { useProjectsQuery } from "@/features/projects/hooks/useProjects";
import { MdpeLinesList } from "./MdpeLinesTab";

const LAST_PROJECT = "hn:mdpe:project";

/**
 * MDPE / HDD on its own page: pick the project, then its lines (roads / sections) with their
 * HDD shots, bore plan sheets and AS GRAPH, the same as the project's MDPE tab.
 */
export function MdpePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: projects = [], isLoading } = useProjectsQuery();
  const [adding, setAdding] = useState(false);
  const fromUrl = searchParams.get("project");

  // No project in the address: the one used last, else the first.
  useEffect(() => {
    if (fromUrl || !projects.length) return;
    const last =
      typeof window === "undefined"
        ? null
        : window.localStorage.getItem(LAST_PROJECT);
    const pick = projects.find((project) => project.id === last) ?? projects[0];
    router.replace(`/mdpe?project=${pick.id}`);
  }, [fromUrl, projects, router]);

  const project = useMemo(
    () => projects.find((item) => item.id === fromUrl),
    [projects, fromUrl],
  );

  const choose = (id: string) => {
    window.localStorage.setItem(LAST_PROJECT, id);
    router.replace(`/mdpe?project=${id}`);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="MDPE"
        iconName="projects"
        actions={
          <div className="flex items-center gap-2">
            <div className="w-72">
              <SearchableSelect
                options={projects.map((item) => ({
                  value: item.id,
                  label: item.name,
                }))}
                value={project?.id ?? ""}
                onValueChange={(id) => id && choose(id)}
                placeholder={
                  isLoading ? "Loading projects..." : "Select project"
                }
                searchPlaceholder="Search project..."
              />
            </div>
            <Button
              variant="outline"
              render={<Link href={project ? `/mdpe/map?project=${project.id}` : "/mdpe/map"} />}
              nativeButton={false}
            >
              <MapTrifoldIcon /> Network Map
            </Button>
            <Button
              type="button"
              disabled={!project}
              onClick={() => setAdding(true)}
            >
              <PlusIcon /> Add line
            </Button>
          </div>
        }
      />
      {project ? (
        <section className="rounded-card border border-border bg-card p-5 shadow-card">
          <MdpeLinesList project={project} />
          <MdpeLineDialog
            projectId={project.id}
            open={adding}
            onOpenChange={setAdding}
          />
        </section>
      ) : !isLoading && !projects.length ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No projects yet.
        </p>
      ) : null}
    </div>
  );
}

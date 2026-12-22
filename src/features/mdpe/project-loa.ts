import type { Project } from "@/features/projects/types/project.types";

/**
 * The LOA no. printed on the HDD sheet (LOA NO) and the AS GRAPH (P.O.NO.): the project's, from
 * Project → Reports (same for every line); a line's own old PO no. only when the project has none.
 */
export function projectLoa(project: Pick<Project, "reportSettings"> | null | undefined, line?: { poNumber?: string | null } | null) {
  const values = (project?.reportSettings?.values ?? {}) as Record<string, string | undefined>;
  return (values.loaNumber || line?.poNumber || "").trim();
}

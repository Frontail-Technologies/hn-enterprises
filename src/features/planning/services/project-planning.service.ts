import { apiRequest } from "@/lib/api-client";
import type {
  ProjectDpr,
  ProjectDprManpower,
  ProjectDprTask,
  ProjectPlan,
  ProjectPlanningFilters,
  ProjectPlanTask,
} from "../types/project-planning.types";

function buildQuery(filters: ProjectPlanningFilters) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, String(value));
  return query.toString();
}

export const projectPlanningApi = {
  async listPlans(filters: ProjectPlanningFilters = {}): Promise<ProjectPlan[]> {
    const rows = await apiRequest<ProjectPlan[]>(`/planning/project-plans?${buildQuery(filters)}`);
    return rows.map((row) => ({ ...row, date: row.date.slice(0, 10), tasks: row.tasks ?? [] }));
  },

  async listDprs(filters: ProjectPlanningFilters = {}): Promise<ProjectDpr[]> {
    const rows = await apiRequest<ProjectDpr[]>(`/planning/project-dprs?${buildQuery(filters)}`);
    return rows.map((row) => ({
      ...row,
      date: row.date.slice(0, 10),
      tasks: row.tasks ?? [],
      manpower: row.manpower ?? [],
      evidence: row.evidence ?? [],
    }));
  },

  /** Approve submitted plans, or send them back to the supervisor with a reason. */
  reviewPlans(ids: string[], action: "approve" | "reject", note?: string) {
    return apiRequest<{ updated: number; skipped: number }>("/planning/project-plans/review", {
      method: "POST",
      body: JSON.stringify({ ids, action, note }),
    });
  },

  updatePlan(id: string, input: { tasks?: ProjectPlanTask[]; remarks?: string }) {
    return apiRequest<unknown>(`/planning/project-plans/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
  },

  deletePlan(id: string) {
    return apiRequest<unknown>(`/planning/project-plans/${encodeURIComponent(id)}`, { method: "DELETE" });
  },

  updateDpr(id: string, input: { tasks?: ProjectDprTask[]; manpower?: ProjectDprManpower[]; remarks?: string }) {
    return apiRequest<unknown>(`/planning/project-dprs/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
  },

  deleteDpr(id: string) {
    return apiRequest<unknown>(`/planning/project-dprs/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
};

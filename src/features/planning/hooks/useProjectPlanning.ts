import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { projectPlanningApi } from "../services/project-planning.service";
import type { ProjectDprManpower, ProjectDprTask, ProjectPlanningFilters, ProjectPlanTask } from "../types/project-planning.types";
import { showUndoToast, undoDelete } from "@/lib/undo-toast";

export function useProjectPlansQuery(filters: ProjectPlanningFilters, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ["project-plans", filters],
    queryFn: () => projectPlanningApi.listPlans(filters),
    enabled: options.enabled,
  });
}

export function useProjectDprsQuery(filters: ProjectPlanningFilters, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ["project-dprs", filters],
    queryFn: () => projectPlanningApi.listDprs(filters),
    enabled: options.enabled,
  });
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["project-plans"] });
    void queryClient.invalidateQueries({ queryKey: ["project-dprs"] });
  };
}

const failed = (fallback: string) => (error: Error) => toast.error(error.message || fallback);

/** Approve submitted plans, or send them back with a reason. */
export function useReviewProjectPlans() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ ids, action, note }: { ids: string[]; action: "approve" | "reject"; note?: string }) =>
      projectPlanningApi.reviewPlans(ids, action, note),
    onSuccess: (result, variables) => {
      invalidate();
      const verb = variables.action === "approve" ? "approved" : "sent back";
      const skipped = result.skipped ? ` (${result.skipped} skipped - not submitted)` : "";
      toast.success(`${result.updated} plan${result.updated === 1 ? "" : "s"} ${verb}${skipped}`);
    },
    onError: failed("Could not update the plan"),
  });
}

export function useUpdateProjectPlan() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: { tasks?: ProjectPlanTask[]; remarks?: string } }) => projectPlanningApi.updatePlan(id, input),
    onSuccess: () => {
      invalidate();
      toast.success("Plan saved");
    },
    onError: failed("Could not save the plan"),
  });
}

export function useDeleteProjectPlan() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => projectPlanningApi.deletePlan(id),
    onSuccess: (_result, id) => {
      invalidate();
      showUndoToast({ message: "Plan deleted", undo: () => undoDelete([id]), onUndone: invalidate });
    },
    onError: failed("Could not delete the plan"),
  });
}

export function useUpdateProjectDpr() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: { tasks?: ProjectDprTask[]; manpower?: ProjectDprManpower[]; remarks?: string } }) =>
      projectPlanningApi.updateDpr(id, input),
    onSuccess: () => {
      invalidate();
      toast.success("DPR saved");
    },
    onError: failed("Could not save the DPR"),
  });
}

export function useDeleteProjectDpr() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => projectPlanningApi.deleteDpr(id),
    onSuccess: (_result, id) => {
      invalidate();
      showUndoToast({ message: "DPR deleted", undo: () => undoDelete([id]), onUndone: invalidate });
    },
    onError: failed("Could not delete the DPR"),
  });
}

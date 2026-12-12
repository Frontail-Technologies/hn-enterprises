import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { ProjectReportSettings } from "@/features/projects/types/project.types";
import { apiRequest } from "@/lib/api-client";
import { reportBatchesApi } from "../services/report-templates.service";
import { showUndoToast, undoDelete } from "@/lib/undo-toast";

const batchesKey = (projectId: string) => ["report-batches", projectId] as const;

export function useReportBatches(projectId: string) {
  return useQuery({ queryKey: batchesKey(projectId), queryFn: () => reportBatchesApi.list(projectId), enabled: Boolean(projectId) });
}

export function useSaveReportBatch(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id?: string; templateId: string; kind: string; name: string; customerIds: string[]; inputs: Record<string, unknown> }) =>
      id ? reportBatchesApi.update(id, { templateId: body.templateId, name: body.name, customerIds: body.customerIds, inputs: body.inputs }) : reportBatchesApi.create({ projectId, ...body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: batchesKey(projectId) }),
    onError: (error: Error) => toast.error(error.message || "Couldn't save the report"),
  });
}

export function useDeleteReportBatch(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => reportBatchesApi.remove(id),
    onSuccess: (_result, id) => {
      void queryClient.invalidateQueries({ queryKey: batchesKey(projectId) });
      showUndoToast({ message: "Report deleted", undo: () => undoDelete([id]), onUndone: () => void queryClient.invalidateQueries({ queryKey: batchesKey(projectId) }) });
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't delete the report"),
  });
}

export function useSaveReportSettings(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings: ProjectReportSettings) =>
      apiRequest<ProjectReportSettings>(`/reports/settings/${projectId}`, { method: "PUT", body: JSON.stringify(settings) }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success("Report settings saved");
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't save the report settings"),
  });
}

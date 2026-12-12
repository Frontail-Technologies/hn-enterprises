import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { projectsApi } from "../services/projects.service";
import type { ProjectFormValues, ProjectDocument } from "../types/project.types";
import { showUndoToast, undoDelete } from "@/lib/undo-toast";

const projectsKey = ["projects"] as const;
const projectKey = (id: string) => ["projects", id] as const;
const documentsKey = (projectId: string) => ["projects", projectId, "documents"] as const;
const summaryKey = (projectId: string) => ["projects", projectId, "summary"] as const;
const teamKey = (projectId: string) => ["projects", projectId, "team"] as const;

export function useProjectsQuery(search?: string) {
  return useQuery({
    // "list" keeps this apart from a single project's key (["projects", id]):
    // with an empty search the two used to collide (["projects", ""]).
    queryKey: [...projectsKey, "list", search ?? ""],
    queryFn: () => projectsApi.list(search),
  });
}

export function useProjectQuery(id: string) {
  return useQuery({
    queryKey: projectKey(id),
    queryFn: () => projectsApi.get(id),
    enabled: Boolean(id),
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: ProjectFormValues) => projectsApi.create(values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectsKey });
      toast.success("Project created successfully");
    },
    onError: (error: Error) => toast.error(error?.message || "Failed to create project"),
  });
}

export function useUpdateProject(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: ProjectFormValues) => projectsApi.update(id, values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectsKey });
      queryClient.invalidateQueries({ queryKey: projectKey(id) });
      toast.success("Project updated successfully");
    },
    onError: (error: Error) => toast.error(error?.message || "Failed to update project"),
  });
}

export function useProjectDeleteImpactQuery(id: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: [...projectKey(id), "delete-impact"],
    queryFn: () => projectsApi.getDeleteImpact(id),
    enabled: Boolean(id) && (options.enabled ?? true),
    staleTime: 0,
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => projectsApi.delete(id),
    onSuccess: (_result, id) => {
      queryClient.invalidateQueries({ queryKey: projectsKey });
      showUndoToast({ message: "Project deleted", undo: () => undoDelete([id]), onUndone: () => queryClient.invalidateQueries({ queryKey: projectsKey }) });
    },
    onError: (error: Error) => toast.error(error.message || "Failed to delete project"),
  });
}

export function useBulkDeleteProjects() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => projectsApi.bulkDelete(ids),
    onSuccess: (result, ids) => {
      queryClient.invalidateQueries({ queryKey: projectsKey });
      showUndoToast({
        message: `${result.count} project${result.count === 1 ? "" : "s"} deleted`,
        undo: () => undoDelete(ids),
        onUndone: () => queryClient.invalidateQueries({ queryKey: projectsKey }),
      });
    },
    onError: (error: Error) => toast.error(error.message || "Failed to delete projects"),
  });
}

export function useProjectDocumentsQuery(projectId: string) {
  return useQuery({
    queryKey: documentsKey(projectId),
    queryFn: () => projectsApi.listDocuments(projectId),
    enabled: Boolean(projectId),
  });
}

export function useCreateProjectDocument(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (doc: ProjectDocument) => projectsApi.createDocument(projectId, doc),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: documentsKey(projectId) });
      toast.success("Document uploaded successfully");
    },
    onError: (error: Error) => toast.error(error?.message || "Failed to upload document"),
  });
}

export function useDeleteProjectDocument(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (documentId: string) => projectsApi.deleteDocument(projectId, documentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: documentsKey(projectId) });
      toast.success("Document deleted");
    },
    onError: (error: Error) => toast.error(error?.message || "Failed to delete document"),
  });
}

export function useProjectSummaryQuery(projectId: string) {
  return useQuery({
    queryKey: summaryKey(projectId),
    queryFn: () => projectsApi.getSummary(projectId),
    enabled: Boolean(projectId),
  });
}

export function useProjectTeamQuery(projectId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: teamKey(projectId),
    queryFn: () => projectsApi.getTeam(projectId),
    enabled: Boolean(projectId) && (options.enabled ?? true),
  });
}

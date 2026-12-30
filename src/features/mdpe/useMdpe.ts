import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { mdpeApi } from "./mdpe.api";
import type { HddShotInput, MdpeLineInput } from "./types";
import { showUndoToast, undoDelete } from "@/lib/undo-toast";

const linesKey = (projectId: string) => ["mdpe-lines", projectId] as const;
const lineKey = (id: string) => ["mdpe-line", id] as const;
const shotKey = (id: string) => ["hdd-shot", id] as const;

export function useMdpeLines(projectId: string) {
  return useQuery({ queryKey: linesKey(projectId), queryFn: () => mdpeApi.lines(projectId), enabled: Boolean(projectId) });
}

export function useMdpeLine(id: string) {
  return useQuery({ queryKey: lineKey(id), queryFn: () => mdpeApi.line(id), enabled: Boolean(id) });
}

export function useHddShot(id: string) {
  return useQuery({ queryKey: shotKey(id), queryFn: () => mdpeApi.shot(id), enabled: Boolean(id) });
}

export function useSaveMdpeLine(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: MdpeLineInput & { id?: string }) => (id ? mdpeApi.updateLine(id, body) : mdpeApi.createLine(projectId, body)),
    onSuccess: (line) => {
      void queryClient.invalidateQueries({ queryKey: linesKey(projectId) });
      void queryClient.invalidateQueries({ queryKey: lineKey(line.id) });
      toast.success("MDPE line saved");
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't save the MDPE line"),
  });
}

/** Moves a line (with its shots and map marks) to another project. */
export function useMoveMdpeLine(fromProjectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, projectId }: { id: string; projectId: string }) => mdpeApi.moveLine(id, projectId),
    onSuccess: (line) => {
      void queryClient.invalidateQueries({ queryKey: linesKey(fromProjectId) });
      void queryClient.invalidateQueries({ queryKey: linesKey(line.projectId) });
      void queryClient.invalidateQueries({ queryKey: lineKey(line.id) });
      void queryClient.invalidateQueries({ queryKey: ["hdd-shot"] });
      // Bills, laying sheets and markers of both projects are worked out from the lines.
      void queryClient.invalidateQueries({ queryKey: ["client-billing"] });
      toast.success("MDPE line moved");
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't move the MDPE line"),
  });
}

export function useDeleteMdpeLine(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => mdpeApi.removeLine(id),
    onSuccess: (_result, id) => {
      void queryClient.invalidateQueries({ queryKey: linesKey(projectId) });
      showUndoToast({ message: "MDPE line deleted", undo: () => undoDelete([id]), onUndone: () => void queryClient.invalidateQueries({ queryKey: linesKey(projectId) }) });
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't delete the MDPE line"),
  });
}

/** Adds shots to a line (one, or several read from a workbook). */
export function useCreateHddShots(projectId: string, lineId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (shots: HddShotInput[]) => {
      const created = [];
      for (const shot of shots) created.push(await mdpeApi.createShot(lineId, shot));
      return created;
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: lineKey(lineId) });
      void queryClient.invalidateQueries({ queryKey: linesKey(projectId) });
      toast.success(created.length === 1 ? "HDD shot added" : `${created.length} HDD shots added`);
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't add the HDD shot"),
  });
}

export function useSaveHddShot(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<HddShotInput>) => mdpeApi.updateShot(id, body),
    onSuccess: (shot) => {
      void queryClient.invalidateQueries({ queryKey: shotKey(id) });
      void queryClient.invalidateQueries({ queryKey: lineKey(shot.lineId) });
      void queryClient.invalidateQueries({ queryKey: linesKey(shot.projectId) });
      toast.success("HDD shot saved");
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't save the HDD shot"),
  });
}

export function useDeleteHddShot(projectId: string, lineId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => mdpeApi.removeShot(id),
    onSuccess: (_result, id) => {
      const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: lineKey(lineId) });
        void queryClient.invalidateQueries({ queryKey: linesKey(projectId) });
      };
      refresh();
      showUndoToast({ message: "HDD shot deleted", undo: () => undoDelete([id]), onUndone: refresh });
    },
    onError: (error: Error) => toast.error(error.message || "Couldn't delete the HDD shot"),
  });
}

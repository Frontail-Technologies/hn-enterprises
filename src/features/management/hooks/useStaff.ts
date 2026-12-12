import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { staffApi } from "../services/staff.service";
import type { CreateStaffFormValues, StaffPayrollFormValues, StaffUserPatchValues } from "../types/staff.types";
import { showUndoToast, undoDelete } from "@/lib/undo-toast";

const staffKey = ["staff"] as const;
const staffMemberKey = (id: string) => ["staff", id] as const;

export function useStaffQuery(search?: string) {
  return useQuery({
    queryKey: [...staffKey, search ?? ""],
    queryFn: () => staffApi.list({ search }),
  });
}

export function useStaffMemberQuery(id: string) {
  return useQuery({
    queryKey: staffMemberKey(id),
    queryFn: () => staffApi.get(id),
    enabled: Boolean(id),
  });
}

export function useCreateStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values: CreateStaffFormValues) => staffApi.create(values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: staffKey });
      toast.success("Staff member created successfully");
    },
    onError: (error: Error) => toast.error(error?.message || "Failed to create staff member"),
  });
}

export function useUpdateStaff(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ values, userPatch }: { values: StaffPayrollFormValues; userPatch?: Partial<StaffUserPatchValues> }) =>
      staffApi.update(id, values, userPatch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: staffKey });
      queryClient.invalidateQueries({ queryKey: staffMemberKey(id) });
      toast.success("Staff member updated successfully");
    },
    onError: (error: Error) => toast.error(error?.message || "Failed to update staff member"),
  });
}

/** Delete staff without a login (drivers, helpers...). */
export function useDeleteStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => staffApi.remove(id),
    onSuccess: (_result, id) => {
      queryClient.invalidateQueries({ queryKey: staffKey });
      showUndoToast({ message: "Staff member deleted", undo: () => undoDelete([id]), onUndone: () => queryClient.invalidateQueries({ queryKey: staffKey }) });
    },
    onError: (error: Error) => toast.error(error?.message || "Failed to delete staff member"),
  });
}

export function useBulkDeleteStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => staffApi.bulkRemove(ids),
    onSuccess: (result, ids) => {
      queryClient.invalidateQueries({ queryKey: staffKey });
      showUndoToast({
        message: `${result.count} staff member${result.count === 1 ? "" : "s"} deleted`,
        undo: () => undoDelete(ids),
        onUndone: () => queryClient.invalidateQueries({ queryKey: staffKey }),
      });
    },
    onError: (error: Error) => toast.error(error?.message || "Failed to delete staff"),
  });
}

/**
 * Deleting a staff-linked supervisor is done through the canonical user
 * hard-delete workflow (useDeleteUser/useBulkDeleteUsers/
 * useUserDeleteImpactQuery, keyed by staff.userId) - see
 * remove-staff-block brief §8: Staff Resources and Users & Roles must not
 * diverge into "hard delete" vs "deactivate" for the same account. There is
 * deliberately no staff-scoped delete/delete-impact here anymore.
 */

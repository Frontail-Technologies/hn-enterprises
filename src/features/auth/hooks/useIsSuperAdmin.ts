import { useAuth } from "./useAuth";

/** Company-wide things (all projects, staff, masters...). An "admin" only works inside their assigned projects. */
export function useIsSuperAdmin() {
  return useAuth().user?.role === "super_admin";
}

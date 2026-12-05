import { apiRequest } from "@/lib/api-client";
import type { DeleteImpactResult } from "@/components/shared/delete-impact.types";

export type RosterUser = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  role: string;
  status: string;
};

export type UserRole = "Super Admin" | "Admin" | "Supervisor" | "Viewer";
export type UserStatus = "Active" | "Inactive" | "Suspended";

export type User = {
  id: string;
  name: string;
  username: string;
  email: string;
  mobile: string;
  role: UserRole;
  /** Staff job title for supervisor-role logins (Site Manager, Project Manager...). */
  designation?: string;
  status: UserStatus;
  /** Admins: the projects they may see. */
  projectIds: string[];
  lastLogin: string;
};

export type CreateUserFormValues = {
  name: string;
  username: string;
  email: string;
  mobile: string;
  role: UserRole;
  status: UserStatus;
  password: string;
  projectIds: string[];
};

export type UpdateUserFormValues = Omit<CreateUserFormValues, "password">;

export type BackendRole = "super_admin" | "admin" | "supervisor" | "viewer";
export type BackendStatus = "active" | "inactive" | "suspended";

export const ROLE_TO_FRONTEND: Record<BackendRole, UserRole> = {
  super_admin: "Super Admin",
  admin: "Admin",
  supervisor: "Supervisor",
  viewer: "Viewer",
};

export const ROLE_TO_BACKEND: Record<UserRole, BackendRole> = {
  "Super Admin": "super_admin",
  Admin: "admin",
  Supervisor: "supervisor",
  Viewer: "viewer",
};

export const STATUS_TO_FRONTEND: Record<BackendStatus, UserStatus> = {
  active: "Active",
  inactive: "Inactive",
  suspended: "Suspended",
};

export const STATUS_TO_BACKEND: Record<UserStatus, BackendStatus> = {
  Active: "active",
  Inactive: "inactive",
  Suspended: "suspended",
};

type BackendUser = {
  id: string;
  name: string;
  username: string;
  email: string;
  mobile: string | null;
  role: BackendRole;
  designation?: string | null;
  status: BackendStatus;
  projectIds?: string[] | null;
  lastLoginAt: string | null;
};

const DESIGNATION_LABEL: Record<string, string> = {
  supervisor: "Supervisor",
  site_manager: "Site Manager",
  project_manager: "Project Manager",
};

function mapUser(raw: BackendUser): User {
  return {
    id: raw.id,
    name: raw.name,
    username: raw.username,
    email: raw.email,
    mobile: raw.mobile ?? "",
    role: ROLE_TO_FRONTEND[raw.role] ?? "Viewer",
    designation: raw.role === "supervisor" && raw.designation ? DESIGNATION_LABEL[raw.designation] : undefined,
    status: STATUS_TO_FRONTEND[raw.status] ?? "Active",
    projectIds: raw.projectIds ?? [],
    lastLogin: raw.lastLoginAt ?? "",
  };
}

export const usersApi = {
  async list(params: { role?: string; status?: BackendStatus } = {}): Promise<RosterUser[]> {
    const query = new URLSearchParams();
    if (params.role) query.set("role", params.role);
    if (params.status) query.set("status", params.status);
    const qs = query.toString();
    return apiRequest<RosterUser[]>(`/users${qs ? `?${qs}` : ""}`);
  },

  async listFull(search?: string): Promise<User[]> {
    const query = new URLSearchParams();
    if (search) query.set("search", search);
    const qs = query.toString();
    const rows = await apiRequest<BackendUser[]>(`/users${qs ? `?${qs}` : ""}`);
    return rows.map(mapUser);
  },

  async create(values: CreateUserFormValues): Promise<User> {
    const raw = await apiRequest<BackendUser>("/users", {
      method: "POST",
      body: JSON.stringify({
        name: values.name,
        username: values.username,
        email: values.email,
        mobile: values.mobile || undefined,
        role: ROLE_TO_BACKEND[values.role],
        status: STATUS_TO_BACKEND[values.status],
        password: values.password,
        projectIds: values.role === "Admin" ? values.projectIds : undefined,
      }),
    });
    return mapUser(raw);
  },

  async update(id: string, values: UpdateUserFormValues): Promise<User> {
    const raw = await apiRequest<BackendUser>(`/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify({
        name: values.name,
        username: values.username,
        email: values.email,
        mobile: values.mobile || undefined,
        role: ROLE_TO_BACKEND[values.role],
        status: STATUS_TO_BACKEND[values.status],
        projectIds: values.role === "Admin" ? values.projectIds : undefined,
      }),
    });
    return mapUser(raw);
  },

  async resetPassword(id: string, password: string): Promise<User> {
    const raw = await apiRequest<BackendUser>(`/users/${id}/reset-password`, {
      method: "POST",
      body: JSON.stringify({ password }),
    });
    return mapUser(raw);
  },

  async delete(id: string): Promise<void> {
    await apiRequest(`/users/${id}`, { method: "DELETE" });
  },

  async getDeleteImpact(id: string): Promise<DeleteImpactResult> {
    return apiRequest<DeleteImpactResult>(`/users/${id}/delete-impact`);
  },

  async bulkDelete(ids: string[]): Promise<{ count: number; skippedSelf: boolean }> {
    return apiRequest<{ count: number; skippedSelf: boolean }>("/users/bulk/delete", {
      method: "POST",
      body: JSON.stringify({ ids }),
    });
  },
};

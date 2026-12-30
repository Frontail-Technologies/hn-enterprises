import { apiRequest } from "@/lib/api-client";
import type { HddShot, HddShotInput, HddShotWithLine, MdpeLine, MdpeLineInput, MdpeLineWithShots, ParsedHddShot } from "./types";

export const mdpeApi = {
  lines: (projectId: string) => apiRequest<MdpeLine[]>(`/mdpe-lines?projectId=${encodeURIComponent(projectId)}`),
  line: (id: string) => apiRequest<MdpeLineWithShots>(`/mdpe-lines/${id}`),
  createLine: (projectId: string, body: MdpeLineInput) => apiRequest<MdpeLine>("/mdpe-lines", { method: "POST", body: JSON.stringify({ projectId, ...body }) }),
  updateLine: (id: string, body: Partial<MdpeLineInput>) => apiRequest<MdpeLine>(`/mdpe-lines/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  moveLine: (id: string, projectId: string) => apiRequest<MdpeLine>(`/mdpe-lines/${id}/move`, { method: "POST", body: JSON.stringify({ projectId }) }),
  removeLine: (id: string) => apiRequest<{ id: string }>(`/mdpe-lines/${id}`, { method: "DELETE" }),

  shot: (id: string) => apiRequest<HddShotWithLine>(`/hdd-shots/${id}`),
  createShot: (lineId: string, body: HddShotInput) => apiRequest<HddShot>(`/mdpe-lines/${lineId}/shots`, { method: "POST", body: JSON.stringify(body) }),
  updateShot: (id: string, body: Partial<HddShotInput>) => apiRequest<HddShot>(`/hdd-shots/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  removeShot: (id: string) => apiRequest<{ id: string }>(`/hdd-shots/${id}`, { method: "DELETE" }),

  /** Reads the client's HDD workbook on the server; nothing is saved. */
  importWorkbook: (file: File) => {
    const body = new FormData();
    body.append("file", file);
    return apiRequest<ParsedHddShot[]>("/hdd-shots/import", { method: "POST", body });
  },
};

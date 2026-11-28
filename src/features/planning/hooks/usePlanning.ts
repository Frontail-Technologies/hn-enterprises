import { useQuery } from "@tanstack/react-query";
import { planningApi } from "../services/planning.service";

type ListParams = {
  projectId?: string;
  supervisorId?: string;
  customerId?: string;
  date?: string;
  from?: string;
  to?: string;
  status?: string;
};

/** Old per-customer DPR records (still read by the dashboard's DPR summary). */
export function useDprRecordsQuery(params: ListParams, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ["dpr-records", params],
    queryFn: () => planningApi.listDprRecords(params),
    enabled: options.enabled,
  });
}

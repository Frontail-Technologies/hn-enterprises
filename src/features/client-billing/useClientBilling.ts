import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { clientBillingApi, type BillTotals, type RaBillInput } from "./client-billing.api";
import type { BillSnapshot, CompanyDetails, MarkerInput, ProjectContract, SivInput, SorItem } from "./types";

export const cbKeys = {
  company: ["client-billing", "company"] as const,
  markers: (projectId: string) => ["client-billing", "markers", projectId] as const,
  sivs: (projectId: string) => ["client-billing", "sivs", projectId] as const,
  sor: (projectId: string) => ["client-billing", "sor", projectId] as const,
  bills: (projectId: string) => ["client-billing", "bills", projectId] as const,
  bill: (id: string) => ["client-billing", "bill", id] as const,
};

const failed = (what: string) => (error: Error) => toast.error(error.message || `Couldn't ${what}`);

export const useCompany = () => useQuery({ queryKey: cbKeys.company, queryFn: clientBillingApi.company });
export const useMarkers = (projectId: string) => useQuery({ queryKey: cbKeys.markers(projectId), queryFn: () => clientBillingApi.markers(projectId), enabled: Boolean(projectId) });
export const useSivs = (projectId: string) => useQuery({ queryKey: cbKeys.sivs(projectId), queryFn: () => clientBillingApi.sivs(projectId), enabled: Boolean(projectId) });
export const useSor = (projectId: string) => useQuery({ queryKey: cbKeys.sor(projectId), queryFn: () => clientBillingApi.sor(projectId), enabled: Boolean(projectId) });
export const useRaBills = (projectId: string) => useQuery({ queryKey: cbKeys.bills(projectId), queryFn: () => clientBillingApi.bills(projectId), enabled: Boolean(projectId) });
export const useRaBillData = (id: string) => useQuery({ queryKey: cbKeys.bill(id), queryFn: () => clientBillingApi.billData(id), enabled: Boolean(id) });

export function useSaveCompany() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CompanyDetails) => clientBillingApi.saveCompany(body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: cbKeys.company });
      toast.success("Company details saved");
    },
    onError: failed("save the company details"),
  });
}

export function useSaveContract(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (contract: ProjectContract) => clientBillingApi.saveContract(projectId, contract),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["projects"] });
      void client.invalidateQueries({ queryKey: ["client-billing"] });
      toast.success("Contract details saved");
    },
    onError: failed("save the contract details"),
  });
}

export function useSaveMarker(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: MarkerInput & { id?: string }) => (id ? clientBillingApi.updateMarker(id, body) : clientBillingApi.createMarker(projectId, body)),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: cbKeys.markers(projectId) });
      toast.success("Marker saved");
    },
    onError: failed("save the marker"),
  });
}
export function useDeleteMarker(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => clientBillingApi.removeMarker(id),
    onSuccess: () => void client.invalidateQueries({ queryKey: cbKeys.markers(projectId) }),
    onError: failed("delete the marker"),
  });
}

export function useSaveSiv(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: SivInput & { id?: string }) => (id ? clientBillingApi.updateSiv(id, body) : clientBillingApi.createSiv(projectId, body)),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: cbKeys.sivs(projectId) });
      toast.success("SIV saved");
    },
    onError: failed("save the SIV"),
  });
}
export function useDeleteSiv(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => clientBillingApi.removeSiv(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: cbKeys.sivs(projectId) });
      // Bills show the SIVs (SIV summary, FIM).
      void client.invalidateQueries({ queryKey: ["client-billing", "bill"] });
    },
    onError: failed("delete the SIV"),
  });
}

export function useSaveSor(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (items: SorItem[]) => clientBillingApi.saveSor(projectId, items),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: cbKeys.sor(projectId) });
      void client.invalidateQueries({ queryKey: ["client-billing", "bill"] });
      toast.success("Schedule of rates saved");
    },
    onError: failed("save the schedule of rates"),
  });
}

export function useCreateRaBill(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: RaBillInput) => clientBillingApi.createBill(projectId, body),
    onSuccess: () => void client.invalidateQueries({ queryKey: cbKeys.bills(projectId) }),
    onError: failed("create the RA bill"),
  });
}

export function useImportBill(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { items: SorItem[]; sivs?: SivInput[]; opening: RaBillInput & { sequence: number; snapshot: BillSnapshot; totals: BillTotals } }) => clientBillingApi.importBill(projectId, body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: cbKeys.sor(projectId) });
      void client.invalidateQueries({ queryKey: cbKeys.sivs(projectId) });
      void client.invalidateQueries({ queryKey: cbKeys.bills(projectId) });
      void client.invalidateQueries({ queryKey: ["client-billing", "bill"] });
    },
    onError: failed("import the Excel bill"),
  });
}

export function useSaveOpening(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: RaBillInput & { sequence: number; snapshot: BillSnapshot; totals: BillTotals }) => clientBillingApi.saveOpening(projectId, body),
    onSuccess: () => void client.invalidateQueries({ queryKey: cbKeys.bills(projectId) }),
    onError: failed("save the opening bill"),
  });
}

/** Changes, submit, reopen and delete of one bill; every change reloads the bill. */
export function useRaBillActions(id: string, projectId: string) {
  const client = useQueryClient();
  const refresh = () => {
    void client.invalidateQueries({ queryKey: cbKeys.bill(id) });
    void client.invalidateQueries({ queryKey: cbKeys.bills(projectId) });
    void client.invalidateQueries({ queryKey: ["bills"] });
  };
  return {
    update: useMutation({ mutationFn: (body: Partial<RaBillInput>) => clientBillingApi.updateBill(id, body), onSuccess: refresh, onError: failed("save the RA bill") }),
    submit: useMutation({
      mutationFn: (body: { snapshot: BillSnapshot; totals: BillTotals }) => clientBillingApi.submitBill(id, body),
      onSuccess: () => {
        refresh();
        toast.success("RA bill submitted; it is in the Client Billing ledger");
      },
      onError: failed("submit the RA bill"),
    }),
    reopen: useMutation({
      mutationFn: () => clientBillingApi.reopenBill(id),
      onSuccess: () => {
        refresh();
        toast.success("RA bill reopened");
      },
      onError: failed("reopen the RA bill"),
    }),
    remove: useMutation({ mutationFn: () => clientBillingApi.removeBill(id), onSuccess: refresh, onError: failed("delete the RA bill") }),
  };
}

/**
 * Delete an RA bill from the list. A submitted bill (made in the app) is reopened first, as the server
 * asks; one with payments entered stays (the server says so).
 */
export function useDeleteRaBill(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (bill: { id: string; status: string; snapshot?: BillSnapshot | null }) => {
      if (bill.status === "submitted" && !bill.snapshot?.imported) await clientBillingApi.reopenBill(bill.id);
      return clientBillingApi.removeBill(bill.id);
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: cbKeys.bills(projectId) });
      void client.invalidateQueries({ queryKey: ["bills"] });
      toast.success("RA bill deleted");
    },
    onError: (error: Error) => {
      void client.invalidateQueries({ queryKey: cbKeys.bills(projectId) });
      failed("delete the RA bill")(error);
    },
  });
}

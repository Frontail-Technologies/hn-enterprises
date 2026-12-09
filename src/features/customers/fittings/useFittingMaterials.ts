import { useQuery } from "@tanstack/react-query";
import { customersApi } from "../api/customers.api";
import { isFittingMaterial, sortMaterials } from "./fittings";

/** Stock-master materials a customer's fittings can be picked from (GI pipe and valves have their own sections). */
export function useFittingMaterials() {
  return useQuery({
    queryKey: ["customers", "fitting-materials"],
    queryFn: () => customersApi.fittingMaterials(),
    staleTime: 5 * 60_000,
    select: (rows) => sortMaterials(rows.filter((row) => isFittingMaterial(row.name))),
  });
}

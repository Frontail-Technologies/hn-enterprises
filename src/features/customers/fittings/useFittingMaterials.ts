import { useQuery } from "@tanstack/react-query";
import { customersApi } from "../api/customers.api";
import { isFittingMaterial, isMdpeMaterial, sortMaterials, sortMdpeMaterials } from "./fittings";
import { valveFieldOf } from "./valves";

const useStockMaterials = () =>
  useQuery({
    queryKey: ["customers", "fitting-materials"],
    queryFn: () => customersApi.fittingMaterials(),
    staleTime: 5 * 60_000,
  });

/** Stock-master materials a customer's fittings can be picked from (GI pipe, valves and MDPE fittings have their own sections). */
export function useFittingMaterials() {
  const query = useStockMaterials();
  return { ...query, data: query.data ? sortMaterials(query.data.filter((row) => !row.archivedAt && isFittingMaterial(row.name) && !isMdpeMaterial(row))) : undefined };
}

/** Stock-master materials a customer's MDPE fittings can be picked from. */
export function useMdpeMaterials() {
  const query = useStockMaterials();
  return { ...query, data: query.data ? sortMdpeMaterials(query.data.filter((row) => !row.archivedAt && isMdpeMaterial(row))) : undefined };
}

/** Stock-master materials of the GI material list: the fittings and the valves / regulators / warning plate. */
export function useGiMaterials() {
  const query = useStockMaterials();
  return { ...query, data: query.data ? sortMaterials(query.data.filter((row) => !row.archivedAt && !isMdpeMaterial(row) && (isFittingMaterial(row.name) || Boolean(valveFieldOf(row.name))))) : undefined };
}

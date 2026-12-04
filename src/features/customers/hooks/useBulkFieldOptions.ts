import { useActiveMasterValuesQuery } from "@/features/management/hooks/useMasters";
import { usePlumbersQuery } from "@/features/plumbers/hooks/usePlumbers";
import { onlyPlumbers } from "@/features/plumbers/utils/plumber-label";
import { useProjectsQuery } from "@/features/projects/hooks/useProjects";

export function useBulkFieldOptions() {
  const { data: projects = [] } = useProjectsQuery();
  const { data: roster = [] } = usePlumbersQuery();
  // A customer's plumber is never labour.
  const plumbers = onlyPlumbers(roster);
  const { data: schemes = [] } = useActiveMasterValuesQuery("Schemes");
  const { data: houseTypes = [] } = useActiveMasterValuesQuery("House Types");
  const { data: connectionTypes = [] } = useActiveMasterValuesQuery("Connection Types");

  return { projects, plumbers, schemes, houseTypes, connectionTypes };
}

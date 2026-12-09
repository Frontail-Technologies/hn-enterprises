import { sortMaterials, sortMdpeMaterials } from "./fittings";

/** The customer's fittings (stock materials and how many), read-only. */
export function FittingsMaterialsList({ materials, kind = "gi" }: { materials: Record<string, string>; kind?: "gi" | "mdpe" }) {
  const rows = (kind === "mdpe" ? sortMdpeMaterials : sortMaterials)(Object.entries(materials).map(([name, qty]) => ({ name, qty })));
  if (!rows.length) return <p className="text-sm text-muted-foreground">{kind === "mdpe" ? "No MDPE fittings entered." : "No fittings entered."}</p>;
  return (
    <div className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 xl:grid-cols-3">
      {rows.map(({ name, qty }) => (
        <div key={name} className="flex items-baseline justify-between gap-3 border-b border-border/60 py-1">
          <span className="text-muted-foreground">{name}</span>
          <span className="font-medium tabular-nums">{qty}</span>
        </div>
      ))}
    </div>
  );
}

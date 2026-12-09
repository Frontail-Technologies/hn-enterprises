"use client";

import { useMemo } from "react";
import { TrashIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/shared/SearchableSelect";
import { materialKey, sortMaterials } from "./fittings";
import { useFittingMaterials } from "./useFittingMaterials";

/**
 * A customer's fittings & accessories as a list of stock-master materials: pick a material, type
 * how many. Names not in the stock master (old records) stay and are marked.
 */
export function FittingsMaterialsEditor({ value, onChange, disabled = false }: { value: Record<string, string>; onChange: (next: Record<string, string>) => void; disabled?: boolean }) {
  const { data: stock = [], isLoading } = useFittingMaterials();
  const known = useMemo(() => new Map(stock.map((item) => [materialKey(item.name), item])), [stock]);
  const rows = sortMaterials(Object.entries(value).map(([name, qty]) => ({ name, qty })));
  const options = stock.filter((item) => !Object.keys(value).some((name) => materialKey(name) === materialKey(item.name))).map((item) => ({ value: item.name, label: item.name, secondary: item.category ?? undefined }));

  const setQty = (name: string, qty: string) => onChange({ ...value, [name]: qty });
  const remove = (name: string) => {
    const next = { ...value };
    delete next[name];
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {rows.length ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="py-1.5 font-medium">Material</th>
              <th className="w-20 py-1.5 font-medium">Unit</th>
              <th className="w-32 py-1.5 font-medium">Qty</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ name, qty }) => {
              const item = known.get(materialKey(name));
              return (
                <tr key={name} className="border-b border-border/60">
                  <td className="py-1.5 pr-2">
                    {name}
                    {!item && !isLoading ? <span className="ml-2 text-xs text-amber-600">not in the stock master</span> : null}
                  </td>
                  <td className="py-1.5 text-muted-foreground">{item?.unit ?? "Nos"}</td>
                  <td className="py-1.5 pr-2">
                    <Input type="number" min={0} step="any" inputMode="decimal" value={qty} disabled={disabled} onChange={(event) => setQty(name, event.target.value)} className="h-8" />
                  </td>
                  <td className="py-1.5 text-right">
                    <Button type="button" variant="ghost" size="icon" disabled={disabled} onClick={() => remove(name)} aria-label={`Remove ${name}`}>
                      <TrashIcon className="size-4" />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="text-sm text-muted-foreground">No fittings yet. Add them from the stock list, or fill them from the isometric drawing.</p>
      )}
      <SearchableSelect
        options={options}
        value=""
        disabled={disabled || isLoading}
        onValueChange={(name) => name && onChange({ ...value, [name]: "1" })}
        placeholder={isLoading ? "Loading the stock list..." : "Add a material from the stock list..."}
        searchPlaceholder="Search material (tee, nipple 3/4, gutka...)"
        emptyMessage="Not in the stock master. Add it under Inventory first."
      />
    </div>
  );
}

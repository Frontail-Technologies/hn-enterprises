"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CubeIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/shared/FormField";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest } from "@/lib/api-client";
import { AUTO_GROUP, type MaterialDrawing, type UploadedSymbol } from "@/features/customers/isometric/drawing-registry";
import { BUILTIN_SYMBOLS, SymbolPreview } from "@/features/customers/isometric/symbol-options";
import { materialsApi } from "../../services/materials.service";
import type { Material } from "../../types/material.types";
import { cn } from "@/lib/utils";

const ROLES: { value: MaterialDrawing["role"]; label: string; hint: string }[] = [
  { value: "onPipe", label: "On the pipe", hint: "coupling, union, clamp, valve..." },
  { value: "elbow", label: "At a bend, instead of the elbow", hint: "M/F elbow, reducer elbow" },
  { value: "tee", label: "At a branch, instead of the tee", hint: "reducer tee" },
  { value: "straight", label: "At a straight joint", hint: "reducer socket / coupler" },
];
const SIZES = ["", "1/2", "3/4", "1", "1.5"];
const GROUPS = ["Valves", "Regulator & meter", "Fittings", "Nipples", "Joint fittings", "Supports & guard"];

/**
 * How a material is drawn on the isometric sheet: its symbol, the pipe size it fits, where it sits
 * and its picker group. Saved on the material, so the drawing's picker follows the stock master.
 */
export function MaterialDrawingDialog({ material }: { material: Material }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<MaterialDrawing | null>(material.drawing);
  const queryClient = useQueryClient();
  const { data: uploads = [] } = useQuery({ queryKey: ["drawing-symbols"], queryFn: () => apiRequest<UploadedSymbol[]>("/drawing-symbols"), enabled: open });
  const save = useMutation({
    mutationFn: (drawing: MaterialDrawing | null) => materialsApi.setDrawing(material.id, drawing),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
      void queryClient.invalidateQueries({ queryKey: ["customers", "fitting-materials"] });
      toast.success("Drawing settings saved");
      setOpen(false);
    },
    onError: (error: Error) => toast.error(error.message || "Could not save"),
  });
  const symbols = useMemo(() => [...BUILTIN_SYMBOLS, ...uploads.map((upload) => ({ key: `upload:${upload.id}`, label: upload.name }))], [uploads]);
  const uploadOf = (key: string) => uploads.find((upload) => `upload:${upload.id}` === key);
  const set = (patch: Partial<MaterialDrawing>) => setDraft((current) => ({ symbol: "builtin:accessory", role: "onPipe", group: "Fittings", ...current, ...patch }));

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(material.drawing);
        setOpen(next);
      }}
    >
      <DialogTrigger render={<Button type="button" size="compact" variant="outline" />}>
        <CubeIcon size={13} /> Isometric drawing
      </DialogTrigger>
      <DialogContent className="flex max-h-[88vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="shrink-0 px-6 pt-6 pb-3">
          <DialogTitle>Isometric drawing: {material.name}</DialogTitle>
          <DialogDescription>How this material shows in the drawing&apos;s picker and on the sheet.</DialogDescription>
        </DialogHeader>
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4 text-sm">
          <label className="flex items-center gap-2 font-medium">
            <Checkbox checked={Boolean(draft)} onCheckedChange={(checked) => setDraft(checked ? { symbol: "builtin:accessory", role: "onPipe", group: "Fittings" } : null)} />
            Used in the isometric drawing
          </label>
          {draft ? (
            <>
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                  Symbol{" "}
                  <Link href="/inventory/symbols" className="text-primary hover:underline">
                    (upload your own)
                  </Link>
                </p>
                <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3">
                  {symbols.map((symbol) => (
                    <button
                      key={symbol.key}
                      type="button"
                      onClick={() => set({ symbol: symbol.key, ...(symbol.key === "builtin:auto" ? { group: AUTO_GROUP } : {}) })}
                      className={cn("flex items-center gap-2 rounded-md border p-1.5 text-left text-xs hover:bg-muted", draft.symbol === symbol.key ? "border-primary bg-primary/5" : "border-border")}
                    >
                      <SymbolPreview symbol={symbol.key} upload={uploadOf(symbol.key)} size={32} />
                      <span className="leading-tight">{symbol.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Pipe size it fits">
                  <Select value={draft.size ?? "any"} onValueChange={(value) => set({ size: !value || value === "any" ? undefined : value })}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SIZES.map((size) => (
                        <SelectItem key={size || "any"} value={size || "any"}>
                          {size ? `${size}"` : "Any size"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
                <FormField label="Picker group" helper="Pick one, or type a new group.">
                  <Input list="drawing-groups" value={draft.group} onChange={(event) => set({ group: event.target.value })} />
                  <datalist id="drawing-groups">
                    {[...GROUPS, AUTO_GROUP].map((group) => (
                      <option key={group} value={group} />
                    ))}
                  </datalist>
                </FormField>
              </div>
              <FormField label="Where it sits">
                <Select value={draft.role} onValueChange={(value) => value && set({ role: value as MaterialDrawing["role"] })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLES.map((role) => (
                      <SelectItem key={role.value} value={role.value}>
                        {`${role.label} (${role.hint})`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              {draft.auto ? (
                <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                  The drawing counts this one by itself ({draft.auto}
                  {draft.size ? ` ${draft.size}"` : ""}
                  {draft.toSize ? ` to ${draft.toSize}"` : ""}), e.g. at every bend or where sizes meet.
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-muted-foreground">Not in the drawing&apos;s picker (it can still be picked under &quot;Others&quot; as a tagged item).</p>
          )}
        </div>
        <DialogFooter className="shrink-0 border-t border-border px-6 py-4">
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="button" disabled={save.isPending || Boolean(draft && !draft.group.trim())} onClick={() => save.mutate(draft)}>
            {save.isPending ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

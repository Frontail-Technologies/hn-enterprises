"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { TrashIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { PageHeader } from "@/components/shared/PageHeader";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { FormField } from "@/components/shared/FormField";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest } from "@/lib/api-client";
import type { UploadedSymbol } from "@/features/customers/isometric/drawing-registry";
import { BUILTIN_SYMBOLS, SymbolPreview } from "@/features/customers/isometric/symbol-options";

/**
 * Turns an uploaded picture into a small PNG with the white / light background made clear, so the
 * symbol sits on the drawing like the built-in ones (an SVG keeps its own transparency).
 */
async function toSymbolPng(file: File): Promise<string> {
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("This picture could not be opened"));
    img.src = source;
  });
  const side = 256;
  const scale = Math.min(side / (image.naturalWidth || side), side / (image.naturalHeight || side));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((image.naturalWidth || side) * scale));
  canvas.height = Math.max(1, Math.round((image.naturalHeight || side) * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't process pictures");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  if (!file.type.includes("svg")) {
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const data = pixels.data;
    for (let index = 0; index < data.length; index += 4) {
      const [r, g, b] = [data[index], data[index + 1], data[index + 2]];
      const light = Math.min(r, g, b);
      const spread = Math.max(r, g, b) - light;
      // Near-white and greyish: background. Soft edge between 215 and 240 so outlines stay smooth.
      if (spread < 30 && light > 215) data[index + 3] = Math.round(Math.max(0, Math.min(1, (240 - light) / 25)) * data[index + 3]);
    }
    context.putImageData(pixels, 0, 0);
  }
  return canvas.toDataURL("image/png");
}

/** Inventory -> Drawing symbols: the built-in symbols and the ones uploaded for materials. */
export function DrawingSymbolsPage() {
  const queryClient = useQueryClient();
  const { data: uploads = [] } = useQuery({ queryKey: ["drawing-symbols"], queryFn: () => apiRequest<UploadedSymbol[]>("/drawing-symbols") });
  const [name, setName] = useState("");
  const [image, setImage] = useState("");
  const [turns, setTurns] = useState(false);
  const [scale, setScale] = useState(1);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["drawing-symbols"] });
  const save = useMutation({
    mutationFn: () => apiRequest("/drawing-symbols", { method: "POST", body: JSON.stringify({ name: name.trim(), image, turns, scale }) }),
    onSuccess: () => {
      toast.success("Symbol saved: pick it on a material (Inventory -> material -> Isometric drawing)");
      setName("");
      setImage("");
      refresh();
    },
    onError: (error: Error) => toast.error(error.message || "Could not save the symbol"),
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiRequest(`/drawing-symbols/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Symbol deleted");
      refresh();
    },
    onError: (error: Error) => toast.error(error.message || "Could not delete the symbol"),
  });
  const preview: UploadedSymbol | undefined = image ? { id: "new", name, fileUrl: image, turns, scale, tint: "asImage" } : undefined;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Drawing symbols" backHref="/inventory" />
      <SectionCard title="Upload a symbol">
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <div className="space-y-3 text-sm">
            <FormField label="Name" required>
              <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Gas meter (client's)" />
            </FormField>
            <FormField label="Picture" required>
              <FileDropzone
                accept="image/svg+xml,image/png,image/jpeg,image/webp"
                label={image ? "Choose another picture" : "Choose picture"}
                hint="SVG, PNG or JPG. A white or light background is removed."
                onFiles={async ([file]) => {
                  if (!file) return;
                  try {
                    setImage(await toSymbolPng(file));
                    if (!name.trim()) setName(file.name.replace(/\.[a-z]+$/i, ""));
                  } catch (error) {
                    toast.error(error instanceof Error ? error.message : "Could not read the picture");
                  }
                }}
              />
            </FormField>
            <label className="flex items-center gap-2">
              <Checkbox checked={turns} onCheckedChange={(checked) => setTurns(Boolean(checked))} /> Turns with the pipe (else always upright)
            </label>
            <FormField label="Size">
              <Select value={String(scale)} onValueChange={(value) => setScale(Number(value ?? 1))}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0.75">Small</SelectItem>
                  <SelectItem value="1">Normal</SelectItem>
                  <SelectItem value="1.4">Large</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <Button type="button" disabled={!image || !name.trim() || save.isPending} onClick={() => save.mutate()}>
              <UploadSimpleIcon size={14} /> {save.isPending ? "Saving..." : "Save symbol"}
            </Button>
          </div>
          <div className="space-y-1 text-center text-xs text-muted-foreground">
            <p>On a pipe</p>
            <svg width={160} height={120} viewBox="-40 -30 80 60" className="rounded-md border border-border bg-white">
              <line x1={-40} y1={0} x2={40} y2={0} stroke="#16a34a" strokeWidth={2} />
              {preview ? <image href={preview.fileUrl} x={-11 * scale} y={-11 * scale} width={22 * scale} height={22 * scale} preserveAspectRatio="xMidYMid meet" /> : null}
            </svg>
          </div>
        </div>
      </SectionCard>
      <SectionCard title={`Uploaded (${uploads.length})`}>
        {uploads.length ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {uploads.map((upload) => (
              <div key={upload.id} className="flex items-center gap-3 rounded-md border border-border p-2 text-sm">
                <SymbolPreview symbol={`upload:${upload.id}`} upload={upload} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{upload.name}</p>
                  <p className="text-xs text-muted-foreground">{upload.turns ? "Turns with the pipe" : "Upright"}</p>
                </div>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete ${upload.name}`} onClick={() => remove.mutate(upload.id)}>
                  <TrashIcon size={15} />
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">None yet.</p>
        )}
      </SectionCard>
      <SectionCard title="Built-in symbols">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {BUILTIN_SYMBOLS.map((symbol) => (
            <div key={symbol.key} className="flex items-center gap-3 rounded-md border border-border p-2 text-sm">
              <SymbolPreview symbol={symbol.key} size={40} />
              <span>{symbol.label}</span>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}

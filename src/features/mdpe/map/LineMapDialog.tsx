"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowSquareOutIcon, PathIcon, PencilSimpleLineIcon, TrashIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { FormField } from "@/components/shared/FormField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { networkColour } from "../colours";
import { pathMetres } from "../geo";
import { mdpeApi } from "../mdpe.api";
import { MDPE_PIPE_SIZES, type MdpeLine, type MdpePipeSize } from "../types";
import { lineRoute, routeFromPits } from "./line-route";

/**
 * A pipe clicked on the Network Map (or in the list), as the marks have: its name, area and size to
 * change, and its route: open the line, edit / draw the route, put it back to the shots, remove it.
 */
export function LineMapDialog({
  line,
  busy,
  onClose,
  onSaved,
  onEditRoute,
  onResetToShots,
  onRemoveRoute,
}: {
  line: MdpeLine;
  busy?: boolean;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
  onEditRoute: () => void;
  onResetToShots: () => void;
  onRemoveRoute: () => void;
}) {
  const [name, setName] = useState(line.name);
  const [area, setArea] = useState(line.area ?? "");
  const [pipeSize, setPipeSize] = useState<MdpePipeSize | "">(line.pipeSize ?? "");
  const [saving, setSaving] = useState(false);
  const route = lineRoute(line);
  const ownRoute = (line.graph?.route?.points.length ?? 0) > 1;
  const metres = route.length > 1 ? Math.round(pathMetres(route)) : 0;
  const changed = name.trim() !== line.name || area.trim() !== (line.area ?? "") || pipeSize !== (line.pipeSize ?? "");

  const save = async () => {
    setSaving(true);
    try {
      await mdpeApi.updateLine(line.id, { name: name.trim(), area: area.trim(), ...(pipeSize ? { pipeSize } : {}) });
      await onSaved();
      toast.success("Line saved");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save the line");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="inline-block h-1.5 w-5 rounded-full" style={{ background: networkColour(line.pipeSize) }} />
            {line.name}
          </DialogTitle>
          <DialogDescription>
            {[line.pipeSize ? `${line.pipeSize} mm` : "size not set", metres ? `${metres} m on the map${routeFromPits(line) ? " (from shots)" : ""}` : "no route", `${line.shotCount ?? 0} shots`].join(" · ")}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Road name" className="sm:col-span-2">
            <Input className="h-9" value={name} onChange={(event) => setName(event.target.value)} />
          </FormField>
          <FormField label="Area">
            <Input className="h-9" value={area} placeholder="e.g. DOWNTOWN" onChange={(event) => setArea(event.target.value)} />
          </FormField>
          <FormField label="Pipe size">
            <Select value={pipeSize} onValueChange={(value) => setPipeSize((value ?? "") as MdpePipeSize | "")}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Pick" />
              </SelectTrigger>
              <SelectContent>
                {MDPE_PIPE_SIZES.map((size) => (
                  <SelectItem key={size} value={size}>
                    {size} mm
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="outline" render={<Link href={`/projects/${line.projectId}/mdpe/${line.id}`} />} nativeButton={false}>
            <ArrowSquareOutIcon /> Open line
          </Button>
          <Button size="sm" variant="outline" onClick={onEditRoute}>
            <PencilSimpleLineIcon /> {route.length > 1 ? "Edit route" : "Draw route"}
          </Button>
          {/* The map follows the shots when there's no route; this puts a drawn route back to the shots' path. */}
          {line.shotCount && ownRoute ? (
            <Button size="sm" variant="outline" disabled={busy} title="Replace the drawn route with the path through the HDD shots' pits" onClick={onResetToShots}>
              <PathIcon /> Reset to shots
            </Button>
          ) : null}
          {ownRoute ? (
            <Button size="sm" variant="ghost" disabled={busy} onClick={onRemoveRoute}>
              <TrashIcon className="text-destructive" /> Remove route
            </Button>
          ) : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" disabled={!changed || !name.trim() || saving} onClick={() => void save()}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

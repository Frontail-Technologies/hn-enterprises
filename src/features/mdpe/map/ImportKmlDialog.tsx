"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { networkColour } from "../colours";
import { distanceToPath, pathMetres } from "../geo";
import { mdpeApi } from "../mdpe.api";
import type { MdpeLine, MdpePin } from "../types";
import { clientBillingApi } from "@/features/client-billing/client-billing.api";
import { parseKml, readKmlText, sizeFromName, type KmlDocument, type KmlLine, type KmlPin } from "./kml";
import { markCounts } from "./marks";

/** Line names compared without case, spaces or punctuation ("Adrani Path" = "ADRANI-PATH"). */
const key = (name: string) => name.toUpperCase().replace(/[^A-Z0-9]/g, "");
/** A pin joins the nearest imported line within this distance (m). */
const PIN_REACH = 50;

type Row = KmlLine & { id: string; name: string; take: boolean; matchId: string | null; pins: MdpePin[] };

/**
 * Network map → Import from Google My Maps: read the KML / KMZ exported from My Maps
 * (⋮ → Export to KML/KMZ → Entire map), show what it holds, then create the lines (or give an
 * existing line of the same name its route) with their pins. Nothing leaves the browser except
 * the app's own saves.
 */
export function ImportKmlDialog({ projectId, lines, open, onOpenChange }: { projectId: string; lines: MdpeLine[]; open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const [doc, setDoc] = useState<KmlDocument | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [unplaced, setUnplaced] = useState(0);
  /** Every pin of the file; saved as the project's marks (ball valves, notes). */
  const [allPins, setAllPins] = useState<{ pin: KmlPin; rowId: string | null }[]>([]);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const existing = useMemo(() => new Map(lines.map((line) => [key(line.name), line])), [lines]);

  const read = async (file: File) => {
    setReading(true);
    try {
      const parsed = parseKml(await readKmlText(file));
      // Same name twice in the file: number the later ones.
      const seen = new Map<string, number>();
      const built: Row[] = parsed.lines.map((line, index) => {
        const count = (seen.get(key(line.name)) ?? 0) + 1;
        seen.set(key(line.name), count);
        const name = count > 1 ? `${line.name} (${count})` : line.name;
        return { ...line, id: `kml-${index}`, name, take: true, matchId: existing.get(key(name))?.id ?? null, pins: [] };
      });
      let left = 0;
      const pins: { pin: KmlPin; rowId: string | null }[] = [];
      parsed.pins.forEach((pin, index) => {
        const near = built
          .map((row) => ({ row, metres: distanceToPath([pin.lat, pin.lng], row.points) }))
          .sort((a, b) => a.metres - b.metres)[0];
        const onLine = near && near.metres <= PIN_REACH;
        if (onLine) near.row.pins.push({ id: `pin-${index}-${Date.now().toString(36)}`, lat: pin.lat, lng: pin.lng, name: pin.name, kind: pin.kind });
        else left += 1;
        pins.push({ pin, rowId: onLine ? near.row.id : null });
      });
      setAllPins(pins);
      setDoc(parsed);
      setRows(built);
      setUnplaced(left);
      if (!built.length) toast.error("No lines in this file");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't read the file");
    } finally {
      setReading(false);
    }
  };

  const chosen = rows.filter((row) => row.take);
  const save = async () => {
    setSaving(true);
    let made = 0;
    let updated = 0;
    try {
      const lineOf = new Map<string, { id: string; name: string }>();
      for (const row of chosen) {
        // Pins are saved as the project's marks below (not on the line).
        const graphPart = { route: { points: row.points, source: "kml" as const, layer: row.layer }, pins: [] };
        if (row.matchId) {
          const line = lines.find((item) => item.id === row.matchId);
          await mdpeApi.updateLine(row.matchId, { ...(row.size && !line?.pipeSize ? { pipeSize: row.size } : {}), graph: { ...(line?.graph ?? {}), ...graphPart } });
          lineOf.set(row.id, { id: row.matchId, name: row.name });
          updated += 1;
        } else {
          const created = await mdpeApi.createLine(projectId, { name: row.name, area: row.layer || undefined, pipeSize: row.size, graph: graphPart });
          lineOf.set(row.id, { id: created.id, name: row.name });
          made += 1;
        }
      }
      // Pins: "...ball valve" / "...valve" -> a ball valve of the size in its name; anything else -> a note pin.
      let marks = 0;
      for (const { pin, rowId } of allPins) {
        const line = rowId ? lineOf.get(rowId) : undefined;
        const valve = /valve/i.test(pin.name);
        const size = valve ? sizeFromName(pin.name).size || null : null;
        await clientBillingApi.createMarker(projectId, {
          date: new Date().toISOString().slice(0, 10),
          location: line?.name.toUpperCase() ?? "",
          kind: valve ? "valve" : "note",
          size,
          lineId: line?.id ?? null,
          latitude: pin.lat,
          longitude: pin.lng,
          remarks: valve ? "" : pin.name,
          counts: markCounts(valve ? "valve" : "note", size),
        });
        marks += 1;
      }
      await queryClient.invalidateQueries({ queryKey: ["client-billing", "markers", projectId] });
      toast.success(`${made} line${made === 1 ? "" : "s"} added, ${updated} updated${marks ? `, ${marks} marks` : ""}`);
      await queryClient.invalidateQueries({ queryKey: ["mdpe-lines", projectId] });
      setDoc(null);
      setRows([]);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save the lines");
      await queryClient.invalidateQueries({ queryKey: ["mdpe-lines", projectId] });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setDoc(null);
          setRows([]);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Import from Google My Maps</DialogTitle>
          <DialogDescription>In My Maps: ⋮ menu → Export to KML/KMZ → Entire map. Each line becomes an MDPE line (its layer as the area, its size from the name or colour); a line with the same name gets the route.</DialogDescription>
        </DialogHeader>
        {!doc ? (
          <FileDropzone accept=".kml,.kmz" busy={reading} label="Choose KML / KMZ file" hint="Exported from Google My Maps or Google Earth" onFiles={(files) => files[0] && void read(files[0])} />
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              {doc.name ? `${doc.name}: ` : ""}
              {rows.length} lines, {rows.reduce((acc, row) => acc + row.pins.length, 0)} pins on them{unplaced ? `, ${unplaced} pins not near a line (left out)` : ""}.
            </p>
            <div className="max-h-[55vh] overflow-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="w-8 px-2 py-1.5">
                      <Checkbox checked={rows.every((row) => row.take)} onCheckedChange={(value) => setRows((current) => current.map((row) => ({ ...row, take: Boolean(value) })))} aria-label="All" />
                    </th>
                    <th className="px-2 py-1.5">Layer</th>
                    <th className="px-2 py-1.5">Line</th>
                    <th className="px-2 py-1.5">Size</th>
                    <th className="px-2 py-1.5 text-right">Length</th>
                    <th className="px-2 py-1.5 text-right">Pins</th>
                    <th className="px-2 py-1.5">In the app</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-t border-border/60">
                      <td className="px-2 py-1">
                        <Checkbox checked={row.take} onCheckedChange={(value) => setRows((current) => current.map((item) => (item.id === row.id ? { ...item, take: Boolean(value) } : item)))} aria-label={row.name} />
                      </td>
                      <td className="px-2 py-1 text-muted-foreground">{row.layer || "-"}</td>
                      <td className="px-2 py-1">
                        <span className="mr-2 inline-block h-1.5 w-5 rounded-full align-middle" style={{ background: networkColour(row.size) }} />
                        {row.name}
                        {row.rawName && row.rawName !== row.name ? <span className="ml-1 text-xs text-muted-foreground">({row.rawName})</span> : null}
                      </td>
                      <td className="px-2 py-1">{row.size ? `${row.size} mm` : <span className="text-amber-600">?</span>}</td>
                      <td className="px-2 py-1 text-right tabular-nums">{Math.round(pathMetres(row.points))} m</td>
                      <td className="px-2 py-1 text-right tabular-nums">{row.pins.length || ""}</td>
                      <td className="px-2 py-1 text-xs">{row.matchId ? <span className="text-primary">Update its route</span> : "New line"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <DialogFooter>
          {doc ? (
            <Button type="button" variant="outline" onClick={() => (setDoc(null), setRows([]))}>
              Another file
            </Button>
          ) : null}
          <Button type="button" disabled={!chosen.length || saving} onClick={() => void save()}>
            {saving ? "Importing..." : `Import ${chosen.length} line${chosen.length === 1 ? "" : "s"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

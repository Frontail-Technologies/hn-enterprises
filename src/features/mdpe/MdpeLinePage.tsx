"use client";

import { projectLoa } from "./project-loa";
import type { Project } from "@/features/projects/types/project.types";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowsLeftRightIcon, DownloadSimpleIcon, FileArrowUpIcon, NotePencilIcon, PathIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { useBreadcrumbLabel } from "@/components/layout/BreadcrumbLabelContext";
import { DeleteConfirmDialog, UNDOABLE_DELETE_NOTE } from "@/components/shared/DeleteConfirmDialog";
import { FormField } from "@/components/shared/FormField";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageLoading } from "@/components/shared/PageLoading";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useProjectQuery } from "@/features/projects/hooks/useProjects";
import { exportLineShots } from "./export-shots";
import { metres, missingDepths, profileRows, shotFigures } from "./hdd";
import { orderShots } from "./as-graph";
import { gpsText } from "./gps";
import { lineRoadOf } from "./line-road";
import { LineRoadPreview } from "./LineRoadPreview";
import { mdpeApi } from "./mdpe.api";
import { MdpeLineDialog } from "./MdpeLineDialog";
import { MoveMdpeLineDialog } from "./MoveMdpeLineDialog";
import { useCreateHddShots, useDeleteHddShot, useDeleteMdpeLine, useMdpeLine, useSaveMdpeLine } from "./useMdpe";
import type { HddShot, MdpeLineWithShots, ParsedHddShot } from "./types";

const paperDate = (value: string | null) => {
  if (!value) return "";
  const [year, month, day] = value.slice(0, 10).split("-");
  return year && month && day ? `${day}.${month}.${year}` : value;
};

/** A pit's GPS as "26.139600, 91.794200", or a dash when not typed. */
const latLong = (lat: string | number | null | undefined, lng: string | number | null | undefined) =>
  lat != null && lng != null && lat !== "" && lng !== "" && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) ? `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}` : "—";

/** `/projects/[id]/mdpe/[lineId]`: a line's details and its HDD shots. */
export function MdpeLinePage({ projectId, lineId }: { projectId: string; lineId: string }) {
  const { data: line, isLoading, isError } = useMdpeLine(lineId);
  const { data: project } = useProjectQuery(projectId);
  useBreadcrumbLabel(projectId, project?.name);
  useBreadcrumbLabel(lineId, line?.name);

  if (isLoading) return <PageLoading />;
  if (isError || !line) return <p className="p-4 text-sm text-destructive">Unable to load this MDPE line.</p>;
  return <LineView line={line} projectName={project?.name} project={project} />;
}

function LineView({ line, projectName, project }: { line: MdpeLineWithShots; projectName?: string; project?: Project }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [moving, setMoving] = useState(false);
  const [deletingLine, setDeletingLine] = useState(false);
  const [deleting, setDeleting] = useState<HddShot | null>(null);
  const [adding, setAdding] = useState(false);
  /** Shots put in the export so far; null: no export running. */
  const [exported, setExported] = useState<number | null>(null);
  const [parsed, setParsed] = useState<ParsedHddShot[] | null>(null);
  const [reading, setReading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const create = useCreateHddShots(line.projectId, line.id);
  const removeShot = useDeleteHddShot(line.projectId, line.id);
  const removeLine = useDeleteMdpeLine(line.projectId);
  const nextNo = String(line.shots.reduce((max, shot) => Math.max(max, Number(shot.shotNo) || 0), 0) + 1);
  const shotHref = (shot: { id: string }) => `/projects/${line.projectId}/mdpe/${line.id}/${shot.id}`;
  const lineRoad = lineRoadOf(line);
  const roadLength = lineRoad ? Math.round(lineRoad.length) : null;
  // What the shots drill in all (where each one's last rod ends), against the road on the map.
  const drilledInAll = line.shots.reduce((sum, shot) => sum + shotFigures(profileRows(shot.rods, Number(shot.rodLengthMetres) || 3)).drillingLength, 0);
  const tooLong = roadLength != null && drilledInAll > roadLength + 0.5;
  const saveLine = useSaveMdpeLine(line.projectId);
  // Only on the button: the total and HDD lengths are never changed by themselves.
  const takeRoadLength = () => {
    if (roadLength != null) saveLine.mutate({ id: line.id, name: line.name, totalLengthMetres: roadLength });
  };
  /** A new shot's entry pit: the shot before it's exit pit; the first shot: the line's start. */
  const entryFor = (shotNo: string) => {
    const before = orderShots(line.shots).filter((shot) => (Number(shot.shotNo) || 0) < (Number(shotNo) || 0)).at(-1);
    if (before) return before.exitLat != null && before.exitLng != null && String(before.exitLat) !== "" ? { lat: Number(before.exitLat), lng: Number(before.exitLng) } : null;
    return line.graph?.gps?.start ?? null;
  };

  const readWorkbook = async (file: File) => {
    setReading(true);
    try {
      setParsed(await mdpeApi.importWorkbook(file));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't read the workbook");
    } finally {
      setReading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const exportShots = async () => {
    setExported(0);
    try {
      await exportLineShots(line, project, setExported);
      toast.success(`${line.shots.length} shot ${line.shots.length === 1 ? "PDF" : "PDFs"} downloaded`);
      const blank = line.shots.filter((shot) => missingDepths(shot.rods));
      if (blank.length) toast.warning(`Depth is missing on some rods of shot ${blank.map((shot) => shot.shotNo).join(", ")}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't export the shots");
    } finally {
      setExported(null);
    }
  };

  const details = [
    ["Pipe size", line.pipeSize ? `${line.pipeSize} mm` : ""],
    ["Area", line.area],
    ["Total length", line.totalLengthMetres ? `${Number(line.totalLengthMetres)} m` : ""],
    ["HDD length", line.hddLengthMetres ? `${Number(line.hddLengthMetres)} m` : ""],
    ["LOA no. (project)", projectLoa(project, line)],
  ] as const;

  return (
    <div className="space-y-4">
      <PageHeader
        title={line.name}
        eyebrow={[projectName, "MDPE line"].filter(Boolean).join(" · ")}
        backHref={`/mdpe?project=${line.projectId}`}
        actions={
          <>
            <Button type="button" onClick={() => router.push(`/projects/${line.projectId}/mdpe/${line.id}/as-graph`)}>
              <PathIcon /> AS GRAPH
            </Button>
            <Button type="button" variant="outline" onClick={() => setEditing(true)}>
              <NotePencilIcon /> Edit line
            </Button>
            <Button type="button" variant="outline" onClick={() => setMoving(true)}>
              <ArrowsLeftRightIcon /> Move
            </Button>
            <Button type="button" variant="outline" className="text-destructive" onClick={() => setDeletingLine(true)}>
              <TrashIcon /> Delete
            </Button>
          </>
        }
      />

      <SectionCard title="Line">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="font-semibold">{value || "—"}</dd>
            </div>
          ))}
        </dl>
        {lineRoad ? (
          <div className="mt-4 space-y-2">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span>
                Road on map: <b>{roadLength} m</b>
              </span>
              {Number(line.totalLengthMetres) !== roadLength ? (
                <Button type="button" size="sm" variant="outline" disabled={saveLine.isPending} onClick={takeRoadLength}>
                  Use this length
                </Button>
              ) : null}
            </div>
            {tooLong ? (
              <p className="text-sm font-medium text-warning-foreground">
                {`The shots drill ${metres(drilledInAll, 0)} m in all, more than the road on the map (${roadLength} m). Check the shots' lengths or the line's GPS.`}
              </p>
            ) : null}
            <LineRoadPreview road={lineRoad} shots={line.shots} />
          </div>
        ) : null}
      </SectionCard>

      <SectionCard
        title="HDD shots"
        action={
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" disabled={!line.shots.length || !project || exported != null} onClick={() => void exportShots()}>
              <DownloadSimpleIcon /> {exported == null ? "Export all PDFs" : `Exporting ${exported} of ${line.shots.length}...`}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={reading || create.isPending} onClick={() => fileInput.current?.click()}>
              <FileArrowUpIcon /> {reading ? "Reading..." : "Import HDD workbook"}
            </Button>
            <Button type="button" size="sm" onClick={() => setAdding(true)}>
              <PlusIcon /> Add shot
            </Button>
            <input ref={fileInput} type="file" accept=".xlsx" className="hidden" onChange={(event) => event.target.files?.[0] && void readWorkbook(event.target.files[0])} />
          </div>
        }
      >
        {line.shots.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No shots yet. Add one, or import the drill path workbook (one sheet per shot).
          </p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Shot</th>
                  <th className="px-3 py-2 text-left font-medium">Date</th>
                  <th className="px-3 py-2 text-left font-medium">Size</th>
                  <th className="px-3 py-2 text-right font-medium">Rods</th>
                  <th className="px-3 py-2 text-right font-medium">Drilled</th>
                  <th className="px-3 py-2 text-right font-medium">Max depth</th>
                  <th className="px-3 py-2 text-left font-medium">Entry pit (lat, long)</th>
                  <th className="px-3 py-2 text-left font-medium">Exit pit (lat, long)</th>
                  <th className="w-28" />
                </tr>
              </thead>
              <tbody>
                {line.shots.map((shot) => {
                  const figures = shotFigures(profileRows(shot.rods, Number(shot.rodLengthMetres) || 3));
                  return (
                    <tr key={shot.id} className="border-t border-border hover:bg-muted/40">
                      <td className="px-3 py-2 font-semibold">
                        <Link href={shotHref(shot)} className="hover:underline">
                          {shot.shotNo}
                        </Link>
                      </td>
                      <td className="px-3 py-2">{paperDate(shot.date) || "—"}</td>
                      <td className="px-3 py-2">{shot.pipeSize || line.pipeSize ? `${shot.pipeSize || line.pipeSize} mm` : "—"}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{shot.rods.length}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{metres(figures.drillingLength)} m</td>
                      <td className="px-3 py-2 text-right tabular-nums">{figures.maxDepth == null ? "—" : `${metres(figures.maxDepth)} m`}</td>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{latLong(shot.entryLat, shot.entryLng)}</td>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{latLong(shot.exitLat, shot.exitLng)}</td>
                      <td className="px-3 py-2 text-right">
                        <Button type="button" size="sm" variant="outline" onClick={() => router.push(shotHref(shot))}>
                          Open
                        </Button>
                        <Button type="button" size="icon-sm" variant="ghost" aria-label={`Delete shot ${shot.shotNo}`} onClick={() => setDeleting(shot)}>
                          <TrashIcon />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <MdpeLineDialog projectId={line.projectId} line={line} open={editing} onOpenChange={setEditing} />
      <MoveMdpeLineDialog
        line={line}
        shotCount={line.shots.length}
        open={moving}
        onOpenChange={setMoving}
        onMoved={(moved) => router.replace(`/projects/${moved.projectId}/mdpe/${moved.id}`)}
      />
      <AddShotDialog
        open={adding}
        onOpenChange={setAdding}
        defaultNo={nextNo}
        pending={create.isPending}
        onAdd={async (shotNo) => {
          const entry = entryFor(shotNo);
          const [shot] = await create.mutateAsync([
            entry
              ? { shotNo, pipeSize: line.pipeSize ?? "", entryLat: Number(gpsText(entry.lat)), entryLng: Number(gpsText(entry.lng)), plan: { landmarks: [], gpsFromLine: { entry: true } } }
              : { shotNo, pipeSize: line.pipeSize ?? "" },
          ]);
          setAdding(false);
          router.push(shotHref(shot));
        }}
      />
      <ImportDialog
        shots={parsed}
        line={line}
        pending={create.isPending}
        onClose={() => setParsed(null)}
        onImport={async (picked) => {
          await create.mutateAsync(
            picked.map((shot, index) => ({
              shotNo: shot.shotNo && shot.shotNo !== "00" ? shot.shotNo : String(Number(nextNo) + index),
              date: shot.date,
              pipeSize: shot.pipeSize,
              entryLat: shot.entryLat,
              entryLng: shot.entryLng,
              exitLat: shot.exitLat,
              exitLng: shot.exitLng,
              rods: shot.rods,
              params: { ...(shot.hddLengthMetres ? { drillingLength: shot.hddLengthMetres } : {}), ...(shot.machineName ? { machineName: shot.machineName } : {}) },
              plan: {
                roadName: shot.roadName || shot.location || undefined,
                landmarks: shot.landmarks ?? [],
                ...(shot.crossAtMetres != null ? { crossAtMetres: shot.crossAtMetres } : {}),
              },
              // PBG-format sheets print as the PBG sheet; the other layout as the A3 bore plan.
              sheet: shot.reportNo ? { format: "pbg", reportNo: shot.reportNo } : { format: "bore_plan" },
            })),
          );
          setParsed(null);
        }}
      />
      <DeleteConfirmDialog
        description={UNDOABLE_DELETE_NOTE}
        itemName={deleting ? `shot ${deleting.shotNo}` : "shot"}
        isOpen={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        isConfirming={removeShot.isPending}
        onConfirm={() => deleting && removeShot.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
      <DeleteConfirmDialog
        itemName={line.name}
        description={`This deletes the line and its ${line.shots.length} HDD shots. ${UNDOABLE_DELETE_NOTE}`}
        isOpen={deletingLine}
        onOpenChange={setDeletingLine}
        isConfirming={removeLine.isPending}
        onConfirm={() => removeLine.mutate(line.id, { onSuccess: () => router.push(`/mdpe?project=${line.projectId}`) })}
      />
    </div>
  );
}

function AddShotDialog({
  open,
  onOpenChange,
  defaultNo,
  pending,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultNo: string;
  pending: boolean;
  onAdd: (shotNo: string) => Promise<void>;
}) {
  const [shotNo, setShotNo] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Add HDD shot</DialogTitle>
        </DialogHeader>
        <FormField label="Shot no.">
          <Input autoFocus value={shotNo} placeholder={defaultNo} onChange={(event) => setShotNo(event.target.value)} />
        </FormField>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={pending} onClick={() => void onAdd(shotNo.trim() || defaultNo).catch(() => undefined)}>
            {pending ? "Adding..." : "Add and open"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The shots read from a workbook: tick the ones to add to this line. */
function ImportDialog({
  shots,
  line,
  pending,
  onClose,
  onImport,
}: {
  shots: ParsedHddShot[] | null;
  line: MdpeLineWithShots;
  pending: boolean;
  onClose: () => void;
  onImport: (picked: ParsedHddShot[]) => Promise<void>;
}) {
  return (
    <Dialog open={Boolean(shots)} onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-xl">{shots ? <ImportList key={shots.length} shots={shots} line={line} pending={pending} onClose={onClose} onImport={onImport} /> : null}</DialogContent>
    </Dialog>
  );
}

function ImportList({
  shots,
  line,
  pending,
  onClose,
  onImport,
}: {
  shots: ParsedHddShot[];
  line: MdpeLineWithShots;
  pending: boolean;
  onClose: () => void;
  onImport: (picked: ParsedHddShot[]) => Promise<void>;
}) {
  // Shots of another size than the line, older copies and copied rods are left unticked.
  const [picked, setPicked] = useState(
    () => new Set(shots.map((shot, index) => ((!line.pipeSize || !shot.pipeSize || shot.pipeSize === line.pipeSize) && !shot.warnings?.length ? index : -1)).filter((index) => index >= 0)),
  );
  const toggle = (index: number) =>
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  return (
    <>
      <DialogHeader>
        <DialogTitle>Import HDD shots</DialogTitle>
        <DialogDescription>
          {shots.length} shots found. Tick the ones that belong to {line.name}; each becomes a shot with its rods.
        </DialogDescription>
      </DialogHeader>
      <div className="max-h-[55vh] divide-y divide-border overflow-y-auto rounded-lg border border-border">
        {shots.map((shot, index) => (
          <label key={index} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted/50">
            <Checkbox checked={picked.has(index)} onCheckedChange={() => toggle(index)} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {shot.sheetNames.join(" + ")}
                {shot.reportNo ? <span className="ml-2 font-normal text-muted-foreground">{shot.reportNo}</span> : null}
              </span>
              <span className="block truncate text-xs text-muted-foreground">{[paperDate(shot.date), shot.pipeSize && `${shot.pipeSize} mm`, shot.roadName || shot.location].filter(Boolean).join(" · ")}</span>
              {shot.warnings?.map((warning) => (
                <span key={warning} className="block truncate text-xs text-amber-700" title={warning}>
                  {warning}
                </span>
              ))}
              {shot.notes?.map((note) => (
                <span key={note} className="block truncate text-xs text-muted-foreground" title={note}>
                  {note}
                </span>
              ))}
            </span>
            <span className="text-right text-xs tabular-nums text-muted-foreground">
              {shot.rods.length} rods · {metres(shot.rods.at(-1)?.distance ?? 0, 0)} m
              {shot.landmarks?.length ? <span className="block">{shot.landmarks.length} landmarks</span> : null}
            </span>
          </label>
        ))}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" disabled={!picked.size || pending} onClick={() => void onImport(shots.filter((_, index) => picked.has(index))).catch(() => undefined)}>
          {pending ? "Adding..." : `Add ${picked.size} shots`}
        </Button>
      </DialogFooter>
    </>
  );
}


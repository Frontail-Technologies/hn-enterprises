"use client";

import { useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { DotsSixVerticalIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { IsoSelect } from "./IsoSelect";
import { ItemPicker } from "./ItemPicker";
import { ToolMark } from "./ToolMark";
import {
  DIRECTIONS,
  PIPE_SIZES,
  itemName,
  itemLabel,
  pipeColor,
  type IsometricDirection,
  type IsometricPipeSize,
  type IsometricStep,
} from "./isometric";

/** One step of the route: drag it by the handle, click it to select it on the grid too. */
export function IsometricStepRow({
  step,
  index,
  selected,
  reversed = false,
  rowRef,
  onSelect,
  onHover,
  onUpdate,
  onRemove,
  branchOptions = [],
  pipeSize,
}: {
  /** Item rows: the size of the pipe it sits on (the picker shows that size first). */
  pipeSize?: IsometricPipeSize;
  step: IsometricStep;
  /** Branch rows: the points it can start from. */
  branchOptions?: { value: string; label: string }[];
  index: number;
  selected: boolean;
  /** Runs straight back over the pipe before it: shown in red. */
  reversed?: boolean;
  rowRef: (element: HTMLDivElement | null) => void;
  onSelect: () => void;
  onHover: (hovered: boolean) => void;
  onUpdate: (patch: Partial<IsometricStep>) => void;
  onRemove: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: step.id });

  return (
    <div
      ref={(element) => {
        setNodeRef(element);
        rowRef(element);
      }}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      title={reversed ? "This pipe runs back over the one before it - change its direction" : undefined}
      onClick={onSelect}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className={cn(
        "group flex items-center gap-1.5 rounded-lg border bg-background py-1.5 pr-1.5 pl-1",
        selected ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "border-border hover:border-primary/40",
        reversed && "border-destructive bg-destructive/5",
        isDragging && "relative z-10 opacity-80 shadow-floating",
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        aria-label={`Drag step ${index + 1} to move it`}
        title="Drag to move"
        className="flex h-8 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <DotsSixVerticalIcon size={16} />
      </button>
      <span className="w-4 text-right text-xs tabular-nums text-muted-foreground">{index + 1}</span>

      {step.kind === "pipe" ? (
        <>
          <span className="h-6 w-1 shrink-0 rounded-full" style={{ backgroundColor: pipeColor(step.size) }} />
          <IsoSelect<IsometricDirection>
            ariaLabel="Direction"
            className="w-[104px] shrink-0"
            value={step.dir}
            options={DIRECTIONS.map((dir) => ({ value: dir.value, label: `${dir.arrow} ${dir.label}` }))}
            onChange={(dir) => onUpdate({ dir })}
          />
          <div className="relative w-[84px] shrink-0">
            <Input
              aria-label="Length in metres"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              className="h-8 [appearance:textfield] pr-6 pl-2 tabular-nums [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              value={String(step.length)}
              onChange={(event) => onUpdate({ length: Number(event.target.value) })}
            />
            <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-muted-foreground">m</span>
          </div>
          <IsoSelect<IsometricPipeSize>
            ariaLabel="Pipe size"
            className="w-[78px] shrink-0"
            value={step.size}
            options={PIPE_SIZES.map((size) => ({ value: size.value, label: size.label }))}
            onChange={(size) => onUpdate({ size })}
          />
        </>
      ) : step.kind === "branch" ? (
        <>
          <span className="h-6 w-1 shrink-0 rounded-full bg-amber-500" />
          <span className="w-[104px] shrink-0 truncate text-sm font-semibold" title="A tee: the steps below start from this point">
            Branch (tee)
          </span>
          <IsoSelect<string>
            ariaLabel="Branch starts from"
            className="min-w-0 flex-1"
            value={step.from || "start"}
            options={branchOptions}
            onChange={(value) => onUpdate({ from: value === "start" ? null : value })}
          />
        </>
      ) : (
        <>
          <span className="h-6 w-1 shrink-0 rounded-full bg-primary/60" />
          <div className="relative min-w-0 flex-1">
            <button
              type="button"
              title="Change the material"
              className="flex h-8 w-full min-w-0 items-center gap-1.5 rounded-md border border-input px-2 text-left text-sm hover:border-primary/50"
              onClick={(event) => {
                event.stopPropagation();
                setPicking(true);
              }}
            >
              <ToolMark kind={step.kind} code={step.variant} size={16} />
              <span className="min-w-0 flex-1 truncate font-semibold">{itemName(step, pipeSize)}</span>
            </button>
            {picking ? (
              <ItemPicker
                className="absolute top-full left-0 mt-1"
                size={pipeSize}
                onClose={() => setPicking(false)}
                onPick={(item) => {
                  onUpdate({ kind: item.kind, variant: item.code } as Partial<IsometricStep>);
                  setPicking(false);
                }}
              />
            ) : null}
          </div>
          {step.kind === "meter" || step.kind === "regulator" ? (
            <Input
              aria-label={`${itemLabel(step.kind)} number`}
              className="h-8 w-[110px] shrink-0 px-2"
              placeholder={step.kind === "meter" ? "Meter no." : "R. no."}
              value={step.label ?? ""}
              onChange={(event) => onUpdate({ label: event.target.value })}
            />
          ) : null}
        </>
      )}

      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={`Remove step ${index + 1}`}
        className={cn("ml-auto shrink-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100", selected && "opacity-100")}
        onClick={(event) => {
          event.stopPropagation();
          onRemove();
        }}
      >
        <XIcon />
      </Button>
    </div>
  );
}

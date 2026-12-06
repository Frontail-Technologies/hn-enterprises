"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type Modifier } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { PlusIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import {
  DIRECTIONS,
  ITEMS,
  branchPointOptions,
  type IsometricDirection,
  type IsometricDrawing,
  reversedPipes,
  type IsometricItem,
  type IsometricStep,
} from "./isometric";
import { IsometricStepRow } from "./IsometricStepRow";
import { IsoSelect } from "./IsoSelect";

/** Rows only move up and down. */
const restrictToVerticalAxis: Modifier = ({ transform }) => ({ ...transform, x: 0 });


/** The route as steps (left panel of the drawing page); the page draws the sheet from `draft`. */
export function IsometricStepsPanel({
  draft,
  setDraft,
  selectedId,
  onSelect,
  onAddPipe,
  onAddItem,
  onAddBranch,
  onHover,
  footer,
}: {
  draft: IsometricDrawing;
  setDraft: (update: (current: IsometricDrawing) => IsometricDrawing) => void;
  selectedId: string | null;
  onSelect: (stepId: string | null) => void;
  /** Both insert after the selected step, or at the end. */
  onAddPipe: (dir: IsometricDirection) => void;
  onAddItem: (kind: IsometricItem) => void;
  /** A tee at the end of the selected step (or the start); the next pipes go from there. */
  onAddBranch: () => void;
  /** The step under the mouse, lit up on the grid as well. */
  onHover: (stepId: string | null) => void;
  /** Under the steps (the material counted from the drawing). */
  footer?: ReactNode;
}) {
  const rows = useRef(new Map<string, HTMLDivElement>());
  const [itemToAdd, setItemToAdd] = useState<IsometricItem>("valve");
  useEffect(() => {
    if (selectedId) rows.current.get(selectedId)?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);
  const steps = draft.steps;
  const reversed = reversedPipes(steps);
  const setSteps = (next: IsometricStep[]) => setDraft((current) => ({ ...current, steps: next }));

  const update = (id: string, patch: Partial<IsometricStep>) =>
    setSteps(steps.map((step) => (step.id === id ? ({ ...step, ...patch } as IsometricStep) : step)));
  const remove = (id: string) => {
    setSteps(steps.filter((step) => step.id !== id));
    if (id === selectedId) onSelect(null);
  };
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = steps.findIndex((step) => step.id === active.id);
    const to = steps.findIndex((step) => step.id === over.id);
    if (from >= 0 && to >= 0) setSteps(arrayMove(steps, from, to));
  };


  return (
          <div className="h-full overflow-y-auto">
            <div className="sticky top-0 z-10 space-y-3 border-b border-border bg-card p-4">
              <div>
                <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Add pipe</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {DIRECTIONS.map((dir) => (
                    <Button key={dir.value} type="button" variant="outline" size="sm" onClick={() => onAddPipe(dir.value)}>
                      <span className="text-base leading-none">{dir.arrow}</span> {dir.label}
                    </Button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Add item at this point</p>
                <div className="flex gap-1.5">
                  <IsoSelect<IsometricItem>
                    ariaLabel="Item to add"
                    className="min-w-0 flex-1"
                    value={itemToAdd}
                    options={ITEMS.map((item) => ({ value: item.value, label: item.label }))}
                    onChange={setItemToAdd}
                  />
                  <Button type="button" size="sm" className="h-8" onClick={() => onAddItem(itemToAdd)}>
                    <PlusIcon /> Add
                  </Button>
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Second line (tee)</p>
                <Button type="button" variant="outline" size="sm" className="w-full" onClick={onAddBranch}>
                  <PlusIcon /> Branch from {selectedId ? "the selected step" : "the start point"}
                </Button>
              </div>
            </div>
            <div className="space-y-1.5 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                <span className="size-2.5 rounded-full bg-foreground" /> Start (service point)
              </div>
              {steps.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                  No steps yet. Add the first pipe run below.
                </p>
              ) : null}
              <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={handleDragEnd}>
                <SortableContext items={steps.map((step) => step.id)} strategy={verticalListSortingStrategy}>
                  {steps.map((step, index) => (
                    <IsometricStepRow
                      key={step.id}
                      step={step}
                      index={index}
                      selected={step.id === selectedId}
                      reversed={reversed.has(step.id)}
                      rowRef={(element) => {
                        if (element) rows.current.set(step.id, element);
                        else rows.current.delete(step.id);
                      }}
                      onSelect={() => onSelect(step.id)}
                      onHover={(hovered) => onHover(hovered ? step.id : null)}
                      onUpdate={(patch) => update(step.id, patch)}
                      onRemove={() => remove(step.id)}
                      branchOptions={step.kind === "branch" ? branchPointOptions(steps, index) : undefined}
                    />
                  ))}
                </SortableContext>
              </DndContext>
              {footer}
            </div>
          </div>
  );
}

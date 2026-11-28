/** Planning tasks in work order, with readable names (laying is in metres). */
export const PROJECT_TASKS: { id: string; label: string; unit?: string }[] = [
  { id: "survey", label: "Survey" },
  { id: "gi", label: "GI" },
  { id: "gc", label: "GC" },
  { id: "laying", label: "Laying", unit: "m" },
  { id: "valve", label: "Valve chamber" },
  { id: "pre", label: "Pre-commissioning" },
  { id: "conversion", label: "Conversion" },
  { id: "jmr", label: "JMR" },
  { id: "testing", label: "Flushing / testing" },
  { id: "route", label: "Route / pole marker" },
  { id: "commissioning", label: "Commissioning" },
];

const TASK_BY_ID = new Map(PROJECT_TASKS.map((task) => [task.id, task]));

export function taskLabel(id: string) {
  return TASK_BY_ID.get(id)?.label ?? id;
}

export function taskUnit(id: string) {
  return TASK_BY_ID.get(id)?.unit;
}

const withUnit = (id: string, qty: string) => {
  const unit = taskUnit(id);
  return unit ? `${qty} ${unit}` : qty;
};

/** "GI 12 · Laying 80 m · Conversion 5" from a plan's tasks. */
export function planSummary(tasks: { id: string; qty?: string }[]) {
  return tasks
    .filter((task) => task.qty)
    .map((task) => `${taskLabel(task.id)} ${withUnit(task.id, task.qty ?? "")}`)
    .join(" · ");
}

/** "GI 8/12 · Laying 60/80 m" (done / planned) from a DPR's tasks. */
export function dprSummary(tasks: { id: string; plannedQty?: string; doneQty?: string }[]) {
  return tasks
    .filter((task) => task.plannedQty || task.doneQty)
    .map((task) => `${taskLabel(task.id)} ${withUnit(task.id, `${task.doneQty || 0}/${task.plannedQty || 0}`)}`)
    .join(" · ");
}

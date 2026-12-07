"use client";

import { useRef, useState } from "react";

type History<T> = { past: T[]; future: T[]; at: number };

/**
 * An editor's draft with undo / redo. Every change can be undone; quick changes in a row
 * (typing, within 700 ms) count as one. Up to 100 steps back.
 */
export function useDraftHistory<T>(initial: () => T) {
  const [draft, setDraftState] = useState<T>(initial);
  const history = useRef<History<T>>({ past: [], future: [], at: 0 });
  const [canStep, setCanStep] = useState({ undo: false, redo: false });
  const sync = () => setCanStep({ undo: history.current.past.length > 0, redo: history.current.future.length > 0 });

  const setDraft = (update: (current: T) => T) => {
    const next = update(draft);
    if (next === draft) return;
    const now = Date.now();
    if (now - history.current.at > 700) history.current.past = [...history.current.past.slice(-99), draft];
    history.current.at = now;
    history.current.future = [];
    setDraftState(next);
    sync();
  };

  /** Returns false when there was nothing to undo. */
  const undo = () => {
    const previous = history.current.past.at(-1);
    if (previous === undefined) return false;
    history.current.past = history.current.past.slice(0, -1);
    history.current.future = [draft, ...history.current.future];
    history.current.at = 0;
    setDraftState(previous);
    sync();
    return true;
  };

  const redo = () => {
    const next = history.current.future[0];
    if (next === undefined) return false;
    history.current.future = history.current.future.slice(1);
    history.current.past = [...history.current.past, draft];
    history.current.at = 0;
    setDraftState(next);
    sync();
    return true;
  };

  /** Back to `value` with the history cleared (cancel / after a reload). */
  const reset = (value: T) => {
    setDraftState(value);
    history.current = { past: [], future: [], at: 0 };
    sync();
  };

  return { draft, setDraft, undo, redo, reset, canUndo: canStep.undo, canRedo: canStep.redo };
}

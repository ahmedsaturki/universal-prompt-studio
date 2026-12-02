/**
 * useUndoRedo — a small, framework-agnostic history stack.
 *
 * Snapshots are committed per "commit" (a typing burst), not per keystroke:
 * `set` updates the live value immediately but only pushes a history entry
 * after a short idle window, so a burst of keystrokes becomes one undo step.
 * Call `commit()` to force an immediate snapshot (e.g. on blur).
 */

import { useCallback, useRef, useState } from "react";

export interface UndoRedoControls<T> {
  value: T;
  set: (next: T) => void;
  commit: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  reset: (initial: T) => void;
}

const COMMIT_DELAY_MS = 600;

export function useUndoRedo<T>(initial: T, limit = 50): UndoRedoControls<T> {
  const [value, setValue] = useState<T>(initial);
  const historyRef = useRef<T[]>([initial]);
  const indexRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<T | null>(null);
  const [tick, setTick] = useState(0);

  const pushHistory = useCallback(
    (v: T) => {
      const history = historyRef.current;
      const idx = indexRef.current;
      const trimmed = history.slice(0, idx + 1);
      // Avoid duplicate consecutive snapshots.
      if (trimmed.length > 0 && Object.is(trimmed[trimmed.length - 1], v)) {
        pendingRef.current = null;
        return;
      }
      trimmed.push(v);
      if (trimmed.length > limit) trimmed.shift();
      historyRef.current = trimmed;
      indexRef.current = trimmed.length - 1;
      pendingRef.current = null;
      setTick((t) => t + 1);
    },
    [limit],
  );

  const scheduleCommit = useCallback(
    (v: T) => {
      pendingRef.current = v;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        if (pendingRef.current !== null) pushHistory(pendingRef.current);
      }, COMMIT_DELAY_MS);
    },
    [pushHistory],
  );

  const set = useCallback(
    (next: T) => {
      setValue(next);
      scheduleCommit(next);
    },
    [scheduleCommit],
  );

  const commit = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const v = pendingRef.current;
    if (v !== null) pushHistory(v);
  }, [pushHistory]);

  const undo = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    // Commit any pending first so undo doesn't lose it.
    if (pendingRef.current !== null) pushHistory(pendingRef.current);
    if (indexRef.current <= 0) return;
    indexRef.current -= 1;
    setValue(historyRef.current[indexRef.current]);
    setTick((t) => t + 1);
  }, [pushHistory]);

  const redo = useCallback(() => {
    if (indexRef.current >= historyRef.current.length - 1) return;
    indexRef.current += 1;
    setValue(historyRef.current[indexRef.current]);
    setTick((t) => t + 1);
  }, []);

  const reset = useCallback((initialValue: T) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    pendingRef.current = null;
    historyRef.current = [initialValue];
    indexRef.current = 0;
    setValue(initialValue);
    setTick((t) => t + 1);
  }, []);

  // canUndo/canRedo read indexRef during render; tick forces re-render.
  void tick;

  return {
    value,
    set,
    commit,
    undo,
    redo,
    canUndo: indexRef.current > 0 || pendingRef.current !== null,
    canRedo: indexRef.current < historyRef.current.length - 1,
    reset,
  };
}

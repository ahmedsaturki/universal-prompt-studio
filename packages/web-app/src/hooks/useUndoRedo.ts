/**
 * useUndoRedo — a small, framework-agnostic history stack.
 *
 * Stores snapshots of a value and exposes undo/redo/canUndo/canRedo.
 * The caller decides what a "snapshot" is (e.g. a prompt string, an IR).
 */

import { useCallback, useRef, useState } from "react";

export interface UndoRedoControls<T> {
  value: T;
  set: (next: T) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  reset: (initial: T) => void;
}

export function useUndoRedo<T>(initial: T, limit = 50): UndoRedoControls<T> {
  const [value, setValue] = useState<T>(initial);
  const historyRef = useRef<T[]>([initial]);
  const indexRef = useRef<number>(0);
  const [tick, setTick] = useState(0);

  const set = useCallback(
    (next: T) => {
      const history = historyRef.current;
      const idx = indexRef.current;
      // Drop any redo branch when a new value is pushed.
      const trimmed = history.slice(0, idx + 1);
      trimmed.push(next);
      if (trimmed.length > limit) {
        trimmed.shift();
      }
      historyRef.current = trimmed;
      indexRef.current = trimmed.length - 1;
      setValue(next);
      setTick((t) => t + 1);
    },
    [limit],
  );

  const undo = useCallback(() => {
    if (indexRef.current <= 0) return;
    indexRef.current -= 1;
    setValue(historyRef.current[indexRef.current]);
    setTick((t) => t + 1);
  }, []);

  const redo = useCallback(() => {
    if (indexRef.current >= historyRef.current.length - 1) return;
    indexRef.current += 1;
    setValue(historyRef.current[indexRef.current]);
    setTick((t) => t + 1);
  }, []);

  const reset = useCallback((initialValue: T) => {
    historyRef.current = [initialValue];
    indexRef.current = 0;
    setValue(initialValue);
    setTick((t) => t + 1);
  }, []);

  return {
    value,
    set,
    undo,
    redo,
    canUndo: indexRef.current > 0,
    canRedo: indexRef.current < historyRef.current.length - 1,
    reset,
  };
}

/**
 * Keyboard Shortcuts Hook - Phase 9.2
 *
 * Provides global keyboard shortcut handling for the web application.
 * Uses event listeners on window and cleans up on unmount.
 * Supports modifier key combinations (Cmd, Ctrl, Shift, Alt).
 */

import { useEffect } from "react";

type HotkeyCallback = () => void;
type KeyCombo = `[${string}]`;

/**
 * Supported key names (lowercase, as they appear in KeyboardEvent.key)
 */
type KeyName =
  | "enter"
  | "escape"
  | "space"
  | "backspace"
  | "delete"
  | "tab"
  | "arrowup"
  | "arrowdown"
  | "arrowleft"
  | "arrowright"
  | "meta" // Cmd on macOS, Win key on Windows
  | "control" // Ctrl on Windows, Ctrl on macOS (but see meta for Cmd)
  | "shift"
  | "alt"
  | "f1"
  | "f2"
  | "f3"
  | "f4"
  | "f5"
  | "f6"
  | "f7"
  | "f8"
  | "f9"
  | "f10"
  | "f11"
  | "f12"
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "a"
  | "b"
  | "c"
  | "d"
  | "e"
  | "f"
  | "g"
  | "h"
  | "i"
  | "j"
  | "k"
  | "l"
  | "m"
  | "n"
  | "o"
  | "p"
  | "q"
  | "r"
  | "s"
  | "t"
  | "u"
  | "v"
  | "w"
  | "x"
  | "y"
  | "z";

/**
 * Callback registration options
 */
interface UseHotkeyOptions {
  /** Prevent default action when hotkey is triggered */
  preventDefault?: boolean;
  /** Allow triggering even if element has focus */
  allowInInputs?: boolean; // Allow even when user is typing in an input/textarea
}

/**
 * Register a global keyboard hotkey combination
 * @param keys String like 'mod+k', 'ctrl+s', 'cmd+shift+p'
 * @param callback Function to execute when hotkey is pressed
 * @param options Configuration options
 * @returns Cleanup function to remove the listener
 */
export function useHotkey(
  keys: string,
  callback: HotkeyCallback,
  options: UseHotkeyOptions = {},
): () => void {
  const { preventDefault = true, allowInInputs = false } = options;
  const callbackRef = callback;

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      // If not allowing input focus, check if focused element is an input/textarea
      if (!allowInInputs) {
        const focused = document.activeElement as HTMLElement;
        if (focused.tagName === "TEXTAREA" || focused.tagName === "INPUT") {
          return;
        }
      }

      // Check if the key combination matches
      const key = event.key.toLowerCase();
      const modifierKeys = ["meta", "control", "shift", "alt"];

      // Build the key combo from the event
      const pressedModifiers = modifierKeys.filter((k) => {
        switch (k) {
          case "meta":
            return event.metaKey;
          case "control":
            return event.ctrlKey;
          case "shift":
            return event.shiftKey;
          case "alt":
            return event.altKey;
          default:
            return false;
        }
      });
      const pressedKey = key;

      // Normalize the keys string for comparison
      // Expected format: 'mod+k' or 'ctrl+s' or 'cmd+shift+p'
      const normalizedHotkey = keys.toLowerCase();

      // Parse the expected modifiers and key
      const expectedParts = normalizedHotkey.split("+");
      const expectedModifiers = expectedParts.filter((p) =>
        modifierKeys.includes(p),
      );
      const expectedKey =
        expectedParts.find((p) => !modifierKeys.includes(p)) || "";

      // Check if all expected modifiers are pressed
      const modifiersMatch = expectedModifiers.every((mod) =>
        pressedModifiers.includes(mod),
      );

      // Check if the key matches
      const keyMatch =
        expectedKey === "" || pressedKey === expectedKey.toLowerCase();

      if (modifiersMatch && keyMatch) {
        event.preventDefault();
        callbackRef();
      }
    };

    window.addEventListener("keydown", handler);

    return () => {
      window.removeEventListener("keydown", handler);
    };
  }, [keys, preventDefault, allowInInputs, callback]);

  // Return noop cleanup - the useEffect handles cleanup
  return () => {};
}

/**
 * Hook that provides common productivity shortcuts as a group
 * @returns Object with individual shortcut functions
 */
export function useProductivityShortcuts() {
  // Focus the app (Cmd/Ctrl + K)
  useHotkey(
    "meta+k",
    () => {
      // Find a focusable element or show a notification
      const input = document.querySelector(
        'textarea, input[type="text"]',
      ) as HTMLElement;
      if (input) input.focus();
    },
    { allowInInputs: true },
  );

  // Save current prompt (Cmd/Ctrl + S)
  useHotkey(
    "meta+s",
    () => {
      // Find and click save button
      const saveBtn = document.querySelector(
        'button[type="submit"], button:has-text("Save"), button:has-text("حفظ")',
      ) as HTMLElement;
      if (saveBtn) saveBtn.click();
      else console.log("Save shortcut triggered - no save button found");
    },
    { allowInInputs: true },
  );

  // Copy selected text (Cmd/Ctrl + C)
  useHotkey(
    "meta+c",
    () => {
      console.log("Copy shortcut triggered");
    },
    { allowInInputs: true },
  );

  // Paste (Cmd/Ctrl + V)
  useHotkey(
    "meta+v",
    () => {
      console.log("Paste shortcut triggered");
    },
    { allowInInputs: true },
  );

  // Open help/shortcuts reference (Cmd/Ctrl + /)
  useHotkey(
    "meta+/",
    () => {
      alert(
        "Keyboard Shortcuts:\n• Cmd/Ctrl+K — Focus search/input\n• Cmd/Ctrl+S — Save prompt\n• Cmd/Ctrl+C — Copy\n• Cmd/Ctrl+V — Paste\n• Cmd/Ctrl+/ — Open help\n• Cmd/Ctrl+Shift+D — Decompose prompt\n• Cmd/Ctrl+Shift+R — Refine prompt",
      );
    },
    { allowInInputs: true },
  );

  // Decompose prompt (Cmd/Ctrl + Shift + D)
  useHotkey(
    "meta+shift+d",
    () => {
      const decomposeBtn = document.querySelector(
        'button:has-text("Decompose"), button:has-text("تفكيك")',
      ) as HTMLElement;
      if (decomposeBtn) decomposeBtn.click();
      else console.log("Decompose shortcut triggered - no button found");
    },
    { allowInInputs: true },
  );

  // Refine prompt (Cmd/Ctrl + Shift + R)
  useHotkey(
    "meta+shift+r",
    () => {
      const refineBtn = document.querySelector(
        'button:has-text("Refine"), button:has-text("تحسين")',
      ) as HTMLElement;
      if (refineBtn) refineBtn.click();
      else console.log("Refine shortcut triggered - no button found");
    },
    { allowInInputs: true },
  );

  return {};
}

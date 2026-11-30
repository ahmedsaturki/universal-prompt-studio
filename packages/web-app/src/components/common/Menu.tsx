/**
 * Menu Component - Dropdown menu for quick actions
 */

import React from "react";

interface MenuProps {
  /** The element that anchors the menu */
  anchorEl: HTMLElement | null;
  /** Whether the menu is open */
  open: boolean;
  /** Called when menu should close */
  onClose: () => void;
  /** Menu position relative to anchor */
  position?: "top-start" | "top-end" | "bottom-start" | "bottom-end";
  /** Additional CSS classes */
  className?: string;
  /** Menu children */
  children: React.ReactNode;
}

export const Menu: React.FC<MenuProps> = ({
  anchorEl,
  open,
  onClose,
  position = "bottom-end",
  className = "",
  children,
}) => {
  if (!open || !anchorEl) return null;

  // Close on click outside
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (anchorEl && !anchorEl.contains(event.target as Node)) {
        // Check if click is within the menu
        const menuEl = document.querySelector("[data-menu-root]");
        if (menuEl && !menuEl.contains(event.target as Node)) {
          onClose();
        }
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [anchorEl, onClose]);

  // Close on Escape
  React.useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  // Position styles
  const positionStyles: Record<string, React.CSSProperties> = {
    "top-start": {
      top: "auto",
      bottom: "100%",
      left: 0,
      right: "auto",
      marginBottom: 4,
    },
    "top-end": {
      top: "auto",
      bottom: "100%",
      left: "auto",
      right: 0,
      marginBottom: 4,
    },
    "bottom-start": {
      top: "100%",
      bottom: "auto",
      left: 0,
      right: "auto",
      marginTop: 4,
    },
    "bottom-end": {
      top: "100%",
      bottom: "auto",
      left: "auto",
      right: 0,
      marginTop: 4,
    },
  };

  return React.createElement(
    "div",
    {
      "data-menu-root": true,
      className: [
        "fixed z-50 min-w-max bg-card rounded-lg shadow-lg border border-border",
        className,
      ].join(" "),
      style: positionStyles[position],
    },
    React.createElement("div", { className: "py-1" }, children),
  );
};

export default Menu;

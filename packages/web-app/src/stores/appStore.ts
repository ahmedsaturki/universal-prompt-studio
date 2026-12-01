/**
 * Phase 6 App Store
 * Zustand store for application-wide state
 */

import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";

export type Theme = "light" | "dark" | "system";
export type Locale = "en" | "ar" | "es" | "fr" | "de";

export interface Notification {
  id: string;
  type: "info" | "success" | "warning" | "error";
  title: string;
  message: string;
  timestamp: string;
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export interface AppState {
  // Theme
  theme: Theme;
  resolvedTheme: "light" | "dark";

  // Locale
  locale: Locale;
  direction: "ltr" | "rtl";

  // Layout
  sidebarOpen: boolean;
  sidebarWidth: number;

  // Modals
  activeModal: string | null;
  modalProps: Record<string, unknown> | null;

  // Notifications
  notifications: Notification[];

  // Export
  exportDialog: {
    isOpen: boolean;
    promptId: string | null;
  };

  // Test Bench
  testBench: {
    activeTestId: string | null;
  };
}

export interface AppActions {
  // Theme actions
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;

  // Locale actions
  setLocale: (locale: Locale) => void;

  // Sidebar actions
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  setSidebarWidth: (width: number) => void;

  // Modal actions
  openModal: (modalId: string, props?: Record<string, unknown>) => void;
  closeModal: () => void;
  closeAllModals: () => void;

  // Notification actions
  addNotification: (
    notification: Omit<Notification, "id" | "timestamp">,
  ) => void;
  removeNotification: (id: string) => void;
  clearNotifications: () => void;

  // Export dialog actions
  openExportDialog: (promptId: string) => void;
  closeExportDialog: () => void;

  // Test bench actions
  setActiveTestBench: (testId: string | null) => void;
}

export const useAppStore = create<AppState & AppActions>()(
  devtools(
    persist(
      immer((set, get) => ({
        // Initial state
        theme: "light",
        resolvedTheme: "light",
        locale: "en",
        direction: "ltr",
        sidebarOpen: true,
        sidebarWidth: 250,
        activeModal: null,
        modalProps: null,
        notifications: [],
        exportDialog: {
          isOpen: false,
          promptId: null,
        },
        testBench: {
          activeTestId: null,
        },

        // =========================================================================
        // Theme Actions
        // =========================================================================

        setTheme: (theme: Theme) => {
          set({ theme });

          if (theme === "system") {
            const systemTheme = window.matchMedia(
              "(prefers-color-scheme: dark)",
            ).matches
              ? "dark"
              : "light";
            set({ resolvedTheme: systemTheme });
          } else {
            set({ resolvedTheme: theme });
          }

          // Apply class to html element
          if (typeof document !== "undefined") {
            document.documentElement.classList.remove("light", "dark");
            document.documentElement.classList.add(
              theme === "system"
                ? window.matchMedia("(prefers-color-scheme: dark)").matches
                  ? "dark"
                  : "light"
                : theme,
            );
          }
        },

        toggleTheme: () => {
          const current = get().theme;
          const themes: Theme[] = ["light", "dark", "system"];
          const currentIndex = themes.indexOf(current);
          const nextTheme = themes[(currentIndex + 1) % themes.length];
          get().setTheme(nextTheme);
        },

        // =========================================================================
        // Locale Actions
        // =========================================================================

        setLocale: (locale: Locale) => {
          set({
            locale,
            direction: locale === "ar" ? "rtl" : "ltr",
          });

          // Apply dir attribute to html element
          if (typeof document !== "undefined") {
            document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
          }
        },

        // =========================================================================
        // Sidebar Actions
        // =========================================================================

        toggleSidebar: () => {
          set((state) => ({ sidebarOpen: !state.sidebarOpen }));
        },

        setSidebarOpen: (open: boolean) => {
          set({ sidebarOpen: open });
        },

        setSidebarWidth: (width: number) => {
          set({ sidebarWidth: width });
        },

        // =========================================================================
        // Modal Actions
        // =========================================================================

        openModal: (modalId: string, props: Record<string, unknown> = {}) => {
          set({ activeModal: modalId, modalProps: props });
        },

        closeModal: () => {
          set({ activeModal: null, modalProps: null });
        },

        closeAllModals: () => {
          set({
            activeModal: null,
            modalProps: null,
            exportDialog: { isOpen: false, promptId: null },
          });
        },

        // =========================================================================
        // Notification Actions
        // =========================================================================

        addNotification: (
          notification: Omit<Notification, "id" | "timestamp">,
        ) => {
          const newNotification: Notification = {
            ...notification,
            id: `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            timestamp: new Date().toISOString(),
            duration: notification.duration ?? 5000,
          };

          set((state) => ({
            notifications: [...state.notifications, newNotification],
          }));

          // Auto-remove after duration
          if (newNotification.duration && newNotification.duration > 0) {
            setTimeout(() => {
              set((state) => ({
                notifications: state.notifications.filter(
                  (n: Notification) => n.id !== newNotification.id,
                ),
              }));
            }, newNotification.duration);
          }
        },

        removeNotification: (id: string) => {
          set((state) => ({
            notifications: state.notifications.filter(
              (n: Notification) => n.id !== id,
            ),
          }));
        },

        clearNotifications: () => {
          set({ notifications: [] });
        },

        // =========================================================================
        // Export Dialog Actions
        // =========================================================================

        openExportDialog: (promptId: string) => {
          set({ exportDialog: { isOpen: true, promptId } });
        },

        closeExportDialog: () => {
          set({ exportDialog: { isOpen: false, promptId: null } });
        },

        // =========================================================================
        // Test Bench Actions
        // =========================================================================

        setActiveTestBench: (testId: string | null) => {
          set({ testBench: { activeTestId: testId } });
        },
      })),
      {
        name: "app-storage",
        partialize: (state) => ({
          theme: state.theme,
          locale: state.locale,
          sidebarWidth: state.sidebarWidth,
        }),
      },
    ),
  ),
);

/**
 * Phase 6 Auth Store
 * Zustand store for authentication and rate limiting
 */

import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";
import type { RateLimitStatus, RateLimitWarning } from "../types/rateLimit.js";

interface User {
  id: string;
  email: string;
  name?: string;
  avatar?: string;
  createdAt: string;
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

interface RateLimitState {
  status: RateLimitStatus;
  warning: RateLimitWarning | null;
  isFetching: boolean;
}

interface AuthActions {
  // Authentication actions
  login: (credentials: { email: string; password: string }) => Promise<void>;
  logout: () => void;
  fetchUser: () => Promise<void>;
  clearError: () => void;

  // Rate limit actions
  updateRateLimit: (status: RateLimitStatus) => void;
  checkRateLimit: () => Promise<void>;
  clearRateLimitWarning: () => void;

  // Combined actions
  initializeAuth: () => Promise<void>;
}

const DEFAULT_RATE_LIMIT: RateLimitStatus = {
  remaining: 100,
  limit: 100,
  used: 0,
  resetAt: new Date(Date.now() + 60000).toISOString(),
  isLimited: false,
};

const createRateLimitWarning = (
  status: RateLimitStatus,
): RateLimitWarning | null => {
  const usagePercent = ((status.limit - status.remaining) / status.limit) * 100;

  if (status.isLimited || status.remaining === 0) {
    return {
      level: "limited",
      message: "Rate limit reached. Please wait before making more requests.",
      resetInSeconds: Math.max(
        0,
        Math.ceil((new Date(status.resetAt).getTime() - Date.now()) / 1000),
      ),
      usagePercent,
    };
  }

  if (usagePercent >= 90) {
    return {
      level: "critical",
      message: `Approaching rate limit. ${status.remaining} requests remaining.`,
      resetInSeconds: Math.max(
        0,
        Math.ceil((new Date(status.resetAt).getTime() - Date.now()) / 1000),
      ),
      usagePercent,
    };
  }

  if (usagePercent >= 70) {
    return {
      level: "warning",
      message: `High usage. ${status.remaining} requests remaining.`,
      resetInSeconds: Math.max(
        0,
        Math.ceil((new Date(status.resetAt).getTime() - Date.now()) / 1000),
      ),
      usagePercent,
    };
  }

  return null;
};

export const useAuthStore = create<AuthState & RateLimitState & AuthActions>()(
  devtools(
    persist(
      immer((set, get) => ({
        // Initial state
        user: null,
        isAuthenticated: false,
        isLoading: false,
        error: null,
        status: DEFAULT_RATE_LIMIT,
        warning: null,
        isFetching: false,

        // =========================================================================
        // Authentication Actions
        // =========================================================================

        login: async (credentials: { email: string; password: string }) => {
          set({ isLoading: true, error: null });

          try {
            // TODO: Replace with actual API call
            const response = await fetch("/api/auth/login", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(credentials),
            });

            if (!response.ok) {
              throw new Error("Login failed");
            }

            const data = await response.json();

            set({
              user: data.user,
              isAuthenticated: true,
              isLoading: false,
              error: null,
            });

            // Update rate limit from response headers
            const rateLimit = getRateLimitFromHeaders(response);
            if (rateLimit) {
              set({ status: rateLimit });
            }
          } catch (err) {
            set({
              error: err instanceof Error ? err.message : "Unknown error",
              isLoading: false,
            });
            throw err;
          }
        },

        logout: () => {
          set({
            user: null,
            isAuthenticated: false,
            error: null,
          });

          // Clear rate limit on logout
          set({ status: DEFAULT_RATE_LIMIT });
        },

        fetchUser: async () => {
          set({ isLoading: true, error: null });

          try {
            const response = await fetch("/api/auth/me", {
              headers: {
                Authorization: `Bearer ${localStorage.getItem("token")}`,
              },
            });

            if (!response.ok) {
              throw new Error("Failed to fetch user");
            }

            const data = await response.json();

            set({
              user: data.user,
              isAuthenticated: true,
              isLoading: false,
              error: null,
            });
          } catch (err) {
            set({
              error: err instanceof Error ? err.message : "Unknown error",
              isLoading: false,
              isAuthenticated: false,
            });
            throw err;
          }
        },

        clearError: () => {
          set({ error: null });
        },

        // =========================================================================
        // Rate Limit Actions
        // =========================================================================

        updateRateLimit: (status: RateLimitStatus) => {
          set({ status });

          const warning = createRateLimitWarning(status);
          set({ warning });
        },

        checkRateLimit: async () => {
          set({ isFetching: true });

          try {
            // Check a lightweight endpoint for rate limit headers
            const response = await fetch("/api/health", { method: "HEAD" });
            const rateLimit = getRateLimitFromHeaders(response);

            if (rateLimit) {
              set({ status: rateLimit });
              const warning = createRateLimitWarning(rateLimit);
              set({ warning });
            }
          } catch (err) {
            console.error("Rate limit check failed:", err);
          } finally {
            set({ isFetching: false });
          }
        },

        clearRateLimitWarning: () => {
          set({ warning: null });
        },

        // =========================================================================
        // Combined Actions
        // =========================================================================

        initializeAuth: async () => {
          const token = localStorage.getItem("token");
          if (token) {
            try {
              await get().fetchUser();
              await get().checkRateLimit();
            } catch (err) {
              // Token invalid, clear it
              localStorage.removeItem("token");
              set({ user: null, isAuthenticated: false });
            }
          }
        },
      })),
      {
        name: "auth-storage",
        partialize: (state) => ({
          user: state.user,
          isAuthenticated: state.isAuthenticated,
        }),
      },
    ),
  ),
);

/**
 * Helper function to extract rate limit from response headers
 */
function getRateLimitFromHeaders(response: Response): RateLimitStatus | null {
  const headers = response.headers;

  const limit = parseInt(
    headers.get("X-RateLimit-Limit") ||
      headers.get("x-ratelimit-limit") ||
      "100",
    10,
  );
  const remaining = parseInt(
    headers.get("X-RateLimit-Remaining") ||
      headers.get("x-ratelimit-remaining") ||
      "100",
    10,
  );
  const reset =
    headers.get("X-RateLimit-Reset") || headers.get("x-ratelimit-reset");

  if (!reset) return null;

  const resetTimestamp = parseInt(reset, 10);
  const resetAt = new Date(resetTimestamp * 1000).toISOString();

  return {
    remaining,
    limit,
    used: limit - remaining,
    resetAt,
    isLimited: remaining === 0 || remaining <= 0,
  };
}

/**
 * Hook for rate limit warning
 */
export const useRateLimitWarning = () => {
  const warning = useAuthStore((state) => state.warning);
  const updateRateLimit = useAuthStore((state) => state.updateRateLimit);
  const checkRateLimit = useAuthStore((state) => state.checkRateLimit);

  return { warning, updateRateLimit, checkRateLimit };
};

/**
 * Hook for user authentication
 */
export const useAuth = () => {
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLoading = useAuthStore((state) => state.isLoading);
  const error = useAuthStore((state) => state.error);

  return { user, isAuthenticated, isLoading, error };
};

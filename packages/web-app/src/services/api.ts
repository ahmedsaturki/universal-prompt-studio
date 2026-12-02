/**
 * Shared API origin and auth headers.
 *
 * These used to live inside `index.tsx`; screens that were hoisted out of App
 * need them too, so they live here instead of being duplicated.
 */

// Same-origin by default; the dev server proxies /v1 to the API. Set
// VITE_API_BASE_URL when the API lives on another origin.
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || "/v1";

// API key for auth middleware (must start with 'sk_' and be >20 chars)
export const API_KEY = import.meta.env.VITE_API_KEY || "";

export function apiHeaders(
  customHeaders: Record<string, string> = {},
): Record<string, string> {
  const h: Record<string, string> = {
    "Content-Type": "application/json",
    ...customHeaders,
  };
  if (API_KEY) {
    h.Authorization = `Bearer ${API_KEY}`;
  }
  return h;
}

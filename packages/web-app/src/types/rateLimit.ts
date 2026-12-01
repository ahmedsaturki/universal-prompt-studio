/**
 * Phase 6 Rate Limit Types
 * Rate limit status and quota tracking types
 */

export interface RateLimitStatus {
  /** Remaining API calls */
  remaining: number;
  /** When the rate limit resets (ISO timestamp) */
  resetAt: string;
  /** Maximum calls allowed in the window */
  limit: number;
  /** Total calls made in the window */
  used: number;
  /** Whether user is currently at rate limit */
  isLimited: boolean;
  /** Retry after seconds (if limited) */
  retryAfter?: number;
}

export interface RateLimitInfo {
  /** Current rate limit status */
  status: RateLimitStatus;
  /** Historical usage data */
  history: RateLimitEntry[];
}

export interface RateLimitEntry {
  /** Timestamp of the entry */
  timestamp: string;
  /** Number of calls at this time */
  calls: number;
  /** Number of errors at this time */
  errors: number;
  /** Number of warnings at this time */
  warnings: number;
}

export type RateLimitLevel = "normal" | "warning" | "critical" | "limited";

export interface RateLimitWarning {
  /** Warning level */
  level: RateLimitLevel;
  /** Human-readable message */
  message: string;
  /** Seconds until reset (if in warning state) */
  resetInSeconds: number;
  /** Percentage of quota used */
  usagePercent: number;
}

export interface RateLimitQuota {
  /** Daily limit */
  dailyLimit: number;
  /** Requests per minute */
  requestsPerMinute: number;
  /** Cost budget in cents */
  costBudget?: number;
  /** Credits available */
  credits?: number;
}

export interface QuotaUsage {
  /** API calls used */
  calls: number;
  /** Token usage */
  tokens: {
    input: number;
    output: number;
  };
  /** Credit consumption */
  creditsSpent?: number;
}

export interface RateLimitHeaders {
  /** X-RateLimit-Limit */
  limit?: string;
  /** X-RateLimit-Remaining */
  remaining?: string;
  /** X-RateLimit-Reset */
  reset?: string;
  /** Retry-After */
  retryAfter?: string;
}

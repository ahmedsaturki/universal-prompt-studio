/**
 * Phase 6 Test Bench Types
 * Test bench and evaluation types
 */

import type { PromptIR } from "@prompt-studio/core";

// ============================================================================
// Test Variants
// ============================================================================

export interface TestVariant {
  /** Unique identifier */
  id: string;
  /** Input text for this variant */
  input: string;
  /** Expected output (optional) */
  expectedOutput?: string;
  /** Creation timestamp */
  createdAt: string;
  /** Metadata tags */
  tags?: Record<string, string | string[]>;
  /** Whether this is a test case from library */
  isLibrary?: boolean;
}

export interface TestVariantCreate {
  input: string;
  expectedOutput?: string;
  tags?: Record<string, string | string[]>;
}

export interface TestVariantUpdate {
  input?: string;
  expectedOutput?: string;
  tags?: Record<string, string | string[]>;
}

// ============================================================================
// Test Results
// ============================================================================

export interface TestResult {
  /** Unique identifier */
  id: string;
  /** Associated variant ID */
  variantId: string;
  /** Test status */
  status:
    "pending" | "running" | "completed" | "failed" | "skipped" | "cancelled";
  /** Score from 0-5 */
  score?: number;
  /** Verdict */
  verdict?: "pass" | "revise" | "fail";
  /** Generated output */
  output?: string;
  /** Runtime in milliseconds */
  durationMs?: number;
  /** Error message if failed */
  error?: string;
  /** Iteration number (for batch runs) */
  iteration?: number;
  /** Token usage */
  tokens?: {
    input: number;
    output: number;
    total?: number;
  };
  /** Critique details */
  critique?: CritiqueResultDetails;
  /** Timestamp when test started */
  startedAt?: string;
  /** Timestamp when test completed */
  completedAt?: string;
}

export interface CritiqueResultDetails {
  /** Overall score */
  overallScore: number;
  /** Individual dimension scores */
  scores: Record<string, number>;
  /** Issues found */
  issues: Issue[];
  /** Recommendations */
  recommendations: string[];
}

export interface Issue {
  /** Dimension the issue relates to */
  dimension: string;
  /** Severity level */
  severity: "info" | "warning" | "error";
  /** Issue description */
  description: string;
  /** Suggested fix */
  fix?: string;
  /** Whether auto-fixable */
  autoFixable?: boolean;
}

// ============================================================================
// Test Benches
// ============================================================================

export interface TestBench {
  /** Unique identifier */
  id: string;
  /** Test bench name */
  name: string;
  /** Associated prompt ID (optional) */
  promptId?: string;
  /** Associated IR (optional) */
  irId?: string;
  /** Test variants */
  variants: TestVariant[];
  /** Test results */
  results: TestResult[];
  /** Current status */
  status: "idle" | "running" | "completed" | "failed" | "archived";
  /** Creator ID */
  createdBy?: string;
  /** Organization ID (for multi-tenant) */
  orgId?: string;
  /** Tags for categorization */
  tags?: string[];
  /** Creation timestamp */
  createdAt: string;
  /** Last run timestamp */
  lastRunAt?: string;
  /** Completion timestamp */
  completedAt?: string;
  /** Configuration */
  config: TestBenchConfig;
}

export interface TestBenchConfig {
  /** Number of parallel workers */
  workers: number;
  /** Stop on first failure */
  stopOnFail: boolean;
  /** Timeout per test in seconds */
  timeoutSeconds: number;
  /** Include token usage */
  trackTokens: boolean;
  /** Strict scoring */
  strictMode: boolean;
}

export interface TestBenchCreate {
  name: string;
  promptId?: string;
  variants?: TestVariantCreate[];
  config?: Partial<TestBenchConfig>;
  tags?: string[];
}

export interface TestBenchUpdate {
  name?: string;
  promptId?: string;
  variants?: TestVariant[];
  config?: Partial<TestBenchConfig>;
  tags?: string[];
  status?: TestBench["status"];
}

// ============================================================================
// Test Run Requests/Responses
// ============================================================================

export interface TestRunRequest {
  /** Test bench ID */
  testBenchId: string;
  /** Input language */
  inputLanguage?: string;
  /** Output language */
  outputLanguage?: string;
  /** Override config */
  config?: Partial<TestBenchConfig>;
  /** Dry run (no actual execution) */
  dryRun?: boolean;
}

export interface TestRunResponse {
  /** Run ID */
  id: string;
  /** Test bench ID */
  testBenchId: string;
  /** Run status */
  status: "pending" | "running" | "completed" | "failed" | "cancelled";
  /** Progress percentage */
  progress: number;
  /** Total tests */
  totalTests: number;
  /** Completed tests */
  completedTests: number;
  /** Failed tests */
  failedTests: number;
  /** Started timestamp */
  startedAt?: string;
  /** Completed timestamp */
  completedAt?: string;
  /** Results */
  results?: TestResult[];
}

export interface TestRunProgress {
  /** Run ID */
  runId: string;
  /** Current test index */
  currentTestIndex: number;
  /** Total tests */
  totalTests: number;
  /** Current test ID */
  currentTestId?: string;
  /** Current test status */
  currentTestStatus: "pending" | "running" | "completed" | "failed";
  /** Tests completed so far */
  completedTests: number;
  /** Tests failed so far */
  failedTests: number;
}

// ============================================================================
// Batch Testing
// ============================================================================

export interface BatchTestOptions {
  /** Batch size */
  batchSize: number;
  /** Delay between batches in ms */
  batchDelayMs: number;
  /** Concurrency limit */
  concurrency: number;
  /** Retry attempts on failure */
  retryAttempts: number;
  /** Timeout per test in ms */
  timeoutMs: number;
}

export interface BatchTestResult {
  /** Total variants tested */
  totalVariants: number;
  /** Successful tests */
  successfulTests: number;
  /** Failed tests */
  failedTests: number;
  /** Skipped tests */
  skippedTests: number;
  /** Average score */
  avgScore: number;
  /** Pass rate percentage */
  passRate: number;
  /** Failed variant IDs */
  failedVariantIds: string[];
  /** Timing data */
  timing: {
    totalDurationMs: number;
    avgTestDurationMs: number;
    maxTestDurationMs: number;
  };
}

// ============================================================================
// Comparison Types
// ============================================================================

export interface VersionComparison {
  /** Base prompt ID */
  basePromptId: string;
  /** Compared prompt ID */
  comparePromptId: string;
  /** Test bench ID */
  testBenchId: string;
  /** Results comparison */
  results: {
    base: TestResult[];
    compare: TestResult[];
    differences: TestComparisonDiff[];
  };
}

export interface TestComparisonDiff {
  /** Variant ID */
  variantId: string;
  /** Score difference (compare - base) */
  scoreDiff: number;
  /** Verdict change */
  verdictChange?: {
    from: "pass" | "revise" | "fail";
    to: "pass" | "revise" | "fail";
  };
  /** Whether score improved */
  improved: boolean;
}

// ============================================================================
// Test Bench Metrics
// ============================================================================

export interface TestBenchMetrics {
  /** Pass rate percentage */
  passRate: number;
  /** Average score */
  avgScore: number;
  /** Total tests */
  totalTests: number;
  /** Passed tests */
  passedTests: number;
  /** Failed tests */
  failedTests: number;
  /** Skipped tests */
  skippedTests: number;
  /** Total duration in ms */
  totalDurationMs: number;
  /** Average test duration in ms */
  avgTestDurationMs: number;
  /** Token usage */
  tokens: {
    totalInput: number;
    totalOutput: number;
    total: number;
  };
  /** Dimension scores */
  dimensionScores: Record<string, { avg: number; min: number; max: number }>;
}

// ============================================================================
// Library Test Cases
// ============================================================================

export interface LibraryTestCase {
  /** Test case ID */
  id: string;
  /** Test case name */
  name: string;
  /** Test case description */
  description?: string;
  /** Input data */
  input: TestVariant;
  /** Expected output */
  expectedOutput: string;
  /** Prompt ID this test case applies to */
  targetPromptId?: string;
  /** Tags */
  tags?: string[];
  /** Difficulty level */
  difficulty?: "easy" | "medium" | "hard";
  /** Category */
  category?: string;
  /** Last validated */
  lastValidated?: string;
}

// ============================================================================
// Test Benchmark Session
// ============================================================================

export interface TestBenchmarkSession {
  /** Unique identifier */
  id: string;
  /** Session name */
  name: string;
  /** Test variants */
  variants: TestVariant[];
  /** Test results */
  results: TestResult[];
  /** Current status */
  status: "idle" | "running" | "completed" | "failed" | "archived";
  /** Creation timestamp */
  createdAt: string;
  /** Completion timestamp */
  completedAt?: string;
  /** Error message if failed */
  error?: string;
}

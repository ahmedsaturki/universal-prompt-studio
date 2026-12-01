/**
 * Phase 6 API Client
 * HTTP client with SSE streaming support for pipeline execution
 */

import type { CaptureInput } from "../types/export.js";
import type {
  PipelineRunState,
  PipelineEvent,
  PipelineStageInfo,
} from "../types/pipeline.js";
import type {
  TestBenchCreate,
  TestBenchmarkSession,
  TestRunRequest,
  TestRunResponse,
} from "../types/testBench.js";
import type { RateLimitStatus } from "../types/rateLimit.js";
import type { PromptIR } from "@prompt-studio/core";
import type { ExportFormat } from "../types/export.js";

export interface APIClientConfig {
  baseUrl: string;
  apiKey?: string;
  timeout: number;
  retries: number;
}

export interface CompileOptions {
  stream?: boolean;
  signal?: AbortSignal;
  callbacks?: PipelineProgressCallbacks;
}

export interface PipelineProgressCallbacks {
  onStageProgress?: (stageId: string, percent: number) => void;
  onStageComplete?: (stageId: string, success: boolean) => void;
  onTokenUpdate?: (tokens: { input: number; output: number }) => void;
  onPipelineComplete?: (result: PipelineRunState) => void;
  onWarning?: (stageId: string, message: string) => void;
  onError?: (error: Error) => void;
  onConnect?: () => void;
}

export interface CompileResult {
  /** Internal representation ID */
  id: string;
  /** Internal representation object */
  ir: PromptIR;
  /** Original prompt content */
  prompt: string;
  /** Additional description */
  description?: string;
  /** Verdict from compilation */
  verdict?: "pass" | "revise" | "fail";
  /** Scores if evaluated */
  scores?: Record<string, number>;
  /** Assumptions made during compilation */
  assumptions?: Array<{
    type: "default" | "inferred";
    description: string;
    confidence: number;
  }>;
}

class APIClient {
  private config: APIClientConfig;
  private eventSource: EventSource | null = null;
  private currentPipeline: PipelineRunState | null = null;
  private abortController: AbortController | null = null;

  constructor(config: Partial<APIClientConfig> = {}) {
    this.config = {
      baseUrl: import.meta.env.VITE_API_BASE_URL || "/v1",
      timeout: 30000,
      retries: 3,
      ...config,
    };
  }

  private getHeaders(
    customHeaders: Record<string, string> = {},
  ): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...customHeaders,
    };

    if (this.config.apiKey) {
      headers["Authorization"] = `Bearer ${this.config.apiKey}`;
    }

    return headers;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit & { retries?: number } = {},
  ): Promise<T> {
    const url = `${this.config.baseUrl}${endpoint}`;
    const retries = options.retries ?? this.config.retries;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const response = await fetch(url, {
          ...options,
          headers: this.getHeaders(options.headers as Record<string, string>),
          signal: options.signal as AbortSignal,
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));

          if (response.status === 429 && attempt < retries) {
            const waitTime =
              parseInt(response.headers.get("Retry-After") || "1") * 1000;
            await new Promise((resolve) => setTimeout(resolve, waitTime));
            continue;
          }

          throw new Error(
            errorData?.error?.message || `HTTP ${response.status}`,
          );
        }

        return await response.json();
      } catch (error) {
        if (attempt === retries || (error as Error).message.includes("HTTP")) {
          throw error;
        }

        await new Promise((resolve) =>
          setTimeout(resolve, 1000 * (attempt + 1)),
        );
      }
    }

    throw new Error("Max retries exceeded");
  }

  // =========================================================================
  // Main API Methods
  // =========================================================================

  async capture(input: CaptureInput): Promise<CompileResult> {
    const response = await this.request<CompileResult>("/compile", {
      method: "POST",
      body: JSON.stringify(input),
      signal: this.abortController?.signal,
    });

    return response;
  }

  async compile(
    input: CaptureInput,
    options?: CompileOptions,
  ): Promise<PipelineRunState> {
    if (!options?.stream) {
      return this._compileStandard(input);
    }

    return this._compileStream(input, options.callbacks);
  }

  private async _compileStandard(
    input: CaptureInput,
  ): Promise<PipelineRunState> {
    const response = await this.request<{
      traceId: string;
      stages: PipelineStageInfo[];
      verdict: "pass" | "revise" | "fail";
      ir: unknown;
      tokensUsed: { input: number; output: number; total?: number };
    }>("/compile", {
      method: "POST",
      body: JSON.stringify(input),
    });

    return {
      traceId: response.traceId,
      mode: "quick",
      inputLanguage: "en",
      outputLanguage: "en",
      stages: response.stages,
      tokensUsed: {
        input: response.tokensUsed?.input || 0,
        output: response.tokensUsed?.output || 0,
        total: response.tokensUsed?.total || 0,
      },
      verdict: response.verdict,
      ir: response.ir as PromptIR,
      isRunning: false,
      isCompleted: true,
      startTime: new Date().toISOString(),
      endTime: new Date().toISOString(),
    };
  }

  private _compileStream(
    input: CaptureInput,
    callbacks?: PipelineProgressCallbacks,
  ): Promise<PipelineRunState> {
    return new Promise((resolve, reject) => {
      this.abortController = new AbortController();

      const traceId = `trace_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const url = `${this.config.baseUrl}/compile/stream?traceId=${traceId}`;

      const state: PipelineRunState = {
        traceId,
        mode: input.mode || "quick",
        inputLanguage: input.language,
        outputLanguage: input.outputLanguage || input.language,
        stages: [],
        tokensUsed: { input: 0, output: 0, total: 0 },
        isRunning: true,
        isCompleted: false,
        startTime: new Date().toISOString(),
      };

      try {
        this.eventSource = new EventSource(url);

        this.eventSource.onopen = () => {
          callbacks?.onConnect?.();
          resolve(state);
        };

        this.eventSource.onmessage = (e: MessageEvent) => {
          try {
            const event: PipelineEvent = JSON.parse(e.data);
            this._handleSSEEvent(event, state, callbacks);
          } catch (err) {
            console.error("SSE parse error:", err);
          }
        };

        this.eventSource.onerror = (err) => {
          this.eventSource?.close();
          this.eventSource = null;
          reject(new Error("SSE connection failed"));
        };

        // Handle abort
        this.abortController.signal.addEventListener("abort", () => {
          this.stopStreaming();
          reject(new Error("Request aborted"));
        });
      } catch (err) {
        reject(
          err instanceof Error
            ? err
            : new Error("Failed to create SSE connection"),
        );
      }
    });
  }

  private _handleSSEEvent(
    event: PipelineEvent,
    state: PipelineRunState,
    callbacks?: PipelineProgressCallbacks,
  ): void {
    switch (event.type) {
      case "pipeline_start":
        // Already set on start
        break;

      case "stage_progress":
        const existingStage = state.stages.find(
          (s: PipelineStageInfo) => s.id === event.data.stageId,
        );
        if (existingStage) {
          existingStage.progress = event.data.percent;
        } else {
          state.stages.push({
            id: event.data.stageId,
            name: "",
            started: true,
            completed: false,
            progress: event.data.percent,
          });
        }
        callbacks?.onStageProgress?.(event.data.stageId, event.data.percent);
        break;

      case "stage_complete":
        const stage = state.stages.find(
          (s: PipelineStageInfo) => s.id === event.data.stageId,
        );
        if (stage) {
          stage.completed = true;
          stage.durationMs = event.data.durationMs;
          stage.progress = 100;
        }
        callbacks?.onStageComplete?.(event.data.stageId, event.data.success);
        break;

      case "token_update":
        state.tokensUsed = {
          input: event.data.tokens.input,
          output: event.data.tokens.output,
          total: event.data.tokens.total,
        };
        callbacks?.onTokenUpdate?.(event.data.tokens);
        break;

      case "pipeline_complete":
        state.isRunning = false;
        state.isCompleted = true;
        state.verdict = event.data.verdict;
        state.ir = event.data.ir as PromptIR;
        state.endTime = new Date().toISOString();
        this.stopStreaming();
        callbacks?.onPipelineComplete?.(state);
        break;

      case "warning":
        const warnStage = state.stages.find(
          (s: PipelineStageInfo) => s.id === event.data.stageId,
        );
        if (warnStage) {
          warnStage.warnings = [
            ...(warnStage.warnings || []),
            event.data.message,
          ];
        }
        callbacks?.onWarning?.(event.data.stageId, event.data.message);
        break;

      case "pipeline_error":
        state.error = event.data.message;
        state.isRunning = false;
        callbacks?.onError?.(new Error(event.data.message));
        break;
    }
  }

  stopStreaming(): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    this.abortController = null;
  }

  // =========================================================================
  // Other API Methods
  // =========================================================================

  async understand(
    input: string,
  ): Promise<{ intent: unknown; gaps: unknown[]; contradictions: unknown[] }> {
    return this.request("/understand", {
      method: "POST",
      body: JSON.stringify({ input }),
    });
  }

  async critique(ir: unknown): Promise<{
    scores: Record<string, number>;
    issues: unknown[];
    verdict: "pass" | "revise" | "fail";
  }> {
    return this.request("/critique", {
      method: "POST",
      body: JSON.stringify({ ir }),
    });
  }

  async refine(
    ir: unknown,
    feedback: string,
  ): Promise<{
    ir: unknown;
    feedback: string;
    results: Array<{
      stage: string;
      success: boolean;
      durationMs: number;
      error?: string;
    }>;
    traceId: string;
    requestId?: string;
  }> {
    return this.request("/refine", {
      method: "POST",
      body: JSON.stringify({ ir, feedback }),
    });
  }

  async decompose(content: string): Promise<{ steps: unknown[]; ir: unknown }> {
    return this.request("/decompose", {
      method: "POST",
      body: JSON.stringify({ content }),
    });
  }

  async searchLibrary(
    query: string,
    targetId?: string,
  ): Promise<{ items: unknown[]; total: number }> {
    const params = new URLSearchParams({ query });
    if (targetId) params.append("targetId", targetId);
    return this.request(`/library?${params}`);
  }

  async getRateLimit(): Promise<{ status: RateLimitStatus }> {
    const response = await fetch(`${this.config.baseUrl}/health`, {
      method: "HEAD",
      headers: this.getHeaders(),
    });

    return {
      status: this.extractRateLimit(response),
    };
  }

  // =========================================================================
  // Export/Import Methods
  // =========================================================================

  async exportPrompt(
    promptId: string,
    format: ExportFormat,
    options?: {
      outputLanguage?: string;
      title?: string;
      description?: string;
    },
  ): Promise<{ content: string; mimeType: string; fileName: string }> {
    const response = await this.request<{
      content: string;
      mimeType: string;
      extension: string;
    }>("/export", {
      method: "POST",
      body: JSON.stringify({
        promptId,
        format,
        outputLanguage: options?.outputLanguage,
        title: options?.title,
        description: options?.description,
      }),
    });

    return {
      content: response.content,
      mimeType: response.mimeType,
      fileName: `prompt.${response.extension}`,
    };
  }

  async createTestBench(
    testBench: TestBenchCreate,
  ): Promise<TestBenchmarkSession> {
    return this.request("/test-runs", {
      method: "POST",
      body: JSON.stringify(testBench),
    });
  }

  async runTest(testRun: TestRunRequest): Promise<TestRunResponse> {
    return this.request("/test-runs", {
      method: "POST",
      body: JSON.stringify(testRun),
    });
  }

  // =========================================================================
  // Helpers
  // =========================================================================

  private extractRateLimit(response: Response): RateLimitStatus {
    const limit = parseInt(
      response.headers.get("X-RateLimit-Limit") ||
        response.headers.get("x-ratelimit-limit") ||
        "100",
      10,
    );
    const remaining = parseInt(
      response.headers.get("X-RateLimit-Remaining") ||
        response.headers.get("x-ratelimit-remaining") ||
        "100",
      10,
    );
    const reset =
      response.headers.get("X-RateLimit-Reset") ||
      response.headers.get("x-ratelimit-reset");

    return {
      remaining,
      limit,
      used: limit - remaining,
      resetAt: reset
        ? new Date(parseInt(reset, 10) * 1000).toISOString()
        : new Date(Date.now() + 60000).toISOString(),
      isLimited: remaining <= 0,
    };
  }
}

// Export singleton
let apiClient: APIClient | null = null;

export function getAPIClient(config?: Partial<APIClientConfig>): APIClient {
  if (!apiClient || config) {
    apiClient = new APIClient(config);
  }
  return apiClient;
}

export { APIClient };

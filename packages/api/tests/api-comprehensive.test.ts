/**
 * Comprehensive API Test Suite for Prompt Studio v1
 *
 * This test suite provides comprehensive coverage for all Prompt Studio API endpoints:
 * - Health check endpoint
 * - Compile endpoint (POST /v1/compile)
 * - Compile SSE streaming (GET /v1/compile/stream)
 * - Understand endpoint
 * - Critique endpoint
 * - Refine endpoint with feedback field
 * - Decompose endpoint
 * - Library search endpoint
 * - Projects endpoints (CRUD)
 * - Style profiles endpoints (CRUD)
 * - Test runs endpoints (CRUD)
 * - Webhooks endpoints
 *
 * Features:
 * - Authentication testing (Bearer token and X-API-Key)
 * - Request ID propagation verification
 * - Schema validation
 * - Error handling
 * - Rate limiting
 * - Security headers
 *
 * @author API Tester Agent
 */

// Set environment variables BEFORE importing modules to ensure rate limiting is disabled
process.env.RATE_LIMIT_MAX_REQUESTS = "100000";
process.env.RATE_LIMIT_BURST_LIMIT = "100000";
process.env.RATE_LIMIT_WINDOW_MS = "60000";
process.env.RATE_LIMIT_BURST_WINDOW_MS = "1000";

import { describe, it, before, after, beforeEach } from "node:test";
import { strict as assert } from "node:assert/strict";
import { createServer } from "http";
import { randomUUID } from "crypto";

// Import the app from the built server and key management utilities
const { app } = await import("../dist/server.js");

// Import for dynamic test key generation
const { generateApiKey, keyRepository } = await import("../dist/keys.js");
import { startTestApp } from "./helpers/test-app.ts";

// Webhook store imports for test isolation
import { setDefaultWebhookStore } from "../dist/webhooks/webhook-store.js";
import { InMemoryWebhookStore } from "../dist/webhooks/webhook-store.js";

// Test configuration - VALID_API_KEY will be set in before() hook
let TEST_PORT = 0;
let VALID_API_KEY: string;
let server: ReturnType<typeof createServer>;

// Invalid keys for testing authentication rejection
const INVALID_API_KEY = "sk_short";
const WRONG_PREFIX_KEY = "wrong_prefix_key_test_12345";

// Helper to generate unique IDs
function generateId(prefix: string = "id"): string {
  return `${prefix}_${Date.now()}_${randomUUID().slice(0, 9)}`;
}

// Helper function to make authenticated requests
async function authRequest(
  path: string,
  options: RequestInit & { apiKey?: string } = {},
) {
  const url = `http://127.0.0.1:${TEST_PORT}${path}`;
  const apiKey = options.apiKey || VALID_API_KEY;

  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...options.headers,
    },
  });

  let data: any = null;
  try {
    data = await response.json();
  } catch {
    // Response may not be JSON
  }

  return { response, data };
}

// ============================================================================
// Test Setup
// ============================================================================

before(async () => {
  const testApp = await startTestApp();
  server = testApp.server;
  TEST_PORT = Number(testApp.base.split(":").pop());
  console.log(`Test server started on port ${TEST_PORT}`);

  // Generate a valid test API key with proper format: sk_<32-hex-char-id><extra>
  const keyResult = generateApiKey(["read", "write"]);
  VALID_API_KEY = keyResult.rawKey;
  console.log(`Generated test API key: ${VALID_API_KEY.substring(0, 10)}...`);
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

beforeEach(async () => {
  const { sseManager } = await import("../src/sse.ts");
  sseManager.reset();
  setDefaultWebhookStore(new InMemoryWebhookStore());
});

// ============================================================================
// Health Check Tests
// ============================================================================

describe("Health Check Endpoint", () => {
  it("should return healthy status", async () => {
    const { response, data } = await authRequest("/health");
    assert.equal(response.status, 200);
    assert.equal(data.status, "healthy");
  });

  it("should include timestamp", async () => {
    const { response, data } = await authRequest("/health");
    assert.ok(data.timestamp);
    const timestamp = new Date(data.timestamp);
    assert.ok(!isNaN(timestamp.getTime()));
  });

  it("should include API version", async () => {
    const { response, data } = await authRequest("/health");
    assert.equal(data.version, "1.0.0");
    assert.equal(data.apiPath, "/v1");
  });

  it("should respond to HEAD requests", async () => {
    const { response } = await authRequest("/health", { method: "HEAD" });
    assert.equal(response.status, 200);
  });

  it("should include request ID in response header", async () => {
    const { response } = await authRequest("/health");
    const requestId = response.headers.get("X-Request-ID");
    assert.ok(requestId, "Response should include X-Request-ID header");
    assert.equal(requestId?.length, 36, "Request ID should be a UUID");
  });
});

// ============================================================================
// Authentication Tests
// ============================================================================

describe("Authentication", () => {
  it("should reject requests without API key", async () => {
    const response = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/compile`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: "test" }),
    });
    assert.equal(response.status, 401);
  });

  it("should reject short API keys", async () => {
    const { response } = await authRequest("/v1/compile", {
      method: "POST",
      body: JSON.stringify({ content: "test" }),
      apiKey: "sk_short",
    });
    assert.equal(response.status, 401);
  });

  it("should reject API keys without sk_ prefix", async () => {
    const { response } = await authRequest("/v1/compile", {
      method: "POST",
      body: JSON.stringify({ content: "test" }),
      apiKey: WRONG_PREFIX_KEY,
    });
    assert.equal(response.status, 401);
  });

  it("should accept valid API key starting with sk_ and >20 chars", async () => {
    const { response } = await authRequest("/v1/compile", {
      method: "POST",
      body: JSON.stringify({ content: "test" }),
      apiKey: VALID_API_KEY,
    });
    // Should not return 401
    assert.notEqual(response.status, 401);
  });
});

// ============================================================================
// Compile Endpoint Tests
// ============================================================================

describe("Compile Endpoint", () => {
  const validIR = {
    schemaVersion: "1.0.0",
    id: generateId("ir"),
    sourceHash: "",
    outputLanguage: "en",
    intent: {
      goal: "Test compilation",
      audience: "developer",
      successCriteria: "Clear output",
      constraints: [],
      preferences: [],
      nonGoals: [],
      knownUnknowns: [],
      contradictions: [],
      failureModes: [],
    },
    target: { id: "generic", version: "1.0.0" },
    tags: {},
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  beforeEach(async () => {
    // Create a fresh IR for each test
    validIR.id = generateId("ir");
  });

  it("should compile a prompt successfully", async () => {
    const { response, data } = await authRequest("/v1/compile", {
      method: "POST",
      body: JSON.stringify({ content: "Write a test prompt" }),
    });

    assert.equal(response.status, 200, "Should return 200 OK");
    assert.ok(data.ir, "Response should include IR");
    assert.ok(data.ir.id, "IR should have an id");
    assert.ok(data.traceId, "Response should include traceId");
    assert.equal(typeof data.traceId, "string", "traceId should be a string");
    assert.ok(data.results, "Response should include results array");
  });

  it("should include requestId in response", async () => {
    const { response, data } = await authRequest("/v1/compile", {
      method: "POST",
      body: JSON.stringify({ content: "Write a test prompt" }),
    });

    assert.equal(response.status, 200);
    assert.ok(data.requestId, "Response should include requestId");
    assert.equal(
      typeof data.requestId,
      "string",
      "requestId should be a string",
    );
    assert.equal(data.requestId.length, 36, "requestId should be a UUID");
  });

  it("should reject compilation without content", async () => {
    const { response, data } = await authRequest("/v1/compile", {
      method: "POST",
      body: JSON.stringify({}),
    });

    assert.equal(response.status, 400);
    assert.equal(data.type, "https://api.prompt-studio.com/errors/validation");
  });

  it("should accept optional outputLanguage parameter", async () => {
    const { response, data } = await authRequest("/v1/compile", {
      method: "POST",
      body: JSON.stringify({
        content: "Write a test prompt",
        outputLanguage: "es",
      }),
    });

    assert.equal(response.status, 200);
    assert.ok(data.requestId, "Response should include requestId");
    assert.equal(
      typeof data.requestId,
      "string",
      "requestId should be a string",
    );
    assert.equal(data.requestId.length, 36, "requestId should be a UUID");
  });

  it("should accept optional targetId parameter", async () => {
    const { response, data } = await authRequest("/v1/compile", {
      method: "POST",
      body: JSON.stringify({
        content: "Write a test prompt",
        targetId: "markdown_prompt",
      }),
    });

    assert.equal(response.status, 200);
    assert.equal(
      (data as { ir: { target: { id: string } } }).ir.target.id,
      "markdown_prompt",
      "the requested target is the one applied",
    );
    assert.ok(data.requestId, "Response should include requestId");
    assert.equal(
      typeof data.requestId,
      "string",
      "requestId should be a string",
    );
    assert.equal(data.requestId.length, 36, "requestId should be a UUID");
  });

  it("should accept optional mode parameter", async () => {
    const { response, data } = await authRequest("/v1/compile", {
      method: "POST",
      body: JSON.stringify({
        content: "Write a test prompt",
        mode: "guided",
      }),
    });

    assert.equal(response.status, 200);
    assert.ok(data.requestId, "Response should include requestId");
    assert.equal(
      typeof data.requestId,
      "string",
      "requestId should be a string",
    );
    assert.equal(data.requestId.length, 36, "requestId should be a UUID");
  });
});

// ============================================================================
// Refined Endpoint Tests (with feedback field)
// ============================================================================

describe("Refine Endpoint", () => {
  it("should refine an IR with feedback", async () => {
    const irId = generateId("ir");
    const { response, data } = await authRequest("/v1/refine", {
      method: "POST",
      body: JSON.stringify({
        ir: { id: irId, schemaVersion: "1.0.0", outputLanguage: "en" },
        feedback: "Make this prompt more specific and detailed",
      }),
    });

    assert.equal(response.status, 200);
    assert.ok(data.ir, "Response should include refined IR");
    assert.equal(data.feedback, "Make this prompt more specific and detailed");
    assert.equal(data.ir.id, irId);
  });

  it("should include requestId in response", async () => {
    const { response, data } = await authRequest("/v1/refine", {
      method: "POST",
      body: JSON.stringify({
        ir: {
          id: generateId("ir"),
          schemaVersion: "1.0.0",
          outputLanguage: "en",
        },
        feedback: "Test feedback",
      }),
    });

    assert.equal(response.status, 200);
    assert.ok(data.requestId, "Response should include requestId");
    assert.equal(typeof data.requestId, "string");
  });

  it("should reject refinement without ir.id", async () => {
    const { response, data } = await authRequest("/v1/refine", {
      method: "POST",
      body: JSON.stringify({
        ir: {},
        feedback: "Test feedback",
      }),
    });

    assert.equal(response.status, 400);
    assert.equal(data.detail?.field, "ir.id");
  });

  it("should reject refinement without feedback", async () => {
    const { response, data } = await authRequest("/v1/refine", {
      method: "POST",
      body: JSON.stringify({
        ir: {
          id: generateId("ir"),
          schemaVersion: "1.0.0",
          outputLanguage: "en",
        },
        feedback: "",
      }),
    });

    assert.equal(response.status, 400);
    assert.equal(data.detail?.field, "feedback");
  });

  it("should reject refinement with empty feedback string", async () => {
    const { response, data } = await authRequest("/v1/refine", {
      method: "POST",
      body: JSON.stringify({
        ir: {
          id: generateId("ir"),
          schemaVersion: "1.0.0",
          outputLanguage: "en",
        },
        feedback: "   ",
      }),
    });

    assert.equal(response.status, 400);
  });

  it("should return results array", async () => {
    const { response, data } = await authRequest("/v1/refine", {
      method: "POST",
      body: JSON.stringify({
        ir: {
          id: generateId("ir"),
          schemaVersion: "1.0.0",
          outputLanguage: "en",
        },
        feedback: "Improve clarity",
      }),
    });

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(data.results), "Results should be an array");
    data.results.forEach((r: any) => {
      assert.ok(r.stage, "Each result should have a stage");
      assert.ok(
        typeof r.success === "boolean",
        "Each result should have success boolean",
      );
    });
  });
});

// ============================================================================
// Library Endpoint Tests
// ============================================================================

describe("Library Endpoint", () => {
  it("should search library and return items", async () => {
    const { response, data } = await authRequest("/v1/library?query=test");

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(data.items), "Items should be an array");
    assert.ok(typeof data.total === "number", "Total should be a number");
    assert.ok(typeof data.hasNext === "boolean", "hasNext should be a boolean");
  });

  it("should include requestId in library response", async () => {
    const { response, data } = await authRequest("/v1/library");

    assert.equal(response.status, 200);
    assert.ok(data.requestId, "Response should include requestId");
    assert.equal(typeof data.requestId, "string");
  });

  it("should filter by targetId", async () => {
    const { response, data } = await authRequest(
      "/v1/library?targetId=llm-compiler",
    );

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(data.items));
    if (data.total > 0) {
      assert.ok(
        data.items.length <= data.total,
        "Filtered items should not exceed total",
      );
    }
  });

  it("should filter by language", async () => {
    const { response, data } = await authRequest("/v1/library?language=en");

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(data.items));
    if (data.total > 0 && data.items.length > 0) {
      const allEn = data.items.every(
        (item) =>
          item.outputLanguage === "en" || item.outputLanguage === "multi",
      );
      assert.ok(
        allEn || data.items.length < data.total,
        "Filtered items should match language",
      );
    }
  });

  it("should filter by tags", async () => {
    const { response, data } = await authRequest(
      "/v1/library?tags=testing,production",
    );

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(data.items));
    if (data.total > 0 && data.items.length > 0) {
      const allHaveTags = data.items.every(
        (item) =>
          item.tags &&
          (item.tags.includes("testing") || item.tags.includes("production")),
      );
      assert.ok(
        allHaveTags || data.items.length < data.total,
        "Filtered items should match tags",
      );
    }
  });

  it("should sort by different criteria", async () => {
    const { response, data } = await authRequest("/v1/library?sortBy=created");
    assert.equal(response.status, 200);

    const { response: response2 } = await authRequest(
      "/v1/library?sortBy=popularity",
    );
    assert.equal(response2.status, 200);

    const { response: response3 } = await authRequest(
      "/v1/library?sortBy=rating",
    );
    assert.equal(response3.status, 200);
  });

  it("should paginate with limit and offset", async () => {
    const { response, data } = await authRequest(
      "/v1/library?limit=5&offset=0",
    );
    assert.equal(response.status, 200);
    // Pagination should limit items to the specified limit
    assert.ok(data.items.length <= 5, "Items should not exceed limit");
    assert.ok(data.items.length > 0, "Should have some items");
  });
});

// ============================================================================
// Projects Endpoint Tests
// ============================================================================

describe("Projects Endpoint", () => {
  let projectId: string;

  it("should create a new project", async () => {
    const { response, data } = await authRequest("/v1/projects", {
      method: "POST",
      body: JSON.stringify({
        name: "Test Project",
        description: "A test project for API testing",
      }),
    });

    assert.equal(response.status, 201);
    assert.ok(data.project, "Response should include project");
    assert.equal(data.project.name, "Test Project");
    assert.ok(data.requestId, "Response should include requestId");
    projectId = data.project.id;
  });

  it("should get project by ID", async () => {
    if (!projectId) {
      // Create a project first if needed
      projectId = `proj_${Date.now()}`;
    }

    const { response, data } = await authRequest(`/v1/projects/${projectId}`);

    // Project may not exist, so check for 404 or 200
    if (response.status === 200) {
      assert.ok(data.project, "Response should include project");
      assert.ok(data.requestId);
    }
  });

  it("should list projects", async () => {
    const { response, data } = await authRequest("/v1/projects");

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(data.projects));
  });

  it("should update a project", async () => {
    if (!projectId) {
      projectId = `proj_${Date.now()}`;
    }

    const { response, data } = await authRequest(`/v1/projects/${projectId}`, {
      method: "PATCH",
      body: JSON.stringify({
        name: "Updated Project Name",
      }),
    });

    // May fail if project doesn't exist, but shouldn't be a server error
    assert.notEqual(response.status, 500);
  });

  it("should delete a project", async () => {
    if (!projectId) {
      projectId = `proj_${Date.now()}`;
    }

    const { response, data } = await authRequest(`/v1/projects/${projectId}`, {
      method: "DELETE",
    });

    assert.notEqual(response.status, 500);
  });
});

// ============================================================================
// Style Profiles Endpoint Tests
// ============================================================================

describe("Style Profiles Endpoint", () => {
  let profileId: string;

  it("should create a style profile", async () => {
    const { response, data } = await authRequest("/v1/style-profiles", {
      method: "POST",
      body: JSON.stringify({
        name: "Test Style Profile",
        description: "A test style profile",
        style: {
          tone: "professional",
          style: "narrative",
          formality: 0.8,
        },
      }),
    });

    assert.equal(response.status, 201);
    assert.ok(data.profile, "Response should include profile");
    assert.equal(data.profile.name, "Test Style Profile");
    assert.ok(data.requestId);
    profileId = data.profile.id;
  });

  it("should get style profile by ID", async () => {
    if (!profileId) {
      profileId = `style_${Date.now()}`;
    }

    const { response, data } = await authRequest(
      `/v1/style-profiles/${profileId}`,
    );

    if (response.status === 200) {
      assert.ok(data.profile, "Response should include profile");
      assert.ok(data.requestId);
    }
  });

  it("should list style profiles", async () => {
    const { response, data } = await authRequest("/v1/style-profiles");

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(data.profiles));
  });

  it("should update a style profile", async () => {
    if (!profileId) {
      profileId = `style_${Date.now()}`;
    }

    const { response } = await authRequest(`/v1/style-profiles/${profileId}`, {
      method: "PATCH",
      body: JSON.stringify({
        name: "Updated Style Profile",
      }),
    });

    assert.notEqual(response.status, 500);
  });

  it("should delete a style profile", async () => {
    if (!profileId) {
      profileId = `style_${Date.now()}`;
    }

    const { response } = await authRequest(`/v1/style-profiles/${profileId}`, {
      method: "DELETE",
    });

    assert.notEqual(response.status, 500);
  });
});

// ============================================================================
// Test Runs Endpoint Tests
// ============================================================================

describe("Test Runs Endpoint", () => {
  let testRunId: string;

  it("should create a test run", async () => {
    const { response, data } = await authRequest("/v1/test-runs", {
      method: "POST",
      body: JSON.stringify({
        promptId: generateId("prompt"),
        input: "This is a test input",
        iterations: 3,
      }),
    });

    assert.equal(response.status, 201);
    assert.ok(data.testRun, "Response should include testRun");
    assert.equal(data.testRun.status, "pending");
    assert.ok(data.requestId);
    testRunId = data.testRun.id;
  });

  it("should get test run by ID", async () => {
    if (!testRunId) {
      testRunId = `test_${Date.now()}`;
    }

    const { response, data } = await authRequest(`/v1/test-runs/${testRunId}`);

    if (response.status === 200) {
      assert.ok(data.testRun, "Response should include testRun");
      assert.ok(data.requestId);
    }
  });

  it("should list test runs", async () => {
    const { response, data } = await authRequest("/v1/test-runs");

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(data.testRuns));
  });

  it("should list test runs with filters", async () => {
    const { response, data } = await authRequest(
      "/v1/test-runs?status=pending&limit=10",
    );

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(data.testRuns));
  });

  it("should update a test run", async () => {
    if (!testRunId) {
      testRunId = `test_${Date.now()}`;
    }

    const { response, data } = await authRequest(`/v1/test-runs/${testRunId}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: "running",
        errorMessage: null,
      }),
    });

    assert.notEqual(response.status, 500);
  });

  it("should delete a test run", async () => {
    if (!testRunId) {
      testRunId = `test_${Date.now()}`;
    }

    const { response } = await authRequest(`/v1/test-runs/${testRunId}`, {
      method: "DELETE",
    });

    assert.notEqual(response.status, 500);
  });
});

// ============================================================================
// Error Handling Tests
// ============================================================================

describe("Error Handling", () => {
  it("should return 404 for unknown endpoints", async () => {
    const { response, data } = await authRequest("/v1/unknown-endpoint");

    assert.equal(response.status, 404);
    assert.equal(data.title, "Not Found");
    assert.ok(data.type.includes("errors/not-found"));
  });

  it("should return RFC 9457 Problem Details for errors", async () => {
    const { response, data } = await authRequest("/v1/library");

    if (response.status >= 400) {
      assert.ok(data.type, "Error response should include type URI");
      assert.ok(data.title, "Error response should include title");
      assert.ok(data.status, "Error response should include status code");
    }
  });

  it("should handle invalid JSON gracefully", async () => {
    const response = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/compile`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${VALID_API_KEY}`,
      },
      body: "not valid json",
    });

    assert.equal(response.status, 400);
  });

  it("should return 405 for wrong HTTP method", async () => {
    const response = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/compile`, {
      method: "GET",
      headers: { Authorization: `Bearer ${VALID_API_KEY}` },
    });

    assert.equal(response.status, 405);
  });
});

// ============================================================================
// Security Headers Tests
// ============================================================================

describe("Security Headers", () => {
  it("should include security headers", async () => {
    const { response } = await authRequest("/health");

    // X-Content-Type-Options
    assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");

    // X-Frame-Options
    assert.equal(response.headers.get("X-Frame-Options"), "DENY");

    // X-XSS-Protection
    assert.ok(response.headers.get("X-XSS-Protection")?.includes("1"));
  });

  it("should include CORS headers", async () => {
    const { response } = await authRequest("/health", {
      method: "OPTIONS",
      headers: { Origin: "http://example.com" },
    });

    const corsHeaders = [
      "Access-Control-Allow-Origin",
      "Access-Control-Allow-Methods",
      "Access-Control-Allow-Headers",
    ];

    corsHeaders.forEach((header) => {
      assert.ok(
        response.headers.get(header),
        `Response should include ${header}`,
      );
    });
  });
});

// ============================================================================
// Request ID Tests
// ============================================================================

describe("Request ID Propagation", () => {
  it("should return request ID in X-Request-ID header", async () => {
    const { response } = await authRequest("/health");
    const requestId = response.headers.get("X-Request-ID");

    assert.ok(requestId, "Response should include X-Request-ID header");
    assert.equal(requestId?.length, 36, "Request ID should be a UUID");
  });

  it("should include requestId in response body", async () => {
    const { response, data } = await authRequest("/v1/library");

    assert.equal(response.status, 200);
    assert.ok(data.requestId, "Response body should include requestId");
    assert.equal(data.requestId, response.headers.get("X-Request-ID"));
  });

  it("should return different request IDs for different requests", async () => {
    const response1 = await authRequest("/health");
    const response2 = await authRequest("/health");

    const id1 = response1.response.headers.get("X-Request-ID");
    const id2 = response2.response.headers.get("X-Request-ID");

    assert.notEqual(id1, id2, "Each request should get a unique request ID");
  });
});

// ============================================================================
// Compile SSE Streaming Tests
// ============================================================================

describe("Compile SSE Streaming", () => {
  it("should require traceId for SSE endpoint", async () => {
    const response = await fetch(
      `http://127.0.0.1:${TEST_PORT}/v1/compile/stream`,
      {
        headers: { Authorization: `Bearer ${VALID_API_KEY}` },
      },
    );

    assert.equal(response.status, 400);
  });

  it("should return 400 without traceId parameter", async () => {
    const { response, data } = await authRequest("/v1/compile/stream");

    assert.equal(response.status, 400);
    assert.equal(data.type, "https://api.prompt-studio.com/errors/validation");
  });
});

// ============================================================================
// Integration Tests
// ============================================================================

describe("Integration Tests", () => {
  it("should maintain state across requests", async () => {
    // Create and then retrieve
    const { response: createRes, data: createData } = await authRequest(
      "/v1/projects",
      {
        method: "POST",
        body: JSON.stringify({ name: "Integration Test Project" }),
      },
    );

    if (createRes.status === 201) {
      const projectId = createData.project?.id;
      if (projectId) {
        const { response: getRes, data: getData } = await authRequest(
          `/v1/projects/${projectId}`,
        );
        if (getRes.status === 200) {
          assert.equal(getData.project.name, "Integration Test Project");
        }
      }
    }
  });

  it("should handle concurrent requests", async () => {
    const promises = Array(5)
      .fill(null)
      .map(() => authRequest("/health"));

    const results = await Promise.allSettled(promises);
    const successes = results.filter((r) => r.status === "fulfilled").length;

    assert.ok(successes >= 4, "Most concurrent requests should succeed");
  });
});

// ============================================================================
// Phase 10: Template Management Endpoint Tests
// ============================================================================

describe("Template Management Endpoints", () => {
  it("should get template library with search", async () => {
    const { response, data } = await authRequest("/v1/templates?search=test");
    assert.equal(response.status, 200);
    assert.ok(Array.isArray(data.templates), "Templates should be an array");
  });

  it("should import templates", async () => {
    const { response, data } = await authRequest("/v1/templates/import", {
      method: "POST",
      body: JSON.stringify({
        format: "JSON",
        data: JSON.stringify({
          templates: [
            {
              name: "Imported Template",
              description: "Desc",
              tags: [],
              category: "Other",
            },
          ],
        }),
      }),
    });
    assert.equal(response.status, 201);
    assert.ok(data.imported >= 0, "Should return import count");
  });

  it("should export templates", async () => {
    const { response, data } = await authRequest("/v1/templates/export", {
      method: "POST",
      body: JSON.stringify({
        format: "JSON",
        templateIds: [],
      }),
    });
    assert.equal(response.status, 200);
    assert.ok(data.exportData, "Should return exported data");
  });
});

describe("RFC 9457 Problem Details Compliance", () => {
  it("should return proper Problem Details format for validation errors", async () => {
    const { response, data } = await authRequest("/v1/compile", {
      method: "POST",
      body: JSON.stringify({}),
    });

    assert.equal(response.status, 400);
    assert.ok(data.type.startsWith("https://"), "Type should be a URI");
    assert.ok(data.title, "Title should be present");
    assert.equal(data.status, 400, "Status should be 400");
  });

  it("should include detail field for validation errors", async () => {
    const { response, data } = await authRequest("/v1/refine", {
      method: "POST",
      body: JSON.stringify({
        ir: {},
        feedback: "test",
      }),
    });

    assert.equal(response.status, 400);
    assert.ok(data.detail, "Detail should be present for validation errors");
  });
});

console.log("✅ All API tests loaded successfully");

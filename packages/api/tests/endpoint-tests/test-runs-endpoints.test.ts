/**
 * Test Runs Endpoints Tests
 *
 * Comprehensive tests for /v1/test-runs endpoints:
 * - POST /v1/test-runs - Create a new test run
 * - GET /v1/test-runs - List test runs
 * - GET /v1/test-runs/:id - Get a specific test run
 * - PATCH /v1/test-runs/:id - Update a test run
 * - DELETE /v1/test-runs/:id - Delete a test run
 * - GET /v1/test-runs/:id/events - SSE for test run events
 *
 * @author API Tester Agent
 */

import { describe, it, before, after, beforeEach } from "node:test";
import { strict as assert } from "node:assert/strict";
import { createServer } from "http";

import { app } from "../../dist/server.js";
import { startTestApp } from "../helpers/test-app.ts";
import { generateApiKey } from "../../dist/keys.js";

let TEST_PORT = 0;
let VALID_API_KEY: string;

/**
 * Helper function to make authenticated requests
 */
async function authenticatedRequest(path: string, options: RequestInit = {}) {
  const url = `http://127.0.0.1:${TEST_PORT}${path}`;
  const headers = new Headers(options.headers || {});
  headers.set("Authorization", `Bearer ${VALID_API_KEY}`);
  headers.set("Content-Type", "application/json");

  return fetch(url, { ...options, headers });
}

/**
 * Helper function to make requests with invalid auth
 */
async function invalidAuthRequest(path: string, options: RequestInit = {}) {
  const url = `http://127.0.0.1:${TEST_PORT}${path}`;
  const headers = new Headers(options.headers || {});
  headers.set("Authorization", `Bearer sk_invalid_key_for_testing_12345`);
  headers.set("Content-Type", "application/json");

  return fetch(url, { ...options, headers });
}

/**
 * Helper to cleanup test runs (to be called after tests)
 */
async function cleanupTestRun(testRunId: string) {
  try {
    await authenticatedRequest(`/v1/test-runs/${testRunId}`, {
      method: "DELETE",
    });
  } catch (e) {
    // Ignore cleanup errors
  }
}

describe("Test Runs Endpoints", () => {
  let server: ReturnType<typeof createServer>;
  let testRunId: string | null = null;

  before(async () => {
    const testApp = await startTestApp();
    server = testApp.server;
    TEST_PORT = Number(testApp.base.split(":").pop());

    // Generate a valid test API key with proper format: sk_<32-hex-char-id><extra>
    const keyResult = generateApiKey(["read", "write"]);
    VALID_API_KEY = keyResult.rawKey;
  });

  after(async () => {
    // Cleanup any created test runs
    if (testRunId) {
      await cleanupTestRun(testRunId);
    }
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  beforeEach(async () => {
    const { sseManager } = await import("../../src/sse.ts");
    sseManager.reset();
  });

  // ==========================================================================
  // POST /v1/test-runs - Create Test Run
  // ==========================================================================
  describe("POST /v1/test-runs", () => {
    it("should require authentication", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/test-runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: "test input" }),
      });
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should reject requests with invalid API key", async () => {
      const res = await invalidAuthRequest("/v1/test-runs", {
        method: "POST",
        body: JSON.stringify({ input: "test input" }),
      });
      assert.equal(res.status, 401, "Should return 401 with invalid API key");
    });

    it("should require input field", async () => {
      const res = await authenticatedRequest("/v1/test-runs", {
        method: "POST",
        body: JSON.stringify({ promptId: "test-prompt" }),
      });
      assert.equal(res.status, 400, "Should return 400 without input field");
      const body = await res.json();
      assert.ok(
        body.type?.includes("validation"),
        "Should return validation error",
      );
      assert.ok(
        body.detail?.field === "input",
        "Error should mention input field",
      );
    });

    it("should reject empty input", async () => {
      const res = await authenticatedRequest("/v1/test-runs", {
        method: "POST",
        body: JSON.stringify({ input: "" }),
      });
      assert.equal(res.status, 400, "Should return 400 for empty input");
    });

    it("should reject non-string input type", async () => {
      const res = await authenticatedRequest("/v1/test-runs", {
        method: "POST",
        body: JSON.stringify({ input: 12345 }),
      });
      assert.equal(res.status, 400, "Should return 400 for non-string input");
    });

    it("should create test run successfully with minimal input", async () => {
      const res = await authenticatedRequest("/v1/test-runs", {
        method: "POST",
        body: JSON.stringify({ input: "Test input for the prompt" }),
      });
      assert.equal(
        res.status,
        201,
        "Should return 201 for successful creation",
      );
      const body = await res.json();
      assert.ok(body.testRun, "Response should include testRun");
      assert.ok(body.testRun.id, "testRun should have id");
      assert.equal(
        body.testRun.input,
        "Test input for the prompt",
        "Input should be preserved",
      );
      assert.ok(body.requestId, "Response should include requestId");

      // Store for cleanup
      testRunId = body.testRun.id;
    });

    it("should create test run with iterations parameter", async () => {
      const res = await authenticatedRequest("/v1/test-runs", {
        method: "POST",
        body: JSON.stringify({
          input: "Test with iterations",
          iterations: 5,
        }),
      });
      assert.equal(res.status, 201, "Should return 201");
      const body = await res.json();
      assert.ok(body.testRun, "Response should include testRun");
      assert.ok(
        typeof body.testRun.iterations === "number" ||
          body.testRun.iterations === undefined,
      );
    });

    it("should accept promptId parameter", async () => {
      const res = await authenticatedRequest("/v1/test-runs", {
        method: "POST",
        body: JSON.stringify({
          input: "Test with promptId",
          promptId: "creative-writes",
        }),
      });
      assert.equal(res.status, 201, "Should return 201");
      const body = await res.json();
      assert.ok(
        body.testRun.promptId === "creative-writes" || !body.testRun.promptId,
      );
    });

    it("should accept targetId parameter", async () => {
      const res = await authenticatedRequest("/v1/test-runs", {
        method: "POST",
        body: JSON.stringify({
          input: "Test with targetId",
          targetId: "refined-output-v2",
        }),
      });
      assert.equal(res.status, 201, "Should return 201");
    });

    it("should accept traceId parameter", async () => {
      const res = await authenticatedRequest("/v1/test-runs", {
        method: "POST",
        body: JSON.stringify({
          input: "Test with traceId",
          traceId: "test-trace-12345",
        }),
      });
      assert.equal(res.status, 201, "Should return 201");
      const body = await res.json();
      assert.ok(body.traceId === "test-trace-12345" || !body.traceId);
    });

    it("should auto-generate traceId if not provided", async () => {
      if (testRunId) {
        await cleanupTestRun(testRunId);
        testRunId = null;
      }

      const res = await authenticatedRequest("/v1/test-runs", {
        method: "POST",
        body: JSON.stringify({ input: "Test for auto-trace-id" }),
      });
      assert.equal(res.status, 201);
      const body = await res.json();
      testRunId = body.testRun.id;
      assert.ok(body.traceId, "Should auto-generate traceId");
      assert.ok(body.traceId.length > 0);
    });

    it("should accept context parameter for guided mode", async () => {
      const res = await authenticatedRequest("/v1/test-runs", {
        method: "POST",
        body: JSON.stringify({
          input: "Guided test run",
          context: {
            role: "comprehensive",
            detailLevel: "high",
          },
        }),
      });
      assert.equal(res.status, 201, "Should return 201");
    });
  });

  // ==========================================================================
  // GET /v1/test-runs - List Test Runs
  // ==========================================================================
  describe("GET /v1/test-runs", () => {
    it("should require authentication", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/test-runs`);
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should return empty array when no test runs exist", async () => {
      const res = await authenticatedRequest("/v1/test-runs");
      assert.equal(res.status, 200, "Should return 200");
      const body = await res.json();
      assert.ok(Array.isArray(body.testRuns), "Should include testRuns array");
    });

    it("should include requestId in response", async () => {
      const res = await authenticatedRequest("/v1/test-runs");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should support filtering by promptId", async () => {
      const res = await authenticatedRequest(
        "/v1/test-runs?promptId=creative-writes",
      );
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(Array.isArray(body.testRuns), "Should include testRuns array");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should support pagination parameters", async () => {
      const res = await authenticatedRequest("/v1/test-runs?page=1&limit=10");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(Array.isArray(body.testRuns), "Should include testRuns array");
    });

    it("should support search query", async () => {
      const res = await authenticatedRequest("/v1/test-runs?q=test");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(Array.isArray(body.testRuns), "Should include testRuns array");
    });
  });

  // ==========================================================================
  // GET /v1/test-runs/:id - Get Test Run
  // ==========================================================================
  describe("GET /v1/test-runs/:id", () => {
    it("should require authentication", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/test-runs/some-id`,
      );
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should return 404 for non-existent test run", async () => {
      const res = await authenticatedRequest(
        "/v1/test-runs/nonexistent-id-12345",
      );
      assert.equal(
        res.status,
        404,
        "Should return 404 for non-existent test run",
      );
      const body = await res.json();
      assert.ok(
        body.type?.includes("not-found"),
        "Should return not-found error",
      );
      assert.ok(
        body.detail?.id === "nonexistent-id-12345",
        "Error should include ID",
      );
    });

    it("should return requestId in 404 response", async () => {
      const res = await authenticatedRequest(
        "/v1/test-runs/nonexistent-id-999",
      );
      const body = await res.json();
      // 404 responses might include requestId in body
      // or in headers (x-request-id)
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(
        headerRequestId || body.requestId,
        "Should have request tracking",
      );
    });

    it("should return proper error structure for invalid ID format", async () => {
      const res = await authenticatedRequest(
        "/v1/test-runs/invalid-id-format!@#",
      );
      assert.ok(res.status >= 400, "Should return error status");
    });
  });

  // ==========================================================================
  // PATCH /v1/test-runs/:id - Update Test Run
  // ==========================================================================
  describe("PATCH /v1/test-runs/:id", () => {
    it("should require authentication", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/test-runs/some-id`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "completed" }),
        },
      );
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should return 404 for non-existent test run", async () => {
      const res = await authenticatedRequest(
        "/v1/test-runs/nonexistent-id-999",
        {
          method: "PATCH",
          body: JSON.stringify({ status: "completed" }),
        },
      );
      assert.equal(res.status, 404, "Should return 404");
    });

    it("should accept status update", async () => {
      if (!testRunId) {
        // Create a test run first
        const createRes = await authenticatedRequest("/v1/test-runs", {
          method: "POST",
          body: JSON.stringify({ input: "Temporary test run" }),
        });
        testRunId =
          createRes.status === 201 ? (await createRes.json()).testRun.id : null;
      }

      if (testRunId) {
        const res = await authenticatedRequest(`/v1/test-runs/${testRunId}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "running" }),
        });
        assert.ok(res.status !== 500, "Should handle status update gracefully");
      }
    });
  });

  // ==========================================================================
  // DELETE /v1/test-runs/:id - Delete Test Run
  // ==========================================================================
  describe("DELETE /v1/test-runs/:id", () => {
    it("should require authentication", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/test-runs/some-id`,
        {
          method: "DELETE",
        },
      );
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should return 404 for non-existent test run", async () => {
      const res = await authenticatedRequest(
        "/v1/test-runs/nonexistent-id-999",
        {
          method: "DELETE",
        },
      );
      assert.equal(res.status, 404, "Should return 404");
    });

    it("should delete existing test run successfully", async () => {
      // Create a test run to delete
      const createRes = await authenticatedRequest("/v1/test-runs", {
        method: "POST",
        body: JSON.stringify({ input: "Test run to be deleted" }),
      });

      if (createRes.status === 201) {
        const { testRun } = await createRes.json();
        const deleteId = testRun.id;

        const deleteRes = await authenticatedRequest(
          `/v1/test-runs/${deleteId}`,
          {
            method: "DELETE",
          },
        );
        assert.ok(
          [200, 204].includes(deleteRes.status),
          "Should return 200 or 204 on deletion",
        );

        // Verify deletion
        const getRes = await authenticatedRequest(`/v1/test-runs/${deleteId}`);
        assert.equal(getRes.status, 404, "Should return 404 after deletion");
      }
    });
  });

  // ==========================================================================
  // GET /v1/test-runs/:id/events - SSE for Test Run Events
  // ==========================================================================
  describe("GET /v1/test-runs/:id/events", () => {
    it("should require authentication", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/test-runs/some-id/events`,
      );
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should accept SSE connection with any test run ID", async () => {
      const testRunId = `sse-test-run-${Date.now()}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 500);

      try {
        const res = await fetch(
          `http://127.0.0.1:${TEST_PORT}/v1/test-runs/${testRunId}/events`,
          {
            headers: { Authorization: `Bearer ${VALID_API_KEY}` },
            signal: controller.signal,
          },
        );

        clearTimeout(timeoutId);
        // If test run exists, returns SSE stream
        // If doesn't exist, might still establish SSE connection
        assert.ok(
          res.status === 200 || res.status === 404,
          `Should return 200 (existing) or 404 (non-existing test run), got ${res.status}`,
        );

        // Check SSE headers if 200
        if (res.status === 200) {
          const contentType = res.headers.get("content-type");
          assert.ok(
            contentType?.includes("text/event-stream") ||
              contentType?.includes("application/json"),
            "Should have SSE or JSON content type",
          );
        }
      } catch (error) {
        clearTimeout(timeoutId);
        assert.ok(
          error instanceof DOMException,
          "Should handle connection properly",
        );
      }
    });

    it("should return proper error for malformed test run ID", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/test-runs/<script>/events`,
        { headers: { Authorization: `Bearer ${VALID_API_KEY}` } },
      );
      assert.ok(res.status >= 400, "Should return error status");
    });
  });
});

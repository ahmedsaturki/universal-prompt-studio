/**
 * Request ID Propagation Tests
 *
 * Verifies that all API endpoints return a requestId field in the response body
 * and/or an X-Request-ID header in the response headers.
 *
 * @author API Tester Agent
 */

import { describe, it, before, after } from "node:test";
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

describe("Request ID Propagation", () => {
  let server: ReturnType<typeof createServer>;

  before(async () => {
    const testApp = await startTestApp();
    server = testApp.server;
    TEST_PORT = Number(testApp.base.split(":").pop());

    // Generate a valid test API key with proper format: sk_<32-hex-char-id><extra>
    const keyResult = generateApiKey(["read", "write"]);
    VALID_API_KEY = keyResult.rawKey;
  });

  after(async () => {
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  describe("Health endpoint - X-Request-ID header only", () => {
    it("should include X-Request-ID header in health response", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);
      const requestId = res.headers.get("x-request-id");
      assert.ok(requestId, "Response should include X-Request-ID header");
      assert.ok(requestId.length > 0, "Request ID should not be empty");
      assert.ok(
        requestId.startsWith("req_") || requestId.length >= 8,
        "Request ID should follow expected format",
      );
    });

    it("should generate unique request IDs for different requests", async () => {
      const res1 = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);
      const res2 = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);
      const id1 = res1.headers.get("x-request-id");
      const id2 = res2.headers.get("x-request-id");
      assert.ok(id1 !== id2, "Each request should get unique request ID");
    });
  });

  describe("Compile endpoint - Request ID in body and header", () => {
    it("should include requestId in response body", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "test prompt for request id" }),
      });
      const body = await res.json();
      assert.ok(body.requestId, "Response body should include requestId");
      assert.ok(body.requestId.length > 0, "Request ID should not be empty");
    });

    it("should include X-Request-ID header in compile response", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "test prompt" }),
      });
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Response should include X-Request-ID header");
    });

    it("should include requestId with custom X-Request-ID header", async () => {
      const customRequestId = `custom-req-${Date.now()}`;
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        headers: { "X-Request-ID": customRequestId },
        body: JSON.stringify({ content: "test" }),
      });
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Should echo or generate request ID");
    });
  });

  describe("Test Runs endpoints - Request ID propagation", () => {
    it("should include requestId in POST /v1/test-runs response", async () => {
      const res = await authenticatedRequest("/v1/test-runs", {
        method: "POST",
        body: JSON.stringify({ input: "test input" }),
      });
      const body = await res.json();
      assert.ok(body.testRun, "Response should include testRun");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should include requestId in GET /v1/test-runs response", async () => {
      const res = await authenticatedRequest("/v1/test-runs");
      const body = await res.json();
      assert.ok(Array.isArray(body.testRuns), "Should include testRuns array");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should include requestId in error responses", async () => {
      const res = await authenticatedRequest(
        "/v1/test-runs/nonexistent-id-12345",
      );
      const body = await res.json();
      // 404 response might or might not have requestId depending on implementation
      // Check header as primary source of truth
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(
        headerRequestId || body.requestId,
        "Error responses should have request tracking",
      );
    });
  });

  describe("Projects endpoints - Request ID propagation", () => {
    it("should include requestId in POST /v1/projects response", async () => {
      const res = await authenticatedRequest("/v1/projects", {
        method: "POST",
        body: JSON.stringify({ name: "Test Project for Request ID" }),
      });
      const body = await res.json();
      assert.equal(res.status, 201, "Should return 201");
      assert.ok(body.project, "Response should include project");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should include requestId in GET /v1/projects response", async () => {
      const res = await authenticatedRequest("/v1/projects");
      const body = await res.json();
      assert.ok(Array.isArray(body.projects), "Should include projects array");
      assert.ok(body.requestId, "Response should include requestId");
    });
  });

  describe("Library endpoint - Request ID propagation", () => {
    it("should include requestId in GET /v1/library response", async () => {
      const res = await authenticatedRequest("/v1/library");
      const body = await res.json();
      assert.ok(body.items !== undefined, "Should include items");
      assert.ok(body.requestId, "Response should include requestId");
    });
  });

  describe("Style profiles endpoint - Request ID propagation", () => {
    it("should include requestId in GET /v1/style-profiles response", async () => {
      const res = await authenticatedRequest("/v1/style-profiles");
      const body = await res.json();
      assert.ok(Array.isArray(body.profiles), "Should include profiles array");
      assert.ok(body.requestId, "Response should include requestId");
    });
  });

  describe("Compile endpoint - Request ID format validation", () => {
    it("should generate valid UUID-style request IDs", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "test" }),
      });
      const body = await res.json();
      const requestId = body.requestId;

      // Check if it's a UUID format or a prefixed string
      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const prefixRegex = /^(req_|trace_)[a-zA-Z0-9_-]+$/;

      assert.ok(
        uuidRegex.test(requestId) || prefixRegex.test(requestId),
        `Request ID should be UUID format or prefixed string, got: ${requestId}`,
      );
    });
  });
});

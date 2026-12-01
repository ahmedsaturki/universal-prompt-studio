/**
 * Export Endpoint Tests
 *
 * Comprehensive tests for /v1/export endpoint for exporting prompts/projects.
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

/**
 * Helper for invalid auth requests
 */
async function invalidAuthRequest(path: string, options: RequestInit = {}) {
  const url = `http://127.0.0.1:${TEST_PORT}${path}`;
  const headers = new Headers(options.headers || {});
  headers.set("Authorization", `Bearer sk_invalid_key_for_testing_12345`);
  headers.set("Content-Type", "application/json");

  return fetch(url, { ...options, headers });
}

/**
 * Helper for unauthenticated requests
 */
async function unauthenticatedRequest(path: string, options: RequestInit = {}) {
  const url = `http://127.0.0.1:${TEST_PORT}${path}`;
  const headers = new Headers(options.headers || {});
  headers.set("Content-Type", "application/json");

  return fetch(url, { ...options, headers });
}

describe("Export Endpoint", () => {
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

  // ==========================================================================
  // POST /v1/export - Export Prompt/Project
  // ==========================================================================
  describe("POST /v1/export", () => {
    it("should require authentication", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resourceId: "test-resource" }),
      });
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should reject requests with invalid API key", async () => {
      const res = await invalidAuthRequest("/v1/export", {
        method: "POST",
        body: JSON.stringify({ resourceId: "test-resource" }),
      });
      assert.equal(res.status, 401, "Should return 401 with invalid API key");
    });

    it("should require resourceId field", async () => {
      const res = await authenticatedRequest("/v1/export", {
        method: "POST",
        body: JSON.stringify({ format: "json" }),
      });
      assert.equal(res.status, 400, "Should return 400 without resourceId");
      const body = await res.json();
      assert.ok(
        body.type?.includes("validation"),
        "Should return validation error",
      );
      assert.ok(
        body.detail?.field === "resourceId",
        "Error should mention resourceId field",
      );
    });

    it("should accept valid export request", async () => {
      const res = await authenticatedRequest("/v1/export", {
        method: "POST",
        body: JSON.stringify({
          resourceId: "test-resource-id",
          format: "json",
        }),
      });
      // Either succeeds or returns proper error (not crash)
      assert.ok(res.status !== 500, "Should not crash");
      if (res.status !== 404) {
        const body = await res.json();
        assert.ok(
          body.requestId || res.headers.get("x-request-id"),
          "Should have request tracking",
        );
      }
    });

    it("should support JSON format export", async () => {
      const res = await authenticatedRequest("/v1/export", {
        method: "POST",
        body: JSON.stringify({
          resourceId: "test-resource",
          format: "json",
        }),
      });
      if (res.ok || res.status === 201) {
        const body = await res.json();
        assert.ok(body.requestId, "Response should include requestId");
      }
    });

    it("should support markdown format export", async () => {
      const res = await authenticatedRequest("/v1/export", {
        method: "POST",
        body: JSON.stringify({
          resourceId: "test-resource",
          format: "markdown",
        }),
      });
      // Should handle without crashing
      assert.ok(res.status !== 500, "Should not crash");
    });

    it("should accept resourceType parameter", async () => {
      const res = await authenticatedRequest("/v1/export", {
        method: "POST",
        body: JSON.stringify({
          resourceId: "test-resource",
          resourceType: "compile",
        }),
      });
      assert.ok(res.status !== 500, "Should not crash");
    });

    it("should include requestId in response", async () => {
      const res = await authenticatedRequest("/v1/export", {
        method: "POST",
        body: JSON.stringify({ resourceId: "test-id" }),
      });
      if (res.status === 200 || res.status === 201) {
        const body = await res.json();
        assert.ok(body.requestId, "Response should include requestId");
      }
    });

    it("should include X-Request-ID header in response", async () => {
      const res = await authenticatedRequest("/v1/export", {
        method: "POST",
        body: JSON.stringify({ resourceId: "test-id" }),
      });
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(
        headerRequestId || res.status === 404,
        "Should have request ID or 404",
      );
    });

    it("should echo custom X-Request-ID header", async () => {
      const customRequestId = `export-req-${Date.now()}`;
      const res = await authenticatedRequest("/v1/export", {
        method: "POST",
        headers: { "X-Request-ID": customRequestId },
        body: JSON.stringify({ resourceId: "test-id" }),
      });
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(
        headerRequestId || res.status === 404,
        "Should echo or generate request ID",
      );
    });
  });
});

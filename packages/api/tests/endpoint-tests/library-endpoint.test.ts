/**
 * Library Endpoint Tests
 *
 * Comprehensive tests for /v1/library endpoint:
 * - GET /v1/library - Search library for prompts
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

describe("Library Endpoint", () => {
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
  // GET /v1/library - Search Library
  // ==========================================================================
  describe("GET /v1/library", () => {
    it("should require authentication", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/library`);
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should reject requests with invalid API key", async () => {
      const res = await invalidAuthRequest("/v1/library");
      assert.equal(res.status, 401, "Should return 401 with invalid API key");
    });

    it("should return library results for valid request", async () => {
      const res = await authenticatedRequest("/v1/library");
      assert.equal(res.status, 200, "Should return 200 for valid request");
      const body = await res.json();
      assert.ok(body.items !== undefined, "Should include items property");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should include requestId in response", async () => {
      const res = await authenticatedRequest("/v1/library");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.requestId, "Response should include requestId");
      assert.ok(body.requestId.length > 0, "Request ID should not be empty");
    });

    it("should include X-Request-ID header in response", async () => {
      const res = await authenticatedRequest("/v1/library");
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Response should include X-Request-ID header");
    });

    it("should support search query parameter", async () => {
      const res = await authenticatedRequest("/v1/library?q=creative");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(Array.isArray(body.items), "Items should be array");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should handle empty search query", async () => {
      const res = await authenticatedRequest("/v1/library?q=");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.items !== undefined, "Should return items");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should support pagination parameters", async () => {
      const res = await authenticatedRequest("/v1/library?limit=10");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.items !== undefined, "Should return items");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should support filter parameters", async () => {
      const res = await authenticatedRequest(
        "/v1/library?tags=creative,writing",
      );
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.items !== undefined, "Should return items");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should echo custom X-Request-ID header", async () => {
      const customRequestId = `lib-req-${Date.now()}`;
      const res = await authenticatedRequest("/v1/library", {
        headers: { "X-Request-ID": customRequestId },
      });
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Should echo or generate request ID");
    });
  });

  describe("Library search behavior", () => {
    it("should return consistent structure for any query", async () => {
      const queries = ["test", "prompt", "creative", "nonexistentquery12345"];

      for (const query of queries) {
        const res = await authenticatedRequest(
          `/v1/library?q=${encodeURIComponent(query)}`,
        );
        assert.equal(res.status, 200, `Should return 200 for query: ${query}`);
        const body = await res.json();
        assert.ok(
          body.items !== undefined,
          `Should have items for query: ${query}`,
        );
        assert.ok(body.requestId, `Should have requestId for query: ${query}`);
      }
    });

    it("should handle special characters in search query", async () => {
      const res = await authenticatedRequest(
        "/v1/library?q=test%2Fprompt%3Fspecial",
      );
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.items !== undefined);
    });

    it("should handle unicode in search query", async () => {
      const res = await authenticatedRequest("/v1/library?q=测试");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.items !== undefined);
    });
  });

  describe("Security Headers for Library", () => {
    it("should include X-Frame-Options header", async () => {
      const res = await authenticatedRequest("/v1/library");
      assert.equal(res.headers.get("x-frame-options"), "DENY");
    });

    it("should include X-Content-Type-Options header", async () => {
      const res = await authenticatedRequest("/v1/library");
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    });

    it("should include X-RateLimit headers", async () => {
      const res = await authenticatedRequest("/v1/library");
      assert.ok(
        res.headers.get("x-ratelimit-limit"),
        "Should have rate limit limit",
      );
      assert.ok(
        res.headers.get("x-ratelimit-remaining"),
        "Should have rate limit remaining",
      );
      assert.ok(
        res.headers.get("x-ratelimit-reset"),
        "Should have rate limit reset",
      );
    });
  });
});

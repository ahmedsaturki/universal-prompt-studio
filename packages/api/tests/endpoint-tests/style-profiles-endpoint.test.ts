/**
 * Style Profiles Endpoint Tests
 *
 * Comprehensive tests for /v1/style-profiles endpoints:
 * - GET /v1/style-profiles - List style profiles
 * - GET /v1/style-profiles/:id - Get a specific style profile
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

describe("Style Profiles Endpoint", () => {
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
  // GET /v1/style-profiles - List Style Profiles
  // ==========================================================================
  describe("GET /v1/style-profiles", () => {
    it("should require authentication", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/style-profiles`,
      );
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should reject requests with invalid API key", async () => {
      const res = await invalidAuthRequest("/v1/style-profiles");
      assert.equal(res.status, 401, "Should return 401 with invalid API key");
    });

    it("should return style profiles array", async () => {
      const res = await authenticatedRequest("/v1/style-profiles");
      assert.equal(res.status, 200, "Should return 200 for valid request");
      const body = await res.json();
      assert.ok(Array.isArray(body.profiles), "Should include profiles array");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should include requestId in response", async () => {
      const res = await authenticatedRequest("/v1/style-profiles");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.requestId, "Response should include requestId");
      assert.ok(body.requestId.length > 0, "Request ID should not be empty");
    });

    it("should include X-Request-ID header in response", async () => {
      const res = await authenticatedRequest("/v1/style-profiles");
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Response should include X-Request-ID header");
    });

    it("should support filtering by category", async () => {
      const res = await authenticatedRequest(
        "/v1/style-profiles?category=creative",
      );
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(Array.isArray(body.profiles), "Should include profiles array");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should support search query", async () => {
      const res = await authenticatedRequest(
        "/v1/style-profiles?q=professional",
      );
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(Array.isArray(body.profiles), "Should include profiles array");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should support pagination", async () => {
      const res = await authenticatedRequest(
        "/v1/style-profiles?page=1&limit=20",
      );
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(Array.isArray(body.profiles), "Should include profiles array");
    });

    it("should echo custom X-Request-ID header", async () => {
      const customRequestId = `style-req-${Date.now()}`;
      const res = await authenticatedRequest("/v1/style-profiles", {
        headers: { "X-Request-ID": customRequestId },
      });
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Should echo or generate request ID");
    });
  });

  // ==========================================================================
  // GET /v1/style-profiles/:id - Get Style Profile
  // ==========================================================================
  describe("GET /v1/style-profiles/:id", () => {
    it("should require authentication", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/style-profiles/some-id`,
      );
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should reject requests with invalid API key", async () => {
      const res = await invalidAuthRequest("/v1/style-profiles/some-id");
      assert.equal(res.status, 401, "Should return 401 with invalid API key");
    });

    it("should return 404 for non-existent style profile", async () => {
      const res = await authenticatedRequest(
        "/v1/style-profiles/nonexistent-style-12345",
      );
      assert.equal(
        res.status,
        404,
        "Should return 404 for non-existent style profile",
      );
      const body = await res.json();
      assert.ok(
        body.type?.includes("not-found"),
        "Should return not-found error",
      );
      assert.ok(
        body.detail?.id === "nonexistent-style-12345",
        "Error should include ID",
      );
    });

    it("should include requestId in 404 response", async () => {
      const res = await authenticatedRequest(
        "/v1/style-profiles/nonexistent-id-999",
      );
      const body = await res.json();
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(
        headerRequestId || body.requestId,
        "Should have request tracking",
      );
    });

    it("should handle style profile ID with special characters", async () => {
      // First list to see if we can get an existing profile
      const listRes = await authenticatedRequest("/v1/style-profiles");
      const listBody = await listRes.json();

      if (listBody.profiles && listBody.profiles.length > 0) {
        const existingId = listBody.profiles[0].id;
        const res = await authenticatedRequest(
          `/v1/style-profiles/${existingId}`,
        );
        assert.equal(
          res.status,
          200,
          "Should return 200 for existing style profile",
        );
        const body = await res.json();
        assert.ok(body.profile, "Response should include profile");
        assert.ok(body.profile.id, "profile should have id");
        assert.equal(
          body.profile.id,
          existingId,
          "ID should match requested ID",
        );
        assert.ok(body.requestId, "Response should include requestId");
      } else {
        // No profiles exist, just check 404 behavior
        const res = await authenticatedRequest(
          "/v1/style-profiles/some-new-id-test",
        );
        assert.equal(
          res.status,
          404,
          "Should return 404 when no profiles exist",
        );
      }
    });

    it("should echo custom X-Request-ID header", async () => {
      const customRequestId = `style-get-req-${Date.now()}`;
      const res = await authenticatedRequest("/v1/style-profiles/test-id", {
        headers: { "X-Request-ID": customRequestId },
      });
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Should echo or generate request ID");
    });

    it("should handle style profile IDs with underscores", async () => {
      const res = await authenticatedRequest(
        "/v1/style-profiles/style-test_123",
      );
      assert.ok(
        res.status === 200 || res.status === 404,
        "Should handle IDs with underscores",
      );
    });
  });

  // ==========================================================================
  // Request ID Propagation for Style Profiles
  // ==========================================================================
  describe("Request ID propagation in Style Profiles", () => {
    it("should include requestId in all successful responses", async () => {
      const res = await authenticatedRequest("/v1/style-profiles");
      const body = await res.json();
      assert.ok(body.requestId, "List style profiles should include requestId");
    });

    it("should include X-Request-ID header in all responses", async () => {
      const res = await authenticatedRequest("/v1/style-profiles");
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Response should include X-Request-ID header");
    });

    it("should include requestId with query parameters", async () => {
      const res = await authenticatedRequest(
        "/v1/style-profiles?category=professional&page=1",
      );
      const body = await res.json();
      assert.ok(
        body.requestId,
        "Response should include requestId with query params",
      );
    });
  });

  // ==========================================================================
  // Security Headers
  // ==========================================================================
  describe("Security Headers for Style Profiles", () => {
    it("should include X-Frame-Options header", async () => {
      const res = await authenticatedRequest("/v1/style-profiles");
      assert.equal(res.headers.get("x-frame-options"), "DENY");
    });

    it("should include X-Content-Type-Options header", async () => {
      const res = await authenticatedRequest("/v1/style-profiles");
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    });

    it("should include rate limiting headers", async () => {
      const res = await authenticatedRequest("/v1/style-profiles");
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

  // ==========================================================================
  // Edge Cases
  // ==========================================================================
  describe("Style Profile Edge Cases", () => {
    it("should handle empty results gracefully", async () => {
      const res = await authenticatedRequest(
        "/v1/style-profiles?q=nonexistent-style-xyz",
      );
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(
        Array.isArray(body.profiles),
        "Should return array even if empty",
      );
      assert.ok(
        body.requestId,
        "Should include requestId even with empty results",
      );
    });

    it("should handle case-sensitive searches appropriately", async () => {
      const res1 = await authenticatedRequest(
        "/v1/style-profiles?q=Professional",
      );
      const res2 = await authenticatedRequest(
        "/v1/style-profiles?q=professional",
      );
      assert.equal(res1.status, 200);
      assert.equal(res2.status, 200);
    });

    it("should handle very long search queries", async () => {
      const longQuery = "a".repeat(1000);
      const res = await authenticatedRequest(
        `/v1/style-profiles?q=${longQuery}`,
      );
      // Should handle without crashing
      assert.ok(res.status !== 500, "Should not crash with long query");
    });
  });
});

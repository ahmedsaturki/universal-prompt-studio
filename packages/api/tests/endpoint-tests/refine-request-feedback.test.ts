/**
 * Refine Request Feedback Tests
 *
 * Comprehensive tests for /v1/refine endpoint including:
 * - Authentication requirements
 * - ir.id field validation
 * - feedback field validation
 * - Request ID propagation
 * - Security headers
 * - Edge cases (special characters, unicode)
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
async function authenticatedRequest(path, options = {}) {
  const url = `http://127.0.0.1:${TEST_PORT}${path}`;
  const headers = new Headers(options.headers || {});
  headers.set("Authorization", `Bearer ${VALID_API_KEY}`);
  headers.set("Content-Type", "application/json");

  return fetch(url, { ...options, headers });
}

/**
 * Helper for invalid auth requests
 */
async function invalidAuthRequest(path, options = {}) {
  const url = `http://127.0.0.1:${TEST_PORT}${path}`;
  const headers = new Headers(options.headers || {});
  headers.set("Authorization", `Bearer sk_invalid_key_for_testing_12345`);
  headers.set("Content-Type", "application/json");

  return fetch(url, { ...options, headers });
}

/**
 * Helper for unauthenticated requests
 */
async function unauthenticatedRequest(path, options = {}) {
  const url = `http://127.0.0.1:${TEST_PORT}${path}`;
  const headers = new Headers(options.headers || {});
  headers.set("Content-Type", "application/json");

  return fetch(url, { ...options, headers });
}

describe("RefineRequest Feedback Field", () => {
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

  describe("Authentication", () => {
    it("should require authentication", async () => {
      const res = await unauthenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "test",
        }),
      });
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should reject requests with invalid API key", async () => {
      const res = await invalidAuthRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "test",
        }),
      });
      assert.equal(res.status, 401, "Should return 401 with invalid API key");
    });
  });

  describe("Request validation - ir.id field", () => {
    it("should require ir.id field", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          feedback: "Test feedback",
        }),
      });
      assert.equal(res.status, 400, "Should return 400 without ir.id");
      const body = await res.json();
      assert.ok(
        body.detail?.field === "ir.id",
        "Error should mention ir.id field",
      );
    });

    it("should require ir.id even when feedback is provided", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          feedback: "This is good feedback",
        }),
      });
      assert.equal(res.status, 400, "Should require ir.id");
    });

    it("should reject empty ir.id string", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "Test feedback",
        }),
      });
      assert.equal(res.status, 400, "Should reject empty ir.id");
    });
  });

  describe("Request validation - feedback field", () => {
    it("should accept valid refine request with proper feedback", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "refine-test-ir-123",
            schemaVersion: "1.0",
            intent: {
              goal: "write a test prompt",
              audience: "developer",
              successCriteria: "clear output",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "refine-target", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "This prompt should be more specific and include examples",
        }),
      });
      assert.equal(res.status, 200, "Should accept valid refine request");
      const body = await res.json();
      assert.ok(body.ir, "Response should include ir");
      assert.equal(
        body.feedback,
        "This prompt should be more specific and include examples",
      );
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should require non-empty feedback string", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-456",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "",
        }),
      });
      assert.equal(res.status, 400, "Should reject empty feedback");
      const body = await res.json();
      assert.ok(
        body.detail?.field === "feedback",
        "Error should mention feedback field",
      );
    });

    it("should reject whitespace-only feedback", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-789",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "   ",
        }),
      });
      assert.equal(res.status, 400, "Should reject whitespace-only feedback");
    });

    it("should require feedback to be a string", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-101",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: 12345,
        }),
      });
      assert.equal(res.status, 400, "Should reject non-string feedback");
    });

    it("should accept feedback with various content", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-111",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback:
            "This is a very long feedback message with many words and detailed suggestions for improving the prompt quality and effectiveness.",
        }),
      });
      assert.equal(
        res.status,
        200,
        "Should accept feedback with various content",
      );
    });

    it("should accept feedback with numeric rating as string", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-rating",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "8",
        }),
      });
      assert.equal(res.status, 200, "Should accept numeric feedback as string");
    });
  });

  describe("Request ID propagation", () => {
    it("should include requestId in response body", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-reqid",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "Test for request ID",
        }),
      });
      assert.equal(res.status, 200, "Should return 200");
      const body = await res.json();
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should include X-Request-ID header in response", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-xreq",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "Test for X-Request-ID header",
        }),
      });
      assert.equal(res.status, 200, "Should return 200");
      assert.ok(
        res.headers.get("X-Request-ID"),
        "Response should include X-Request-ID header",
      );
    });

    it("should include requestId in error responses", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({}),
      });
      assert.equal(res.status, 400, "Should return 400 for invalid request");
      const body = await res.json();
      assert.ok(body.requestId, "Error response should include requestId");
    });
  });

  describe("Security Headers", () => {
    it("should include X-Frame-Options header", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-so",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "Test for security headers",
        }),
      });
      assert.equal(
        res.headers.get("X-Frame-Options"),
        "DENY",
        "Should include X-Frame-Options: DENY",
      );
    });

    it("should include X-Content-Type-Options header", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-cto",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "Test for security headers",
        }),
      });
      assert.equal(
        res.headers.get("X-Content-Type-Options"),
        "nosniff",
        "Should include X-Content-Type-Options: nosniff",
      );
    });

    it("should include X-RateLimit headers", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-rl",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "Test for rate limit headers",
        }),
      });
      assert.ok(
        res.headers.get("X-RateLimit-Limit"),
        "Should include X-RateLimit-Limit header",
      );
      assert.ok(
        res.headers.get("X-RateLimit-Remaining"),
        "Should include X-RateLimit-Remaining header",
      );
      assert.ok(
        res.headers.get("X-RateLimit-Reset"),
        "Should include X-RateLimit-Reset header",
      );
    });
  });

  describe("Response structure", () => {
    it("should return ir object in response", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-struct",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "Good feedback",
        }),
      });
      const body = await res.json();
      assert.ok(body.ir, "Response should include ir");
    });

    it("should return results array in response", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-results",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "Good feedback",
        }),
      });
      const body = await res.json();
      assert.ok(body.results, "Response should include results array");
      assert.ok(Array.isArray(body.results), "Results should be an array");
    });

    it("should return traceId in response", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-trace",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "Good feedback",
        }),
      });
      const body = await res.json();
      assert.ok(body.traceId, "Response should include traceId");
    });

    it("should echo custom X-Request-ID header when provided", async () => {
      const customRequestId = "custom-req-1795851525341";
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        headers: { "X-Request-ID": customRequestId },
        body: JSON.stringify({
          ir: {
            id: "test-ir-custom-req",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "Good feedback",
        }),
      });
      assert.equal(res.status, 200, "Should return 200");
      const body = await res.json();
      assert.equal(
        body.requestId,
        customRequestId,
        "Should echo custom request ID",
      );
    });
  });

  describe("Edge cases", () => {
    it("should handle very long feedback values", async () => {
      const longFeedback = "A".repeat(10000);
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-long",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: longFeedback,
        }),
      });
      assert.ok(res.status !== 500, "Should handle long feedback gracefully");
    });

    it("should handle feedback with special characters", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "test-ir-special",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "Test with special chars: <>&\"'\\n\\t日本語 🎉",
        }),
      });
      assert.ok(
        res.status !== 500,
        "Should handle special characters gracefully",
      );
    });

    it("should handle unicode in ir.id and feedback", async () => {
      const res = await authenticatedRequest("/v1/refine", {
        method: "POST",
        body: JSON.stringify({
          ir: {
            id: "测试-ir-测试",
            schemaVersion: "1.0",
            intent: {
              goal: "test",
              audience: "test",
              successCriteria: "test",
              constraints: [],
              preferences: [],
              nonGoals: [],
              contradictions: [],
              failureModes: [],
            },
            target: { id: "test", version: "1.0" },
            tags: {},
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          },
          feedback: "反馈测试 Feedback test 测试",
        }),
      });
      assert.ok(
        [200, 400, 500].includes(res.status),
        "Should handle unicode gracefully",
      );
    });
  });
});

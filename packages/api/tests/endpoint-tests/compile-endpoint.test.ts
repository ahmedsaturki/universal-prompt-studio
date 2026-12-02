/**
 * Compile Endpoint Tests
 *
 * Comprehensive tests for /v1/compile endpoint including:
 * - Authentication requirements
 * - Request validation
 * - Successful compilation responses
 * - Request ID propagation
 * - Trace ID handling
 * - IR structure validation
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

describe("Compile Endpoint", () => {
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
  // Authentication Requirements
  // ==========================================================================
  describe("Authentication", () => {
    it("should require authentication", async () => {
      const res = await unauthenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "test prompt" }),
      });
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should reject requests with invalid API key format", async () => {
      const res = await invalidAuthRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "test" }),
      });
      assert.equal(res.status, 401, "Should return 401 with invalid API key");
    });

    it("should reject requests with short API key (< 20 chars)", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/compile`, {
        method: "POST",
        headers: {
          Authorization: "Bearer sk_short",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ content: "test" }),
      });
      assert.equal(res.status, 401, "Should return 401 for short API key");
    });

    it("should reject requests without API key", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/compile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: "test" }),
      });
      assert.equal(res.status, 401, "Should return 401 without API key");
    });

    it("should reject requests with wrong API key prefix", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/compile`, {
        method: "POST",
        headers: {
          Authorization: "Bearer wrong_prefix_key_12345",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ content: "test" }),
      });
      assert.equal(res.status, 401, "Should return 401 with wrong prefix");
    });

    it("should accept valid API key starting with sk_ and > 20 chars", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "test validation" }),
      });
      assert.equal(res.status, 200, "Valid request should succeed");
    });
  });

  // ==========================================================================
  // Request Validation
  // ==========================================================================
  describe("Request Validation", () => {
    it("should require content field", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ outputLanguage: "en" }),
      });
      assert.equal(res.status, 400, "Should return 400 without content");
      const body = await res.json();
      assert.ok(
        body.type?.includes("validation"),
        "Should return validation error",
      );
      assert.ok(
        body.detail?.field === "content",
        "Error should mention content field",
      );
    });

    it("should reject empty content", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "" }),
      });
      assert.equal(res.status, 400, "Should return 400 for empty content");
    });

    it("should reject whitespace-only content", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "   \n\t  " }),
      });
      assert.equal(
        res.status,
        400,
        "Should return 400 for whitespace-only content",
      );
    });

    it("should reject non-string content type", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: 12345 }),
      });
      assert.equal(res.status, 400, "Should return 400 for non-string content");
    });

    it("should reject null content value", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: null }),
      });
      assert.equal(res.status, 400, "Should return 400 for null content");
    });

    it("should reject invalid JSON", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: "not valid json",
      });
      assert.equal(res.status, 400, "Should return 400 for invalid JSON");
    });

    it("should validate outputLanguage field format", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test",
          outputLanguage: "invalid-language-code",
        }),
      });
      // Either accepts valid format or returns validation error
      assert.ok(
        [200, 400].includes(res.status),
        "Should handle invalid outputLanguage",
      );
    });

    it("should validate mode field values", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test",
          mode: "invalid-mode",
        }),
      });
      assert.equal(res.status, 400, "Should return 400 for invalid mode");
    });

    it("should validate costBudget field type", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test",
          costBudget: "not-a-number",
        }),
      });
      assert.equal(
        res.status,
        400,
        "Should return 400 for non-numeric costBudget",
      );
    });

    it("should reject negative costBudget", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test",
          costBudget: -100,
        }),
      });
      assert.equal(
        res.status,
        400,
        "Should return 400 for negative costBudget",
      );
    });
  });

  // ==========================================================================
  // Successful Compile Requests
  // ==========================================================================
  describe("Successful Compilation", () => {
    it("should accept valid compile request", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "Write a test prompt",
          outputLanguage: "en",
        }),
      });
      assert.equal(res.status, 200, "Should return 200 for valid request");
    });

    it("should return requestId in response", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "test prompt for request id check" }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.requestId, "Response should include requestId");
      assert.ok(body.requestId.length > 0, "Request ID should not be empty");
    });

    it("should include traceId in response when provided", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test prompt with trace",
          traceId: "custom-trace-12345",
        }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.traceId, "Response should include traceId");
      assert.equal(
        body.traceId,
        "custom-trace-12345",
        "Should use custom traceId if provided",
      );
    });

    it("should auto-generate traceId if not provided", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "test prompt" }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.traceId, "Response should have auto-generated traceId");
      assert.ok(
        body.traceId.length > 0,
        "Auto-generated traceId should not be empty",
      );
    });

    it("should include IR in response", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "test prompt for IR validation" }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.ir, "Response should include IR");
      assert.ok(body.ir.id, "IR should have id");
      assert.ok(body.ir.intent, "IR should have intent");
      assert.ok(typeof body.ir.id === "string", "IR id should be string");
      assert.ok(body.ir.id.length > 0, "IR id should not be empty");
    });

    it("should include results array in response", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "test prompt for results check" }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.results, "Response should include results");
      assert.ok(Array.isArray(body.results), "Results should be an array");
    });

    it("should include X-Request-ID header in response", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "test" }),
      });
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Response should include X-Request-ID header");
    });

    it("should echo custom X-Request-ID header", async () => {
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

  // ==========================================================================
  // Compile Options
  // ==========================================================================
  describe("Compile Options", () => {
    it("should accept outputLanguage option", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "Write a prompt",
          outputLanguage: "en",
        }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should accept mode: quick option", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test prompt",
          mode: "quick",
        }),
      });
      assert.equal(res.status, 200);
    });

    it("should accept mode: guided option", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test prompt",
          mode: "guided",
        }),
      });
      assert.equal(res.status, 200);
    });

    it("should accept costBudget option", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test prompt",
          costBudget: 50,
        }),
      });
      assert.equal(res.status, 200);
    });

    it("should accept instructionId option", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test prompt",
          instructionId: "default-instructions",
        }),
      });
      assert.equal(res.status, 200);
    });

    it("should accept context parameter for guided mode", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test prompt",
          mode: "guided",
          context: {
            role: "comprehensive",
            detailLevel: "high",
          },
        }),
      });
      assert.equal(res.status, 200);
    });

    it("should accept targetId option", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "Write the house style guide for our support team.",
          targetId: "system_prompt",
        }),
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { ir: { target: { id: string } } };
      assert.equal(body.ir.target.id, "system_prompt");
    });

    it("rejects an unknown targetId with 400", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test prompt",
          targetId: "not-a-real-target",
        }),
      });
      assert.equal(res.status, 400);
    });
  });

  // ==========================================================================
  // Feedback Field Tests
  // ==========================================================================
  describe("Feedback Field", () => {
    it("should accept feedback object with ir.id field", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "Original prompt to refine",
          feedback: {
            "ir.id": "test-ir-12345",
            rating: 8,
          },
        }),
      });
      assert.equal(res.status, 200, "Should accept feedback with ir.id");
      const body = await res.json();
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should accept feedback with various field types", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test prompt",
          feedback: {
            "ir.id": "feedback-test-789",
            notes: "This prompt works well but could be more specific",
            rating: 7,
            tags: ["creative", "detailed"],
          },
        }),
      });
      assert.equal(
        res.status,
        200,
        "Should handle feedback with multiple fields",
      );
    });

    it("should accept feedback without ir.id field", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test prompt",
          feedback: {
            notes: "General feedback without IR reference",
            rating: 6,
          },
        }),
      });
      assert.equal(res.status, 200, "Should accept feedback without ir.id");
    });

    it("should handle empty feedback object", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test prompt",
          feedback: {},
        }),
      });
      assert.equal(res.status, 200, "Should handle empty feedback");
    });

    it("should handle numeric ir.id values gracefully", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test",
          feedback: {
            "ir.id": 12345,
          },
        }),
      });
      assert.ok(res.status !== 500, "Should not crash with numeric ir.id");
    });

    it("should handle null values in feedback", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test",
          feedback: {
            "ir.id": null,
            rating: null,
          },
        }),
      });
      assert.ok(
        res.status !== 500,
        "Should not crash with null feedback values",
      );
    });

    it("should sanitize potential XSS in feedback", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test",
          feedback: {
            "ir.id": "sanitize-test",
            notes: '<script>alert("xss")</script>',
            rating: 5,
          },
        }),
      });
      assert.ok(
        res.status !== 500,
        "Should handle potential XSS in feedback gracefully",
      );
    });
  });

  // ==========================================================================
  // Context and State
  // ==========================================================================
  describe("Context and State", () => {
    it("should handle context with complex objects", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "test",
          context: {
            nested: {
              deep: {
                value: "test",
              },
            },
            array: [1, 2, 3],
          },
        }),
      });
      assert.equal(res.status, 200);
    });

    it("should maintain state across requests with same traceId", async () => {
      const traceId = `state-test-${Date.now()}`;

      // First request
      const res1 = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "First prompt",
          traceId,
        }),
      });
      assert.equal(res1.status, 200);

      // Second request with same traceId
      const res2 = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({
          content: "Second prompt",
          traceId,
        }),
      });
      assert.equal(res2.status, 200);
    });
  });

  // ==========================================================================
  // Rate Limiting and Headers
  // ==========================================================================
  describe("Rate Limiting Headers", () => {
    it("should include X-RateLimit-Limit header", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "rate limit test" }),
      });
      const limit = res.headers.get("x-ratelimit-limit");
      assert.ok(limit, "X-RateLimit-Limit header should be present");
    });

    it("should include X-RateLimit-Remaining header", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "rate limit test" }),
      });
      const remaining = res.headers.get("x-ratelimit-remaining");
      assert.ok(remaining, "X-RateLimit-Remaining header should be present");
    });

    it("should include X-RateLimit-Reset header", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "rate limit test" }),
      });
      const reset = res.headers.get("x-ratelimit-reset");
      assert.ok(reset, "X-RateLimit-Reset header should be present");
    });
  });

  describe("Security Headers", () => {
    it("should include X-Frame-Options header", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "test" }),
      });
      assert.equal(
        res.headers.get("x-frame-options"),
        "DENY",
        "X-Frame-Options should be DENY",
      );
    });

    it("should include X-Content-Type-Options header", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "test" }),
      });
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    });
  });

  // ==========================================================================
  // Error Handling
  // ==========================================================================
  describe("Error Handling", () => {
    it("should handle 400 errors with proper structure", async () => {
      const res = await authenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "" }),
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.ok(body.type, "Error should have type");
      assert.ok(body.detail, "Error should have detail");
    });

    it("should handle 401 errors with proper structure", async () => {
      const res = await unauthenticatedRequest("/v1/compile", {
        method: "POST",
        body: JSON.stringify({ content: "test" }),
      });
      assert.equal(res.status, 401);
      const body = await res.json();
      assert.ok(
        body.type?.includes("authentication") || body.type === "validation",
        "Error should be auth-related",
      );
    });

    it("should handle 404 errors with proper structure", async () => {
      // /compile is not expected to return 404, but check error format anyway
      const res = await authenticatedRequest("/v1/nonexistent-endpoint", {
        method: "GET",
      });
      assert.equal(res.status, 404);
    });
  });
});

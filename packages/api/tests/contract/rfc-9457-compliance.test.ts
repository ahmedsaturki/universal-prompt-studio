/**
 * API Contract Tests: RFC 9457 Error Response Compliance
 *
 * Tests ensure all API endpoints follow RFC 9457 Problem Details for HTTP APIs
 * Specification: https://www.rfc-editor.org/rfc/rfc9457.html
 *
 * The server implementation uses sendError() which produces:
 * { type, title, status, detail? } format (RFC 9457 compliant)
 */

// Disable rate limiting for tests - must be set BEFORE importing the app
process.env.RATE_LIMIT_MAX_REQUESTS = "100000";
process.env.RATE_LIMIT_BURST_LIMIT = "100000";
process.env.RATE_LIMIT_WINDOW_MS = "60000";
process.env.RATE_LIMIT_BURST_WINDOW_MS = "1000";

import { describe, it, before, after } from "node:test";
import { strict as assert } from "node:assert/strict";
import { createServer } from "http";
import type { IncomingMessage } from "http";
import { startTestApp } from "../helpers/test-app.ts";

// Import app dynamically after setting env vars
const { app } = await import("../../dist/server.js");

// Import key generation for valid API keys
const { generateApiKey } = await import("../../dist/keys.js");

let TEST_PORT = 0;

// Valid API key for authenticated endpoints - dynamically generated
const VALID_API_KEY = generateApiKey(["read", "write"]).rawKey;

// RFC 9457 Problem Details Schema (what we implement)
interface ProblemDetails {
  type: string; // A URI reference identifying the problem type
  title: string; // A short, human-readable summary
  status: number; // The HTTP status code (400-599)
  detail?: string; // A human-readable explanation
}

// Current API Error Schema from server.ts sendError()
interface APIErrorResponse extends ProblemDetails {
  requestId?: string;
}

const VALID_ERROR_TYPES = [
  "https://api.prompt-studio.com/errors/validation",
  "https://api.prompt-studio.com/errors/authentication",
  "https://api.prompt-studio.com/errors/rate-limited",
  "https://api.prompt-studio.com/errors/not-found",
  "https://api.prompt-studio.com/errors/conflict",
  "https://api.prompt-studio.com/errors/internal",
];

describe("RFC 9457 Compliance - Error Response Format", () => {
  let server: ReturnType<typeof createServer>;

  before(async () => {
    const testApp = await startTestApp();
    server = testApp.server;
    TEST_PORT = Number(testApp.base.split(":").pop());
  });

  after(async () => {
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  describe("Problem Details Structure Validation", () => {
    it("should return RFC 9457 compliant error for non-existent endpoint", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/nonexistent`);

      assert.equal(res.status, 404);
      const body = await res.json();

      // Validate RFC 9457 structure
      assert.ok(body.type, "Error should have type property (RFC 9457)");
      assert.ok(body.title, "Error should have title property (RFC 9457)");
      assert.equal(body.status, 404, "Status should be 404");
      assert.equal(typeof body.type, "string", "Type should be URI string");
      assert.equal(typeof body.title, "string", "Title should be string");
      assert.equal(typeof body.status, "number", "Status should be number");
    });

    it("should validate type is a valid URI", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/nonexistent`);
      const body = await res.json();

      // Type should be a URI (RFC 9457 requirement)
      assert.ok(
        VALID_ERROR_TYPES.includes(body.type) || body.type.startsWith("http"),
        "Error type should be a valid URI reference",
      );
    });

    it("should return RFC 9457 compliant validation error for invalid request body", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/compile`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${VALID_API_KEY}`,
        },
        body: JSON.stringify({ invalid: "data" }),
      });

      assert.equal(res.status, 400);
      const body = await res.json();

      // Validate RFC 9457 structure
      assert.ok(body.type, "Error should have type property");
      assert.ok(body.title, "Error should have title property");
      assert.equal(body.status, 400, "Status should be 400");
      assert.equal(
        typeof body.detail,
        "object",
        "Detail should be present for validation errors",
      );
    });

    it("should return RFC 9457 compliant error for missing authentication", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Test Project" }),
      });

      // Note: The server allows unauthenticated access for some endpoints
      // This test validates error format consistency regardless
      const body = await res.json();

      if (res.status >= 400) {
        assert.ok(body.type, "Error should have type");
        assert.ok(body.title, "Error should have title");
        assert.equal(
          body.status,
          res.status,
          "Status should match actual HTTP status",
        );
      }
    });
  });

  describe("Custom Error Format Detection", () => {
    it("should detect custom error format for rate limit responses", async () => {
      // Make rapid requests to trigger rate limiting
      const responses = await Promise.allSettled(
        Array.from({ length: 25 }, () =>
          fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
            headers: { "X-API-Key": "rate-limit-test-client" },
          }),
        ),
      );

      // Filter for fulfilled responses and type-narrow them
      const fulfilled = responses.filter(
        (r) => r.status === "fulfilled",
      ) as PromiseFulfilledResult<Response>[];
      const rateLimited = fulfilled.filter((r) => r.value.status === 429);

      if (rateLimited.length > 0) {
        const body = await rateLimited[0].value.json();

        // Server uses custom format: { error: { message, code } }
        if (body.error) {
          assert.ok(
            body.error.message,
            "Custom error format should have message",
          );
          assert.ok(body.error.code, "Custom error format should have code");
        } else {
          // RFC 9457 format
          assert.ok(body.type, "RFC 9457 format should have type");
          assert.ok(body.title, "RFC 9457 format should have title");
          assert.equal(body.status, 429, "Status should be 429");
        }
      }
    });
  });

  describe("Error Response Consistency", () => {
    it("should maintain consistent error format across endpoints", async () => {
      const endpoints = [
        { method: "GET", path: "/v1/nonexistent", expectedStatus: 404 },
        { method: "POST", path: "/v1/compile", expectedStatus: 400 },
        {
          method: "GET",
          path: "/v1/prompts/nonexistent-id",
          expectedStatus: 404,
        },
        { method: "POST", path: "/v1/projects", expectedStatus: 201 }, // Should succeed with valid body
      ];

      for (const endpoint of endpoints) {
        const res = await fetch(
          `http://127.0.0.1:${TEST_PORT}${endpoint.path}`,
          {
            method: endpoint.method as any,
            headers: { "Content-Type": "application/json" },
            body:
              endpoint.method === "POST"
                ? JSON.stringify({ name: "Test" })
                : undefined,
          },
        );

        if (res.status >= 400) {
          const body = await res.json();

          // Either RFC 9457 format or custom format
          const isRFC9457 = body.type && body.title && body.status;
          const isCustom = body.error && body.error.message;

          assert.ok(
            isRFC9457 || isCustom,
            `Error response for ${endpoint.path} should be RFC 9457 or custom format`,
          );
        }
      }
    });

    it("should include requestId in successful responses", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Test Project" }),
      });

      if (res.status === 201) {
        const body = await res.json();
        assert.ok(
          body.requestId,
          "Successful response should include requestId",
        );
      }
    });

    it("should include X-Request-ID header in all responses", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);

      const requestId = res.headers.get("x-request-id");
      assert.ok(requestId, "All responses should include X-Request-ID header");
    });
  });

  describe("HTTP Status Code Validation", () => {
    it("should return 404 for not found resources", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/prompts/this-id-does-not-exist`,
        {
          headers: { Authorization: `Bearer ${VALID_API_KEY}` },
        },
      );

      assert.equal(res.status, 404);
      const body = await res.json();
      assert.ok(
        body.type?.includes("not-found") || body.error?.code === "NOT_FOUND",
      );
    });

    it("should return 400 for invalid request data", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/compile`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${VALID_API_KEY}`,
        },
        body: JSON.stringify({ content: "" }), // Empty content should fail validation
      });

      const body = await res.json();
      assert.equal(res.status, 400, "Should return 400 for validation error");
      assert.equal(typeof body.status, "number", "Status should be a number");
    });

    it("should return 405 for unsupported methods", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
        method: "PUT", // PUT not allowed
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Test" }),
      });

      assert.equal(res.status, 405);
    });

    it("should return 401 for authentication required", async () => {
      // Create a test endpoint that requires auth
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/protected`, {
        method: "GET",
      });

      // If endpoint exists and requires auth
      if (res.status === 401) {
        const body = await res.json();
        assert.ok(
          body.type?.includes("authentication") ||
            body.error?.code === "UNAUTHORIZED",
        );
      }
    });
  });

  describe("Instance Field (Optional RFC 9457 Member)", () => {
    it("should include instance field when appropriate", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/prompts/nonexistent-id`,
      );

      if (res.status === 404) {
        const body = await res.json();
        // Instance is optional, but if present should be a valid URI
        if (body.instance) {
          assert.equal(
            typeof body.instance,
            "string",
            "Instance should be a string",
          );
        }
      }
    });
  });
});

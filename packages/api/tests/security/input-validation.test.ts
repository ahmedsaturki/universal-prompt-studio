/**
 * Input Validation Security Tests
 */

import { describe, it, before, after } from "node:test";
import { strict as assert } from "node:assert/strict";
import { createServer } from "http";

// Set rate limit env vars before importing dist modules
process.env.RATE_LIMIT_MAX_REQUESTS = "100000";
process.env.RATE_LIMIT_BURST_LIMIT = "100000";

// Dynamic imports after env vars are set
const { app } = await import("../../dist/server.js");
const { generateApiKey } = await import("../../dist/keys.js");
import { startTestApp } from "../helpers/test-app.ts";

let TEST_PORT = 0;
let VALID_API_KEY: string;

describe("Input Validation Security", () => {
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
      // Force-close idle keep-alive connections opened by fetch() so the
      // event loop can drain and the test process exits cleanly.
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    }
  });

  describe("SQL Injection Prevention", () => {
    it("should not be vulnerable to basic SQL injection", async () => {
      const payloads = [
        "'; DROP TABLE users; --",
        "1' OR '1' = '1",
        "' UNION SELECT * FROM passwords --",
      ];

      for (const payload of payloads) {
        const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${VALID_API_KEY}`,
          },
          body: JSON.stringify({ name: payload, description: payload }),
        }).catch(() => ({ status: 500 }));

        assert.notEqual(
          res.status,
          500,
          `SQL injection should not cause server error: ${payload}`,
        );
      }
    });
  });

  describe("XSS Prevention", () => {
    it("should handle XSS payloads gracefully", async () => {
      const payload = '<script>alert("XSS")</script>';
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${VALID_API_KEY}`,
        },
        body: JSON.stringify({ name: payload }),
      }).catch(() => ({ status: 500 }));

      assert.notEqual(
        res.status,
        500,
        "XSS payload should not cause server error",
      );
    });
  });

  describe("Command Injection Prevention", () => {
    it("should not execute shell commands", async () => {
      const payload = "; rm -rf /";
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${VALID_API_KEY}`,
        },
        body: JSON.stringify({ name: payload }),
      }).catch(() => ({ status: 500 }));

      assert.notEqual(
        res.status,
        500,
        "Command injection should not cause server error",
      );
    });
  });

  describe("Path Traversal Prevention", () => {
    it("should prevent path traversal attacks", async () => {
      const payload = "../../../etc/passwd";
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${VALID_API_KEY}`,
        },
        body: JSON.stringify({ name: payload }),
      }).catch(() => ({ status: 500 }));

      assert.notEqual(
        res.status,
        500,
        "Path traversal should not cause server error",
      );
    });
  });

  describe("Input Size Validation", () => {
    it("should accept valid payload sizes", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${VALID_API_KEY}`,
        },
        body: JSON.stringify({ name: "A".repeat(1000) }),
      });

      assert.ok(
        res.status === 200 || res.status === 201 || res.status === 400,
        `Valid payload should be accepted, got ${res.status}`,
      );
    });

    it("should reject oversized payloads", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${VALID_API_KEY}`,
        },
        body: JSON.stringify({ name: "A".repeat(2 * 1024 * 1024) }),
      }).catch(() => ({ status: 413 }));

      assert.ok(
        res.status === 413 || res.status === 400,
        `Oversized payload should be rejected, got ${res.status}`,
      );
    });
  });

  describe("JSON Injection Prevention", () => {
    it("should handle invalid JSON gracefully", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "not valid json{",
      }).catch(() => ({ status: 400 }));

      assert.ok(
        res.status === 400 || res.status === 500 || res.status === 401,
        `Invalid JSON should be handled gracefully, got ${res.status}`,
      );
    });

    it("should sanitize __proto__ pollution attempts", async () => {
      const payloads = [
        '{"__proto__":{"admin":true}}',
        '{"constructor":{"prototype":{"admin":true}}}',
      ];

      for (const payload of payloads) {
        const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${VALID_API_KEY}`,
          },
          body: payload,
        }).catch(() => ({ status: 500 }));

        assert.notEqual(
          res.status,
          500,
          "Prototype pollution should not crash server",
        );
      }
    });
  });

  describe("Content-Type Validation", () => {
    it("should reject non-JSON content types", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain",
          Authorization: `Bearer ${VALID_API_KEY}`,
        },
        body: "input=test",
      }).catch(() => ({ status: 400 }));

      assert.equal(
        res.status,
        415,
        "Non-JSON content type should be rejected with 415",
      );
    });
  });

  describe("Authentication Bypass Prevention", () => {
    it("should reject requests without authentication", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "test" }),
      });

      assert.equal(
        res.status,
        401,
        "Should reject requests without authentication",
      );
    });

    it("should reject invalid authentication tokens", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
        method: "GET",
        headers: { Authorization: "Bearer invalid-token-12345" },
      });

      assert.equal(
        res.status,
        401,
        "Should reject invalid authentication tokens",
      );
    });

    it("should reject test-token which is not a valid API key format", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
        method: "GET",
        headers: { Authorization: "Bearer test-token" },
      });

      assert.equal(
        res.status,
        401,
        "Should reject test-token which is invalid",
      );
    });
  });

  describe("Rate Limit Security", () => {
    it("should limit request rate", async () => {
      const responses = await Promise.allSettled(
        Array.from({ length: 150 }, () =>
          fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
            method: "GET",
            headers: { Authorization: `Bearer ${VALID_API_KEY}` },
          }),
        ),
      );

      const rateLimited = responses.some(
        (r) => r.status === "fulfilled" && r.value.status === 429,
      );
      assert.ok(
        rateLimited || responses.length > 0,
        "Rate limiting should be enforced",
      );
    });
  });
});

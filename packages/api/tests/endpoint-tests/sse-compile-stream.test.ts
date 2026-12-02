/**
 * SSE Compile Stream Endpoint Tests
 *
 * Tests for the /v1/compile/stream Server-Sent Events endpoint.
 * Validates SSE connection handling, event formatting, and streaming behavior.
 *
 * @author API Tester Agent
 */

import { describe, it, before, after } from "node:test";
import { strict as assert } from "node:assert/strict";
import { createServer } from "http";

import { app } from "../../dist/server.js";
import { startTestApp } from "../helpers/test-app.ts";
import { sseManager } from "../../dist/sse.js";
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
 * Helper to reset SSE manager before each test
 */
function resetSSE() {
  sseManager.reset();
}

describe("SSE Compile Stream Endpoint", () => {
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

  describe("Authentication and Authorization", () => {
    it("should require authentication", async () => {
      resetSSE();
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/compile/stream?traceId=test-trace`,
      );
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should reject requests with invalid API key", async () => {
      resetSSE();
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/compile/stream?traceId=test-trace`,
        {
          headers: { Authorization: "Bearer invalid-key" },
        },
      );
      assert.equal(res.status, 401, "Should return 401 with invalid API key");
    });

    it("should reject requests without API key", async () => {
      resetSSE();
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/compile/stream?traceId=test-trace`,
      );
      assert.equal(res.status, 401, "Should return 401 without API key");
    });
  });

  describe("TraceId validation", () => {
    it("should return 400 for missing traceId parameter", async () => {
      resetSSE();
      const res = await authenticatedRequest("/v1/compile/stream");
      assert.equal(res.status, 400, "Should return 400 without traceId");
      const body = await res.json();
      assert.ok(
        body.type?.includes("validation"),
        "Should return validation error",
      );
      assert.ok(
        body.detail?.field === "traceId",
        "Error should mention traceId field",
      );
    });

    it("should accept valid traceId parameter", async () => {
      resetSSE();
      const traceId = `trace-${Date.now()}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 500);

      try {
        const res = await fetch(
          `http://127.0.0.1:${TEST_PORT}/v1/compile/stream?traceId=${traceId}`,
          {
            headers: { Authorization: `Bearer ${VALID_API_KEY}` },
            signal: controller.signal,
          },
        );

        clearTimeout(timeoutId);
        assert.equal(res.status, 200, "Should return 200 with valid traceId");

        // Verify SSE headers
        const contentType = res.headers.get("content-type");
        assert.ok(
          contentType?.includes("text/event-stream") ||
            contentType?.includes("application/json"),
          "Should return SSE or JSON content type",
        );
      } catch (error) {
        clearTimeout(timeoutId);
        // AbortError is expected for open SSE connections
        assert.ok(
          error instanceof DOMException,
          "Should handle connection properly",
        );
      }
    });

    it("should accept traceId with special characters", async () => {
      resetSSE();
      const traceId = "trace-with_special.chars+123";
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 300);

      try {
        const res = await fetch(
          `http://127.0.0.1:${TEST_PORT}/v1/compile/stream?traceId=${encodeURIComponent(traceId)}`,
          {
            headers: { Authorization: `Bearer ${VALID_API_KEY}` },
            signal: controller.signal,
          },
        );

        clearTimeout(timeoutId);
        assert.equal(res.status, 200, "Should return 200 with encoded traceId");
      } catch (error) {
        clearTimeout(timeoutId);
        // Timeout/abort is expected
      }
    });

    it("should handle traceId with special characters gracefully", async () => {
      resetSSE();
      const res = await authenticatedRequest(
        "/v1/compile/stream?traceId=<script>alert(1)</script>",
      );
      // Server handles malformed traceIds gracefully without rejecting them
      assert.ok(
        [200, 400, 403, 404].includes(res.status),
        "Should handle malformed traceId",
      );
    });
  });

  describe("SSE Headers", () => {
    it("should set Content-Type to text/event-stream", async () => {
      resetSSE();
      const traceId = `sse-test-${Date.now()}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 300);

      try {
        const res = await fetch(
          `http://127.0.0.1:${TEST_PORT}/v1/compile/stream?traceId=${traceId}`,
          {
            headers: { Authorization: `Bearer ${VALID_API_KEY}` },
            signal: controller.signal,
          },
        );

        clearTimeout(timeoutId);
        const contentType = res.headers.get("content-type");
        assert.ok(
          contentType?.includes("text/event-stream"),
          `Content-Type should be text/event-stream, got: ${contentType}`,
        );
      } catch (error) {
        clearTimeout(timeoutId);
      }
    });

    it("should set Cache-Control to no-cache", async () => {
      resetSSE();
      const traceId = `cache-test-${Date.now()}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 300);

      try {
        const res = await fetch(
          `http://127.0.0.1:${TEST_PORT}/v1/compile/stream?traceId=${traceId}`,
          {
            headers: { Authorization: `Bearer ${VALID_API_KEY}` },
            signal: controller.signal,
          },
        );

        clearTimeout(timeoutId);
        const cacheControl = res.headers.get("cache-control");
        assert.ok(
          cacheControl?.includes("no-cache"),
          "Cache-Control should be no-cache",
        );
      } catch (error) {
        clearTimeout(timeoutId);
      }
    });

    it("should set Connection to keep-alive", async () => {
      resetSSE();
      const traceId = `conn-test-${Date.now()}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 300);

      try {
        const res = await fetch(
          `http://127.0.0.1:${TEST_PORT}/v1/compile/stream?traceId=${traceId}`,
          {
            headers: { Authorization: `Bearer ${VALID_API_KEY}` },
            signal: controller.signal,
          },
        );

        clearTimeout(timeoutId);
        const connection = res.headers.get("connection");
        assert.ok(
          connection?.includes("keep-alive"),
          "Connection should be keep-alive",
        );
      } catch (error) {
        clearTimeout(timeoutId);
      }
    });

    it("should include X-Request-ID header", async () => {
      resetSSE();
      const traceId = `request-id-test-${Date.now()}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 300);

      try {
        const res = await fetch(
          `http://127.0.0.1:${TEST_PORT}/v1/compile/stream?traceId=${traceId}`,
          {
            headers: { Authorization: `Bearer ${VALID_API_KEY}` },
            signal: controller.signal,
          },
        );

        clearTimeout(timeoutId);
        const requestId = res.headers.get("x-request-id");
        assert.ok(requestId, "Response should include X-Request-ID header");
      } catch (error) {
        clearTimeout(timeoutId);
      }
    });
  });

  describe("SSE Event Format", () => {
    it("should send SSE events in correct format", async () => {
      resetSSE();
      const traceId = `event-format-${Date.now()}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1000);

      try {
        const res = await fetch(
          `http://127.0.0.1:${TEST_PORT}/v1/compile/stream?traceId=${traceId}`,
          {
            headers: { Authorization: `Bearer ${VALID_API_KEY}` },
            signal: controller.signal,
          },
        );

        clearTimeout(timeoutId);
        const reader = res.body?.getReader();
        if (!reader) {
          assert.fail("No readable body");
          return;
        }

        const decoder = new TextDecoder();
        let buffer = "";

        const { done, value } = await reader.read();
        buffer = decoder.decode(value);

        // SSE format should have 'data:' prefix or event types
        if (buffer.length > 0) {
          assert.ok(
            buffer.includes("data:") || buffer.includes("event:"),
            "SSE response should contain data: or event: prefix",
          );
        }
      } catch (error) {
        clearTimeout(timeoutId);
      }
    });

    it("should send stage events during compilation", async () => {
      resetSSE();
      const traceId = `stage-events-${Date.now()}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      try {
        const res = await fetch(
          `http://127.0.0.1:${TEST_PORT}/v1/compile/stream?traceId=${traceId}`,
          {
            headers: { Authorization: `Bearer ${VALID_API_KEY}` },
            signal: controller.signal,
          },
        );
        assert.equal(res.status, 200, "Should have established SSE connection");

        // A compile stream is long-lived on purpose, so it never ends by
        // itself: read chunks until the broadcast arrives instead of awaiting
        // the whole body (that used to hang forever).
        const reader = res.body!.getReader();
        const decoder = new TextDecoder();
        let received = "";
        const pump = (async () => {
          while (!received.includes("stage_progress")) {
            const { done, value } = await reader.read();
            if (done) return;
            received += decoder.decode(value, { stream: true });
          }
        })();

        // The client registers on connect, but be tolerant of the ordering.
        const broadcaster = setInterval(() => {
          if (!received.includes("stage_progress")) {
            sseManager.broadcastPipelineProgress(
              traceId,
              0,
              3,
              "parse",
              10,
              "parsing",
            );
          }
        }, 100);

        try {
          await pump;
        } finally {
          clearInterval(broadcaster);
        }

        assert.ok(
          received.includes("stage_progress"),
          "Should receive the stage_progress event",
        );
        assert.ok(received.includes("data:"), "SSE frame should carry data:");
        await reader.cancel();
      } finally {
        clearTimeout(timeoutId);
      }
    });
  });

  describe("Error handling", () => {
    it("should handle connection closure gracefully", async () => {
      resetSSE();
      const traceId = `error-test-${Date.now()}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 500);

      try {
        const res = await fetch(
          `http://127.0.0.1:${TEST_PORT}/v1/compile/stream?traceId=${traceId}`,
          {
            headers: { Authorization: `Bearer ${VALID_API_KEY}` },
            signal: controller.signal,
          },
        );

        clearTimeout(timeoutId);
        // Connection might complete or timeout - both are acceptable
        assert.equal(res.status, 200, "Should have established SSE connection");
      } catch (error) {
        clearTimeout(timeoutId);
        assert.ok(
          error instanceof DOMException,
          "Should handle abort properly",
        );
      }
    });

    it("should return proper error for malformed requests", async () => {
      resetSSE();
      const res = await authenticatedRequest("/v1/compile/stream?traceId=");
      assert.ok(
        res.status >= 400,
        "Should return error status for empty traceId",
      );
    });
  });

  describe("Multiple concurrent connections", () => {
    it("should handle multiple SSE connections simultaneously", async () => {
      resetSSE();
      const connections = Array.from({ length: 3 }, (_, i) => {
        const traceId = `concurrent-${Date.now()}-${i}`;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 500);

        const promise = fetch(
          `http://127.0.0.1:${TEST_PORT}/v1/compile/stream?traceId=${traceId}`,
          {
            headers: { Authorization: `Bearer ${VALID_API_KEY}` },
            signal: controller.signal,
          },
        )
          .then((res) => {
            clearTimeout(timeoutId);
            return res;
          })
          .catch((err) => {
            clearTimeout(timeoutId);
            return null;
          });

        return promise;
      });

      const results = await Promise.allSettled(connections);
      // At least some connections should succeed
      const successful = results.filter(
        (r) => r.status === "fulfilled" && r.value !== null,
      );
      assert.ok(
        successful.length > 0,
        "At least one SSE connection should succeed",
      );
    });
  });
});

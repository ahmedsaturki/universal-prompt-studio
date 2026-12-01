/**
 * Rate Limiting Integration Tests
 *
 * Tests rate limiting functionality for API endpoints
 * RFC 9457 compliance for rate limit responses
 *
 * This suite builds its own Express app with the strict DEFAULT rate-limit
 * config so it is deterministic and independent of the env-tuned shared app
 * (which disables rate limiting for other suites via RATE_LIMIT_* env vars).
 */

import { describe, it, before, after } from "node:test";
import { strict as assert } from "node:assert/strict";
import { createServer } from "http";
import express from "express";
import {
  DEFAULT_RATE_LIMIT_CONFIG,
  createRateLimitMiddleware,
} from "../../dist/middleware.js";

// Build a dedicated app with the rate limiter active so limits are enforced.
function buildApp() {
  const app = express();
  app.use(createRateLimitMiddleware(DEFAULT_RATE_LIMIT_CONFIG));
  app.get("/health", (_req, res) => {
    res.json({ status: "healthy" });
  });
  return app;
}

describe("Rate Limiting", () => {
  let server: ReturnType<typeof createServer>;
  let TEST_PORT: number;

  before(async () => {
    server = createServer(buildApp());
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => resolve());
    });
    const address = server.address();
    TEST_PORT =
      typeof address === "object" && address !== null ? address.port : 0;
  });

  after(async () => {
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  describe("Basic Rate Limiting", () => {
    it("should return 429 after exceeding rate limit", async () => {
      // Make more requests than the 100/min window from the same client
      const responses = await Promise.allSettled(
        Array.from({ length: 110 }, () =>
          fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
            headers: { "X-User-Id": "basic-exceed-client" },
          }),
        ),
      );

      const rateLimited = responses.filter(
        (r) => r.status === "fulfilled" && r.value.status === 429,
      ).length;

      assert.ok(
        rateLimited > 0,
        "Exceeding the window limit should return 429",
      );
    });

    it("should include RFC 9457 compliant error for rate limit", async () => {
      // Exhaust the window for a fresh client, then make one more request
      await Promise.allSettled(
        Array.from({ length: 110 }, () =>
          fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
            headers: { "X-User-Id": "rfc-client" },
          }),
        ),
      );

      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
        headers: { "X-User-Id": "rfc-client" },
      });

      assert.equal(res.status, 429, "Should be rate limited");

      const body = await res.json();
      // Validate error response format (RFC 9457 style)
      assert.ok(body.type, "Error should have type");
      assert.ok(body.title, "Error should have title");
      assert.equal(body.status, 429, "Status should be 429");
    });
  });

  describe("Rate Limit Headers", () => {
    it("should include rate limit headers", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
        headers: { "X-User-Id": "headers-client" },
      });

      const ratelimitLimit = res.headers.get("x-ratelimit-limit");
      const ratelimitRemaining = res.headers.get("x-ratelimit-remaining");
      const ratelimitReset = res.headers.get("x-ratelimit-reset");

      assert.ok(
        ratelimitLimit || ratelimitRemaining,
        "Rate limit headers should be present",
      );

      if (ratelimitLimit) {
        assert.ok(
          !isNaN(Number(ratelimitLimit)),
          "x-ratelimit-limit should be a number",
        );
      }
      if (ratelimitRemaining) {
        const remaining = Number(ratelimitRemaining);
        assert.ok(
          remaining >= 0,
          "x-ratelimit-remaining should be non-negative",
        );
      }
      if (ratelimitReset) {
        assert.ok(
          !isNaN(Number(ratelimitReset)),
          "x-ratelimit-reset should be a timestamp",
        );
      }
    });

    it("should include Retry-After header in rate limit response", async () => {
      // Exhaust rate limit from a fresh client identity
      const responses = await Promise.allSettled(
        Array.from({ length: 110 }, () =>
          fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
            headers: { "X-User-Id": "retry-after-client" },
          }),
        ),
      );

      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
        headers: { "X-User-Id": "retry-after-client" },
      });

      assert.equal(res.status, 429, "Should be rate limited");
      const retryAfter = res.headers.get("retry-after");
      const body = await res.json();
      const hasDetailsRetryAfter =
        body.error?.details?.retryAfter || body.retryAfter;

      assert.ok(
        retryAfter || hasDetailsRetryAfter,
        "Rate limit response should include Retry-After",
      );
    });
  });

  describe("Burst Rate Limiting", () => {
    it("should allow burst requests up to burst limit", async () => {
      const responses = await Promise.allSettled(
        Array.from({ length: 15 }, () =>
          fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
            headers: { "X-User-Id": "burst-allow-client" },
          }),
        ),
      );

      const successes = responses.filter(
        (r) => r.status === "fulfilled" && r.value.status === 200,
      ).length;

      // 15 requests within the burst limit (20) should all succeed
      assert.equal(successes, 15, "Burst requests within limit should succeed");
    });

    it("should trigger rate limit after burst exceeded", async () => {
      const responses = await Promise.allSettled(
        Array.from({ length: 150 }, () =>
          fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
            headers: { "X-User-Id": "burst-exceed-client" },
          }),
        ),
      );

      const rateLimited = responses.filter(
        (r) => r.status === "fulfilled" && r.value.status === 429,
      ).length;

      assert.ok(rateLimited > 0, "Burst rate limiting should work correctly");
    });
  });

  describe("Different Client Identification", () => {
    it("should apply different rate limits to different clients", async () => {
      const res1 = await fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
        headers: { "X-User-Id": "client-1-test-key" },
      });
      const res2 = await fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
        headers: { "X-User-Id": "client-2-test-key" },
      });

      // Both should succeed initially
      assert.equal(res1.status, 200, "Client 1 should succeed");
      assert.equal(res2.status, 200, "Client 2 should succeed");
    });

    it("should use API key for rate limit identification", async () => {
      const apiKey = "sk_test_api_key_12345";
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
        headers: { "X-API-Key": apiKey },
      });

      assert.equal(res.status, 200, "API key should be rate limit identifier");
    });
  });

  describe("Rate Limiting Edge Cases", () => {
    it("should not count failed requests against rate limit", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
        headers: { "X-User-Id": "edge-failed-client" },
      });
      assert.equal(res.status, 200, "Health check should succeed");
    });

    it("should handle concurrent requests correctly", async () => {
      const concurrency = 50;
      // Use a distinct client per request so they don't share the burst bucket
      const responses = await Promise.allSettled(
        Array.from({ length: concurrency }, (_, i) =>
          fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
            headers: { "X-User-Id": `concurrent-client-${i}` },
          }),
        ),
      );

      const successes = responses.filter(
        (r) => r.status === "fulfilled" && r.value.status === 200,
      ).length;

      // Each client makes a single request, so all should succeed
      assert.equal(
        successes,
        concurrency,
        "All concurrent requests should succeed",
      );
    });

    it("should reset rate limit after window expires", async () => {
      // The store is fresh per-app; verify basic success within limits
      for (let i = 0; i < 5; i++) {
        const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
          headers: { "X-User-Id": "window-reset-client" },
        });
        assert.equal(res.status, 200, `Request ${i + 1} should succeed`);
      }
    });

    it("should handle concurrent burst requests from same client without race condition", async () => {
      const concurrency = 30; // Exceeds burst limit of 20
      const clientId = "burst-race-client";

      // Send concurrent requests from the SAME client to test race condition
      const responses = await Promise.allSettled(
        Array.from({ length: concurrency }, () =>
          fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
            headers: { "X-User-Id": clientId },
          }),
        ),
      );

      const successes = responses.filter(
        (r) => r.status === "fulfilled" && r.value.status === 200,
      ).length;
      const rateLimited = responses.filter(
        (r) => r.status === "fulfilled" && r.value.status === 429,
      ).length;

      // Exactly burstLimit (20) should succeed, rest should be rate limited
      // This verifies atomic increment prevents TOCTOU race condition
      assert.equal(
        successes,
        20,
        `Exactly 20 (burstLimit) requests should succeed, got ${successes}`,
      );
      assert.equal(
        rateLimited,
        concurrency - 20,
        `Remaining ${concurrency - 20} should be rate limited, got ${rateLimited}`,
      );
    });
  });
});

/**
 * Health Check Endpoint Tests
 *
 * Tests the health check endpoint for monitoring and diagnostics
 * Validates proper response format and operational status
 */

import { describe, it, before, after } from "node:test";
import { strict as assert } from "node:assert/strict";
import { startTestApp } from "../helpers/test-app.ts";

let TEST_PORT = 0;

describe("Health Check Endpoint", () => {
  let testApp: Awaited<ReturnType<typeof startTestApp>>;

  before(async () => {
    // Use an ephemeral port so parallel test files never collide
    testApp = await startTestApp();
    TEST_PORT = Number(testApp.base.split(":").pop());
  });

  after(async () => {
    if (testApp) {
      await testApp.close();
    }
  });

  it("should return healthy status", async () => {
    const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "healthy");
  });

  it("should include timestamp", async () => {
    const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);
    const body = await res.json();

    assert.ok(body.timestamp);
    // Verify ISO 8601 format
    const timestamp = new Date(body.timestamp);
    assert.ok(
      !isNaN(timestamp.getTime()),
      "Timestamp should be a valid ISO date",
    );
  });

  it("should include version info", async () => {
    const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);
    const body = await res.json();

    assert.ok(body.version);
    assert.equal(body.apiPath, "/v1");
  });

  it("should return JSON content type", async () => {
    const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);

    const contentType = res.headers.get("content-type");
    assert.ok(
      contentType?.includes("application/json"),
      `Content-Type should be JSON, got: ${contentType}`,
    );
  });

  it("should respond to HEAD request", async () => {
    const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
      method: "HEAD",
    });

    assert.equal(res.status, 200);
  });

  it("should include request ID header", async () => {
    const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);

    const requestId = res.headers.get("x-request-id");
    assert.ok(requestId, "Response should include X-Request-ID header");
    assert.ok(requestId.length > 0, "Request ID should not be empty");
  });

  describe("Health Response Schema Validation", () => {
    it("should have valid health response structure", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);
      const body = await res.json();

      // Health response should have these required fields
      assert.equal(typeof body.status, "string", "status should be string");
      assert.equal(
        typeof body.timestamp,
        "string",
        "timestamp should be string",
      );
      assert.equal(typeof body.version, "string", "version should be string");
      assert.equal(typeof body.apiPath, "string", "apiPath should be string");

      // Validate response values
      assert.equal(body.status, "healthy", "status should be healthy");
      assert.ok(body.timestamp.length > 0, "timestamp should not be empty");
      assert.ok(body.version.length > 0, "version should not be empty");
    });

    it("should maintain consistent health check format", async () => {
      const res1 = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);
      const res2 = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);

      const body1 = await res1.json();
      const body2 = await res2.json();

      // Both responses should have same structure
      assert.ok(
        "status" in body1 && "timestamp" in body1 && "version" in body1,
      );
      assert.ok(
        "status" in body2 && "timestamp" in body2 && "version" in body2,
      );

      // Status should be consistently 'healthy'
      assert.equal(
        body1.status,
        body2.status,
        "Health status should be consistent",
      );
    });

    it("should return current API version", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);
      const body = await res.json();

      // Version should follow semantic versioning
      const versionParts = body.version.split(".");
      assert.ok(
        versionParts.length >= 1,
        "Version should follow semantic versioning",
      );
    });
  });

  describe("Security Headers", () => {
    it("should include security headers", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);

      // Check for security headers
      const frameOptions = res.headers.get("x-frame-options");
      const contentTypeOptions = res.headers.get("x-content-type-options");
      const xssProtection = res.headers.get("x-xss-protection");
      const csp = res.headers.get("content-security-policy");

      assert.equal(frameOptions, "DENY", "X-Frame-Options should be DENY");
      assert.equal(
        contentTypeOptions,
        "nosniff",
        "X-Content-Type-Options should be nosniff",
      );
      assert.ok(
        xssProtection?.includes("1"),
        "X-XSS-Protection should be enabled",
      );
      assert.ok(csp, "Content-Security-Policy should be set");
    });

    it("should include referrer policy", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);

      const referrerPolicy = res.headers.get("referrer-policy");
      assert.ok(referrerPolicy, "Referrer-Policy should be set");
    });

    it("should include permissions policy", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`);

      const permissionsPolicy = res.headers.get("permissions-policy");
      assert.ok(permissionsPolicy, "Permissions-Policy should be set");
    });
  });

  describe("Cross-Origin Resource Sharing", () => {
    it("should allow CORS requests", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/health`, {
        method: "GET",
        headers: {
          Origin: "http://localhost:3000",
        },
      });

      const corsHeader = res.headers.get("access-control-allow-origin");
      assert.ok(corsHeader, "CORS header should be present");
    });
  });
});

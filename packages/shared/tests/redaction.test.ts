/**
 * Shared Redaction Tests
 * Tests for the shared package's redaction utilities
 */

import { strict as assert } from "node:assert/strict";
import { describe, it } from "node:test";
import { redact, type RedactionPattern } from "../dist/index.js";

describe("Shared Redaction", () => {
  describe("redact()", () => {
    it("should redact AWS access keys", () => {
      const input = "AKIAIOSFODNN7EXAMPLE";
      const result = redact(input);
      assert.ok(!result.includes("AKIAIOSFODNN7EXAMPLE"));
      assert.ok(result.includes("[REDACTED]"));
    });

    it("should redact secret keys", () => {
      const input = "WJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
      const result = redact(input);
      assert.ok(!result.includes("WJalrXUtnFEMI"));
      assert.ok(result.includes("[REDACTED]"));
    });

    it("should redact Bearer tokens", () => {
      const input =
        "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.signature";
      const result = redact(input);
      assert.ok(!result.includes("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"));
      assert.ok(result.includes("[REDACTED]"));
    });

    it("should redact private keys", () => {
      const input =
        "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBg...\n-----END PRIVATE KEY-----";
      const result = redact(input);
      assert.ok(!result.includes("MIIEvQIBADANBg"));
      assert.ok(result.includes("[REDACTED]"));
    });

    it("should pass through safe content", () => {
      const input = "Hello world, this is a test";
      const result = redact(input);
      assert.equal(result, input);
    });

    it("should redact password assignments", () => {
      const input = 'password = "supersecret123"';
      const result = redact(input);
      assert.ok(!result.includes("supersecret123"));
      assert.ok(result.includes("[REDACTED]"));
    });
  });
});

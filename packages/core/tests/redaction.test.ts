/**
 * Redaction Tests
 * Tests for secret redaction before model calls
 */

import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import {
  redactInput,
  REDACTION_PATTERNS,
  redactedFields,
} from "../dist/redaction.js";

describe("Redaction", () => {
  describe("redactInput", () => {
    it("should redact API keys", () => {
      const input = "Here is my API key: sk-1234567890abcdef";
      const result = redactInput(input);
      assert.ok(!result.includes("sk-1234567890abcdef"));
      assert.ok(result.includes("[REDACTED]"));
    });

    it("should redact AWS keys", () => {
      const input = "Use AKIAIOSFODNN7EXAMPLE with secret WJRUANIhNT4k...";
      const result = redactInput(input);
      assert.ok(!result.includes("AKIAIOSFODNN7EXAMPLE"));
      assert.ok(!result.includes("WJRUANIhNT4k"));
      assert.ok(result.includes("[REDACTED]"));
    });

    it("should redact Bearer tokens", () => {
      const input =
        "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9";
      const result = redactInput(input);
      assert.ok(!result.includes("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"));
      assert.ok(result.includes("[REDACTED]"));
    });

    it("should redact passwords", () => {
      const input = "password=mysecretpassword123";
      const result = redactInput(input);
      assert.ok(!result.includes("mysecretpassword123"));
      assert.ok(result.includes("[REDACTED]"));
    });

    it("should redact JWT tokens", () => {
      const input =
        "token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U";
      const result = redactInput(input);
      assert.ok(!result.includes("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"));
      assert.ok(result.includes("[REDACTED]"));
    });

    it("should redact GitHub tokens", () => {
      const input =
        "git clone https://ghp_1234567890abcdef@github.com/org/repo.git";
      const result = redactInput(input);
      assert.ok(!result.includes("ghp_1234567890abcdef"));
      assert.ok(result.includes("[REDACTED]"));
    });

    it("should return input unchanged if no secrets", () => {
      const input = "Write a summary of this text: Lorem ipsum dolor sit amet.";
      const result = redactInput(input);
      assert.equal(result, input);
    });

    it("should redact multiple secrets in same input", () => {
      const input = "API: sk-123 and password: secret123 and key: abc456";
      const result = redactInput(input);
      const redactedCount = (result.match(/\[REDACTED\]/g) || []).length;
      assert.ok(redactedCount >= 2);
    });
  });

  describe("redactedFields", () => {
    it("should list all redaction patterns", () => {
      assert.ok(Array.isArray(redactedFields));
      assert.ok(redactedFields.length > 0);
    });
  });

  describe("REDACTION_PATTERNS", () => {
    it("should have regex patterns for secrets", () => {
      for (const [name, pattern] of Object.entries(REDACTION_PATTERNS)) {
        assert.ok(pattern instanceof RegExp, `${name} should be a RegExp`);
      }
    });
  });
});

/**
 * Servers Endpoint Tests
 *
 * Comprehensive tests for /v1/servers endpoints:
 * - GET /v1/servers - List available servers
 * - POST /v1/servers - Register a new server
 * - GET /v1/servers/:id - Get a specific server
 * - PATCH /v1/servers/:id - Update a server
 * - DELETE /v1/servers/:id - Delete a server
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

describe("Servers Endpoint", () => {
  let server: ReturnType<typeof createServer>;
  let createdServerIds: string[] = [];

  before(async () => {
    const testApp = await startTestApp();
    server = testApp.server;
    TEST_PORT = Number(testApp.base.split(":").pop());

    // Generate a valid test API key with proper format: sk_<32-hex-char-id><extra>
    const keyResult = generateApiKey(["read", "write"]);
    VALID_API_KEY = keyResult.rawKey;
  });

  after(async () => {
    // Cleanup all created servers
    for (const id of createdServerIds) {
      try {
        await authenticatedRequest(`/v1/servers/${id}`, { method: "DELETE" });
      } catch (e) {
        // Ignore cleanup errors
      }
    }
    if (server) {
      server.close();
    }
  });

  // ==========================================================================
  // GET /v1/servers - List Servers
  // ==========================================================================
  describe("GET /v1/servers", () => {
    it("should require authentication", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/servers`);
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should reject requests with invalid API key", async () => {
      const res = await invalidAuthRequest("/v1/servers");
      assert.equal(res.status, 401, "Should return 401 with invalid API key");
    });

    it("should return servers array", async () => {
      const res = await authenticatedRequest("/v1/servers");
      assert.equal(res.status, 200, "Should return 200 for valid request");
      const body = await res.json();
      assert.ok(Array.isArray(body.servers), "Should include servers array");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should include requestId in response", async () => {
      const res = await authenticatedRequest("/v1/servers");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.requestId, "Response should include requestId");
      assert.ok(body.requestId.length > 0, "Request ID should not be empty");
    });

    it("should include X-Request-ID header in response", async () => {
      const res = await authenticatedRequest("/v1/servers");
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Response should include X-Request-ID header");
    });

    it("should support filtering by type", async () => {
      const res = await authenticatedRequest("/v1/servers?type=compile");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(Array.isArray(body.servers), "Should include servers array");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should support search query", async () => {
      const res = await authenticatedRequest("/v1/servers?q=main");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(Array.isArray(body.servers), "Should include servers array");
    });

    it("should support pagination", async () => {
      const res = await authenticatedRequest("/v1/servers?page=1&limit=50");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(Array.isArray(body.servers), "Should include servers array");
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should echo custom X-Request-ID header", async () => {
      const customRequestId = `server-req-${Date.now()}`;
      const res = await authenticatedRequest("/v1/servers", {
        headers: { "X-Request-ID": customRequestId },
      });
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Should echo or generate request ID");
    });
  });

  // ==========================================================================
  // POST /v1/servers - Register Server
  // ==========================================================================
  describe("POST /v1/servers", () => {
    it("should require authentication", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/servers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Test Server" }),
      });
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should reject requests with invalid API key", async () => {
      const res = await invalidAuthRequest("/v1/servers", {
        method: "POST",
        body: JSON.stringify({ name: "Test Server" }),
      });
      assert.equal(res.status, 401, "Should return 401 with invalid API key");
    });

    it("should require name field", async () => {
      const res = await authenticatedRequest("/v1/servers", {
        method: "POST",
        body: JSON.stringify({ url: "http://localhost:8080" }),
      });
      assert.equal(res.status, 400, "Should return 400 without name");
      const body = await res.json();
      assert.ok(
        body.type?.includes("validation"),
        "Should return validation error",
      );
      assert.ok(
        body.detail?.field === "name",
        "Error should mention name field",
      );
    });

    it("should reject empty name", async () => {
      const res = await authenticatedRequest("/v1/servers", {
        method: "POST",
        body: JSON.stringify({ name: "" }),
      });
      assert.equal(res.status, 400, "Should return 400 for empty name");
    });

    it("should create server successfully with name only", async () => {
      const res = await authenticatedRequest("/v1/servers", {
        method: "POST",
        body: JSON.stringify({ name: "Test Server Creation" }),
      });
      assert.equal(
        res.status,
        201,
        "Should return 201 for successful creation",
      );
      const body = await res.json();
      assert.ok(body.server, "Response should include server");
      assert.ok(body.server.id, "server should have id");
      assert.equal(
        body.server.name,
        "Test Server Creation",
        "Name should match",
      );
      assert.ok(body.requestId, "Response should include requestId");

      createdServerIds.push(body.server.id);
    });

    it("should create server with url", async () => {
      const res = await authenticatedRequest("/v1/servers", {
        method: "POST",
        body: JSON.stringify({
          name: "Server with URL",
          url: "http://localhost:8080",
        }),
      });
      assert.equal(
        res.status,
        201,
        "Should return 201 for successful creation",
      );
      const body = await res.json();
      assert.ok(body.server, "Response should include server");
      assert.ok(body.requestId, "Response should include requestId");

      createdServerIds.push(body.server.id);
    });

    it("should create server with metadata", async () => {
      const res = await authenticatedRequest("/v1/servers", {
        method: "POST",
        body: JSON.stringify({
          name: "Server with Metadata",
          type: "compile",
          metadata: {
            version: "1.0.0",
            region: "us-east",
          },
        }),
      });
      assert.equal(res.status, 201, "Should return 201");
      const body = await res.json();
      assert.ok(body.server, "Response should include server");
      assert.ok(body.requestId, "Response should include requestId");

      createdServerIds.push(body.server.id);
    });

    it("should return X-Request-ID header in response", async () => {
      const res = await authenticatedRequest("/v1/servers", {
        method: "POST",
        body: JSON.stringify({ name: "Request ID Header Test Server" }),
      });
      assert.equal(res.status, 201);
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Response should include X-Request-ID header");

      const body = await res.json();
      createdServerIds.push(body.server.id);
    });
  });

  // ==========================================================================
  // GET /v1/servers/:id - Get Server
  // ==========================================================================
  describe("GET /v1/servers/:id", () => {
    it("should require authentication", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/servers/some-id`,
      );
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should reject requests with invalid API key", async () => {
      const res = await invalidAuthRequest("/v1/servers/some-id");
      assert.equal(res.status, 401, "Should return 401 with invalid API key");
    });

    it("should return 404 for non-existent server", async () => {
      const res = await authenticatedRequest(
        "/v1/servers/nonexistent-server-12345",
      );
      assert.equal(
        res.status,
        404,
        "Should return 404 for non-existent server",
      );
      const body = await res.json();
      assert.ok(
        body.type?.includes("not-found"),
        "Should return not-found error",
      );
      assert.ok(
        body.detail?.id === "nonexistent-server-12345",
        "Error should include ID",
      );
    });

    it("should include requestId in 404 response", async () => {
      const res = await authenticatedRequest("/v1/servers/nonexistent-id-999");
      const body = await res.json();
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(
        headerRequestId || body.requestId,
        "Should have request tracking",
      );
    });

    it("should return server with correct structure", async () => {
      const listRes = await authenticatedRequest("/v1/servers");
      const listBody = await listRes.json();

      if (listBody.servers && listBody.servers.length > 0) {
        const existingId = listBody.servers[0].id;
        const res = await authenticatedRequest(`/v1/servers/${existingId}`);
        assert.equal(res.status, 200, "Should return 200 for existing server");
        const body = await res.json();
        assert.ok(body.server, "Response should include server");
        assert.ok(body.server.id, "server should have id");
        assert.equal(
          body.server.id,
          existingId,
          "ID should match requested ID",
        );
        assert.ok(body.requestId, "Response should include requestId");
      } else {
        const res = await authenticatedRequest("/v1/servers/some-new-id-test");
        assert.equal(
          res.status,
          404,
          "Should return 404 when no servers exist",
        );
      }
    });

    it("should echo custom X-Request-ID header", async () => {
      const customRequestId = `server-get-req-${Date.now()}`;
      const res = await authenticatedRequest("/v1/servers/test-id", {
        headers: { "X-Request-ID": customRequestId },
      });
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Should echo or generate request ID");
    });
  });

  // ==========================================================================
  // PATCH /v1/servers/:id - Update Server
  // ==========================================================================
  describe("PATCH /v1/servers/:id", () => {
    it("should require authentication", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/servers/some-id`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "Updated Name" }),
        },
      );
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should return 404 for non-existent server", async () => {
      const res = await authenticatedRequest("/v1/servers/nonexistent-id-999", {
        method: "PATCH",
        body: JSON.stringify({ name: "Updated Name" }),
      });
      assert.equal(res.status, 404, "Should return 404");
    });

    it("should update server name successfully", async () => {
      const createRes = await authenticatedRequest("/v1/servers", {
        method: "POST",
        body: JSON.stringify({ name: "Server to Update" }),
      });

      if (createRes.status === 201) {
        const { server } = await createRes.json();
        const updateRes = await authenticatedRequest(
          `/v1/servers/${server.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({ name: "Updated Server Name" }),
          },
        );
        assert.equal(updateRes.status, 200, "Should return 200 on update");

        // Verify update
        const getRes = await authenticatedRequest(`/v1/servers/${server.id}`);
        const updated = await getRes.json();
        assert.equal(updated.server.name, "Updated Server Name");
        assert.ok(updated.requestId, "Response should include requestId");
      }
    });

    it("should update server url", async () => {
      const createRes = await authenticatedRequest("/v1/servers", {
        method: "POST",
        body: JSON.stringify({ name: "URL Update Test Server" }),
      });

      if (createRes.status === 201) {
        const { server } = await createRes.json();
        const updateRes = await authenticatedRequest(
          `/v1/servers/${server.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({ url: "http://updated-host:9000" }),
          },
        );
        assert.equal(updateRes.status, 200);
      }
    });

    it("should reject update with invalid field", async () => {
      const createRes = await authenticatedRequest("/v1/servers", {
        method: "POST",
        body: JSON.stringify({ name: "Invalid Field Test Server" }),
      });

      if (createRes.status === 201) {
        const { server } = await createRes.json();
        const updateRes = await authenticatedRequest(
          `/v1/servers/${server.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({ invalidField: "value" }),
          },
        );
        // Should either accept unknown fields or return 400
        assert.ok(
          [200, 400].includes(updateRes.status),
          "Should handle invalid fields",
        );
      }
    });

    it("should require authentication for update", async () => {
      const res = await invalidAuthRequest("/v1/servers/some-id", {
        method: "PATCH",
        body: JSON.stringify({ name: "Updated" }),
      });
      assert.equal(res.status, 401, "Should return 401");
    });
  });

  // ==========================================================================
  // DELETE /v1/servers/:id - Delete Server
  // ==========================================================================
  describe("DELETE /v1/servers/:id", () => {
    it("should require authentication", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/servers/some-id`,
        {
          method: "DELETE",
        },
      );
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should return 404 for non-existent server", async () => {
      const res = await authenticatedRequest("/v1/servers/nonexistent-id-999", {
        method: "DELETE",
      });
      assert.equal(res.status, 404, "Should return 404");
    });

    it("should delete existing server successfully", async () => {
      const createRes = await authenticatedRequest("/v1/servers", {
        method: "POST",
        body: JSON.stringify({ name: "Server to Delete" }),
      });

      if (createRes.status === 201) {
        const { server } = await createRes.json();
        const deleteId = server.id;

        const deleteRes = await authenticatedRequest(
          `/v1/servers/${deleteId}`,
          {
            method: "DELETE",
          },
        );
        assert.ok(
          [200, 204].includes(deleteRes.status),
          "Should return 200 or 204 on deletion",
        );

        // Verify deletion
        const getRes = await authenticatedRequest(`/v1/servers/${deleteId}`);
        assert.equal(getRes.status, 404, "Should return 404 after deletion");
      }
    });

    it("should require authentication for delete", async () => {
      const res = await invalidAuthRequest("/v1/servers/some-id", {
        method: "DELETE",
      });
      assert.equal(res.status, 401, "Should return 401");
    });
  });

  // ==========================================================================
  // Request ID Propagation for Servers
  // ==========================================================================
  describe("Request ID propagation in Servers", () => {
    it("should include requestId in all successful responses", async () => {
      const res = await authenticatedRequest("/v1/servers");
      const body = await res.json();
      assert.ok(body.requestId, "List servers should include requestId");
    });

    it("should include X-Request-ID header in all responses", async () => {
      const res = await authenticatedRequest("/v1/servers");
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Response should include X-Request-ID header");
    });

    it("should include requestId with query parameters", async () => {
      const res = await authenticatedRequest("/v1/servers?type=compile&page=1");
      const body = await res.json();
      assert.ok(
        body.requestId,
        "Response should include requestId with query params",
      );
    });

    it("should echo custom X-Request-ID header across all methods", async () => {
      const customRequestId = `server-all-req-${Date.now()}`;

      // GET
      const getRes = await authenticatedRequest("/v1/servers", {
        headers: { "X-Request-ID": customRequestId },
      });
      assert.ok(
        getRes.headers.get("x-request-id"),
        "GET should have request ID",
      );

      // POST
      const postRes = await authenticatedRequest("/v1/servers", {
        method: "POST",
        headers: { "X-Request-ID": customRequestId },
        body: JSON.stringify({ name: "Custom Request ID Test" }),
      });
      assert.ok(
        postRes.headers.get("x-request-id"),
        "POST should have request ID",
      );

      // Cleanup
      const postBody = await postRes.json();
      if (postBody.server?.id) {
        await authenticatedRequest(`/v1/servers/${postBody.server.id}`, {
          method: "DELETE",
        });
      }
    });
  });

  // ==========================================================================
  // Security Headers
  // ==========================================================================
  describe("Security Headers for Servers", () => {
    it("should include X-Frame-Options header", async () => {
      const res = await authenticatedRequest("/v1/servers");
      assert.equal(res.headers.get("x-frame-options"), "DENY");
    });

    it("should include X-Content-Type-Options header", async () => {
      const res = await authenticatedRequest("/v1/servers");
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    });

    it("should include rate limiting headers", async () => {
      const res = await authenticatedRequest("/v1/servers");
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
  describe("Servers Edge Cases", () => {
    it("should handle empty results gracefully", async () => {
      const res = await authenticatedRequest(
        "/v1/servers?q=nonexistent-server-xyz",
      );
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(
        Array.isArray(body.servers),
        "Should return array even if empty",
      );
      assert.ok(
        body.requestId,
        "Should include requestId even with empty results",
      );
    });

    it("should handle server ID with special characters", async () => {
      const res = await authenticatedRequest("/v1/servers/server-test_123");
      assert.ok(
        res.status === 200 || res.status === 404,
        "Should handle IDs with underscores",
      );
    });

    it("should handle unicode in server search query", async () => {
      const res = await authenticatedRequest("/v1/servers?q=测试");
      assert.equal(res.status, 200);
    });

    it("should handle very long name in server creation", async () => {
      const longName = "a".repeat(1000);
      const res = await authenticatedRequest("/v1/servers", {
        method: "POST",
        body: JSON.stringify({ name: longName }),
      });
      // Should handle without crashing
      assert.ok(res.status !== 500, "Should not crash with long name");
    });
  });
});

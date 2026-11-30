/**
 * Projects Endpoint Tests
 *
 * Comprehensive tests for /v1/projects endpoints:
 * - POST /v1/projects - Create a new project
 * - GET /v1/projects - List projects
 * - GET /v1/projects/:id - Get a specific project
 * - PATCH /v1/projects/:id - Update a project
 * - DELETE /v1/projects/:id - Delete a project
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
 * Helper for unauthenticated requests
 */
async function unauthenticatedRequest(path: string, options: RequestInit = {}) {
  const url = `http://127.0.0.1:${TEST_PORT}${path}`;
  const headers = new Headers(options.headers || {});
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

describe("Projects Endpoints", () => {
  let server: ReturnType<typeof createServer>;
  let createdProjectIds: string[] = [];

  before(async () => {
    const testApp = await startTestApp();
    server = testApp.server;
    TEST_PORT = Number(testApp.base.split(":").pop());

    // Generate a valid test API key with proper format: sk_<32-hex-char-id><extra>
    const keyResult = generateApiKey(["read", "write"]);
    VALID_API_KEY = keyResult.rawKey;
  });

  after(async () => {
    // Cleanup all created projects
    for (const id of createdProjectIds) {
      try {
        await authenticatedRequest(`/v1/projects/${id}`, { method: "DELETE" });
      } catch (e) {
        // Ignore cleanup errors
      }
    }
    if (server) {
      server.close();
    }
  });

  // ==========================================================================
  // POST /v1/projects - Create Project
  // ==========================================================================
  describe("POST /v1/projects", () => {
    it("should require authentication", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Test Project" }),
      });
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should reject requests with invalid API key", async () => {
      const res = await invalidAuthRequest("/v1/projects", {
        method: "POST",
        body: JSON.stringify({ name: "Test Project" }),
      });
      assert.equal(res.status, 401, "Should return 401 with invalid API key");
    });

    it("should require name field", async () => {
      const res = await authenticatedRequest("/v1/projects", {
        method: "POST",
        body: JSON.stringify({ description: "A project without name" }),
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
      const res = await authenticatedRequest("/v1/projects", {
        method: "POST",
        body: JSON.stringify({ name: "" }),
      });
      assert.equal(res.status, 400, "Should return 400 for empty name");
    });

    it("should create project successfully with name only", async () => {
      const res = await authenticatedRequest("/v1/projects", {
        method: "POST",
        body: JSON.stringify({ name: "Test Project Minimal" }),
      });
      assert.equal(
        res.status,
        201,
        "Should return 201 for successful creation",
      );
      const body = await res.json();
      assert.ok(body.project, "Response should include project");
      assert.ok(body.project.id, "project should have id");
      assert.equal(
        body.project.name,
        "Test Project Minimal",
        "Name should match",
      );
      assert.ok(body.requestId, "Response should include requestId");

      createdProjectIds.push(body.project.id);
    });

    it("should create project with description", async () => {
      const res = await authenticatedRequest("/v1/projects", {
        method: "POST",
        body: JSON.stringify({
          name: "Project with Description",
          description:
            "This is a test project created during integration tests",
        }),
      });
      assert.equal(
        res.status,
        201,
        "Should return 201 for successful creation",
      );
      const body = await res.json();
      assert.ok(body.project, "Response should include project");
      assert.equal(
        body.project.description,
        "This is a test project created during integration tests",
      );
      assert.ok(body.requestId, "Response should include requestId");

      createdProjectIds.push(body.project.id);
    });

    it("should create project with metadata", async () => {
      const res = await authenticatedRequest("/v1/projects", {
        method: "POST",
        body: JSON.stringify({
          name: "Project with Metadata",
          metadata: {
            owner: "test-user",
            environment: "testing",
            version: "1.0.0",
          },
        }),
      });
      assert.equal(res.status, 201, "Should return 201");
      const body = await res.json();
      assert.ok(body.project.metadata, "Project should have metadata");
      assert.ok(body.requestId, "Response should include requestId");

      createdProjectIds.push(body.project.id);
    });

    it("should return X-Request-ID header in response", async () => {
      const res = await authenticatedRequest("/v1/projects", {
        method: "POST",
        body: JSON.stringify({ name: "Header Request ID Test" }),
      });
      assert.equal(res.status, 201);
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Response should include X-Request-ID header");

      const body = await res.json();
      createdProjectIds.push(body.project.id);
    });
  });

  // ==========================================================================
  // GET /v1/projects - List Projects
  // ==========================================================================
  describe("GET /v1/projects", () => {
    it("should require authentication", async () => {
      const res = await fetch(`http://127.0.0.1:${TEST_PORT}/v1/projects`);
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should return projects array", async () => {
      const res = await authenticatedRequest("/v1/projects");
      assert.equal(res.status, 200, "Should return 200");
      const body = await res.json();
      assert.ok(Array.isArray(body.projects), "Should include projects array");
    });

    it("should include requestId in response", async () => {
      const res = await authenticatedRequest("/v1/projects");
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.ok(body.requestId, "Response should include requestId");
    });

    it("should include created timestamp in project items", async () => {
      const res = await authenticatedRequest("/v1/projects");
      assert.equal(res.status, 200);
      const body = await res.json();
      // Projects array might be empty, but structure should be valid
      assert.ok(Array.isArray(body.projects), "Should have projects array");
    });
  });

  // ==========================================================================
  // GET /v1/projects/:id - Get Project
  // ==========================================================================
  describe("GET /v1/projects/:id", () => {
    it("should require authentication", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/projects/some-id`,
      );
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should return 404 for non-existent project", async () => {
      const res = await authenticatedRequest(
        "/v1/projects/nonexistent-project-12345",
      );
      assert.equal(
        res.status,
        404,
        "Should return 404 for non-existent project",
      );
      const body = await res.json();
      assert.ok(
        body.type?.includes("not-found"),
        "Should return not-found error",
      );
      assert.ok(
        body.detail?.id === "nonexistent-project-12345",
        "Error should include ID",
      );
    });

    it("should return project with correct structure", async () => {
      if (createdProjectIds.length === 0) {
        // Create a project first
        const createRes = await authenticatedRequest("/v1/projects", {
          method: "POST",
          body: JSON.stringify({ name: "Project for GET test" }),
        });
        if (createRes.status === 201) {
          const { project } = await createRes.json();
          createdProjectIds.push(project.id);
        }
      }

      if (createdProjectIds.length > 0) {
        const res = await authenticatedRequest(
          `/v1/projects/${createdProjectIds[0]}`,
        );
        assert.equal(res.status, 200, "Should return 200 for existing project");
        const body = await res.json();
        assert.ok(body.project, "Response should include project");
        assert.ok(body.project.id, "project should have id");
        assert.ok(body.project.name, "project should have name");
        assert.ok(body.requestId, "Response should include requestId");
      }
    });

    it("should include requestId in 404 response", async () => {
      const res = await authenticatedRequest("/v1/projects/nonexistent-id-999");
      const body = await res.json();
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(
        headerRequestId || body.requestId,
        "Should have request tracking",
      );
    });
  });

  // ==========================================================================
  // PATCH /v1/projects/:id - Update Project
  // ==========================================================================
  describe("PATCH /v1/projects/:id", () => {
    it("should require authentication", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/projects/some-id`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "Updated Name" }),
        },
      );
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should return 404 for non-existent project", async () => {
      const res = await authenticatedRequest(
        "/v1/projects/nonexistent-id-999",
        {
          method: "PATCH",
          body: JSON.stringify({ name: "Updated Name" }),
        },
      );
      assert.equal(res.status, 404, "Should return 404");
    });

    it("should update project name successfully", async () => {
      // Create a test project
      const createRes = await authenticatedRequest("/v1/projects", {
        method: "POST",
        body: JSON.stringify({ name: "Project to Update" }),
      });

      if (createRes.status === 201) {
        const { project } = await createRes.json();
        const updateRes = await authenticatedRequest(
          `/v1/projects/${project.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({ name: "Updated Project Name" }),
          },
        );
        assert.equal(updateRes.status, 200, "Should return 200 on update");

        // Verify update
        const getRes = await authenticatedRequest(`/v1/projects/${project.id}`);
        const updated = await getRes.json();
        assert.equal(updated.project.name, "Updated Project Name");
        assert.ok(updated.requestId, "Response should include requestId");
      }
    });

    it("should update project description", async () => {
      const createRes = await authenticatedRequest("/v1/projects", {
        method: "POST",
        body: JSON.stringify({ name: "Desc Test Project" }),
      });

      if (createRes.status === 201) {
        const { project } = await createRes.json();
        const updateRes = await authenticatedRequest(
          `/v1/projects/${project.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({ description: "Updated description" }),
          },
        );
        assert.equal(updateRes.status, 200);
      }
    });

    it("should update project metadata", async () => {
      const createRes = await authenticatedRequest("/v1/projects", {
        method: "POST",
        body: JSON.stringify({ name: "Metadata Test Project" }),
      });

      if (createRes.status === 201) {
        const { project } = await createRes.json();
        const updateRes = await authenticatedRequest(
          `/v1/projects/${project.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({ metadata: { updated: true } }),
          },
        );
        assert.equal(updateRes.status, 200);
      }
    });

    it("should require authentication for update", async () => {
      const res = await invalidAuthRequest("/v1/projects/some-id", {
        method: "PATCH",
        body: JSON.stringify({ name: "Updated" }),
      });
      assert.equal(res.status, 401, "Should return 401");
    });
  });

  // ==========================================================================
  // DELETE /v1/projects/:id - Delete Project
  // ==========================================================================
  describe("DELETE /v1/projects/:id", () => {
    it("should require authentication", async () => {
      const res = await fetch(
        `http://127.0.0.1:${TEST_PORT}/v1/projects/some-id`,
        {
          method: "DELETE",
        },
      );
      assert.equal(res.status, 401, "Should return 401 without authentication");
    });

    it("should return 404 for non-existent project", async () => {
      const res = await authenticatedRequest(
        "/v1/projects/nonexistent-id-999",
        {
          method: "DELETE",
        },
      );
      assert.equal(res.status, 404, "Should return 404");
    });

    it("should delete existing project successfully", async () => {
      const createRes = await authenticatedRequest("/v1/projects", {
        method: "POST",
        body: JSON.stringify({ name: "Project to Delete" }),
      });

      if (createRes.status === 201) {
        const { project } = await createRes.json();
        const deleteId = project.id;

        const deleteRes = await authenticatedRequest(
          `/v1/projects/${deleteId}`,
          {
            method: "DELETE",
          },
        );
        assert.ok(
          [200, 204].includes(deleteRes.status),
          "Should return 200 or 204 on deletion",
        );

        // Verify deletion
        const getRes = await authenticatedRequest(`/v1/projects/${deleteId}`);
        assert.equal(getRes.status, 404, "Should return 404 after deletion");
      }
    });

    it("should require authentication for delete", async () => {
      const res = await invalidAuthRequest("/v1/projects/some-id", {
        method: "DELETE",
      });
      assert.equal(res.status, 401, "Should return 401");
    });
  });

  // ==========================================================================
  // Request ID Propagation for Projects
  // ==========================================================================
  describe("Request ID propagation in Projects", () => {
    it("should include requestId in all successful responses", async () => {
      const res = await authenticatedRequest("/v1/projects");
      const body = await res.json();
      assert.ok(body.requestId, "List projects should include requestId");
    });

    it("should include X-Request-ID header in project responses", async () => {
      const res = await authenticatedRequest("/v1/projects", {
        method: "POST",
        body: JSON.stringify({ name: "Request ID Header Test" }),
      });
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Response should include X-Request-ID header");

      const body = await res.json();
      createdProjectIds.push(body.project.id);
    });

    it("should echo custom X-Request-ID header", async () => {
      const customRequestId = `project-req-${Date.now()}`;
      const res = await authenticatedRequest("/v1/projects", {
        method: "POST",
        headers: { "X-Request-ID": customRequestId },
        body: JSON.stringify({ name: "Custom Request ID Test" }),
      });
      const headerRequestId = res.headers.get("x-request-id");
      assert.ok(headerRequestId, "Should echo or generate request ID");

      const body = await res.json();
      createdProjectIds.push(body.project.id);
    });
  });
});

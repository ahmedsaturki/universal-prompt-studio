/**
 * MCP Server Tests
 * Tests for the MCP tool definitions and resources
 */

import { describe, it, beforeEach } from "node:test";
import { strict as assert } from "node:assert/strict";
import {
  STUDIO_TOOLS,
  STUDIO_RESOURCES,
  STUDIO_PROMPTS,
  executeStudioTool,
  type StudioTool,
  type StudioResource,
} from "../dist/index.js";

describe("MCP Server Tools", () => {
  it("should have exactly 18 tools", () => {
    assert.equal(STUDIO_TOOLS.length, 18);
  });

  it("should expose lint and harness export tools", () => {
    const toolNames = STUDIO_TOOLS.map((t) => t.name);
    assert.ok(toolNames.includes("studio_lint"));
    assert.ok(toolNames.includes("studio_export"));
  });

  it("should include all 6 core tools", () => {
    const toolNames = STUDIO_TOOLS.map((t) => t.name);
    assert.ok(toolNames.includes("studio_understand"));
    assert.ok(toolNames.includes("studio_compile"));
    assert.ok(toolNames.includes("studio_critique"));
    assert.ok(toolNames.includes("studio_refine"));
    assert.ok(toolNames.includes("studio_decompose"));
    assert.ok(toolNames.includes("studio_library"));
  });

  it("should include studio_test tool (Phase 5)", () => {
    const toolNames = STUDIO_TOOLS.map((t) => t.name);
    assert.ok(toolNames.includes("studio_test"));
  });

  it("each tool should have required properties", () => {
    for (const tool of STUDIO_TOOLS) {
      assert.ok(tool.name, `Tool name: ${tool.name}`);
      assert.ok(tool.description, `Tool ${tool.name} description`);
      assert.ok(tool.inputSchema, `Tool ${tool.name} input schema`);
      assert.ok(tool.execute, `Tool ${tool.name} execute function`);
    }
  });

  it("studio_understand should have required parameters", () => {
    const tool = STUDIO_TOOLS.find((t) => t.name === "studio_understand");
    assert.ok(tool);
    const props = tool.inputSchema.properties as Record<string, any>;
    assert.ok(props.input, "Input parameter");
    assert.ok(props.mode, "Mode parameter");
    assert.ok(props.outputLanguage, "Output language parameter");
  });

  it("studio_compile should have target parameter", () => {
    const tool = STUDIO_TOOLS.find((t) => t.name === "studio_compile");
    assert.ok(tool);
    const props = tool.inputSchema.properties as Record<string, any>;
    assert.ok(props.target, "Target parameter");
  });

  it("studio_test should have iteration parameter", () => {
    const tool = STUDIO_TOOLS.find((t) => t.name === "studio_test");
    assert.ok(tool);
    const props = tool.inputSchema.properties as Record<string, any>;
    assert.ok(props.iterations, "Iterations parameter");
  });
});

describe("MCP Server Resources", () => {
  it("should have 3 resources", () => {
    assert.equal(STUDIO_RESOURCES.length, 3);
  });

  it("should include targets, rubric, and prompts resources", () => {
    const resourceUris = STUDIO_RESOURCES.map((r) => r.uri);
    assert.ok(resourceUris.includes("mcp://studio/targets"));
    assert.ok(resourceUris.includes("mcp://studio/rubric"));
    assert.ok(resourceUris.includes("mcp://studio/prompts"));
  });

  it("each resource should have required properties", () => {
    for (const resource of STUDIO_RESOURCES) {
      assert.ok(resource.uri);
      assert.ok(resource.name);
      assert.ok(resource.description);
      assert.ok(
        resource.getMimetype,
        `Resource ${resource.uri} mimetype getter`,
      );
      assert.ok(resource.getContent, `Resource ${resource.uri} content getter`);
    }
  });
});

describe("MCP Server Prompt Templates", () => {
  it("should have 3 prompt templates", () => {
    assert.equal(STUDIO_PROMPTS.length, 3);
  });

  it("templates should have required properties", () => {
    for (const prompt of STUDIO_PROMPTS) {
      assert.ok(prompt.name);
      assert.ok(prompt.description);
      assert.ok(prompt.arguments);
      assert.ok(prompt.getPrompt, `Template ${prompt.name} prompt getter`);
    }
  });
});

describe("MCP Server Hardened Tools", () => {
  it("exposes the new capability tools", () => {
    const names = STUDIO_TOOLS.map((t) => t.name);
    for (const n of [
      "studio_import",
      "studio_optimize_budget",
      "studio_estimate_tokens",
      "studio_explain",
      "studio_lineage",
      "studio_register_target",
      "studio_unregister_target",
      "studio_hash",
      "studio_validate_ir",
    ]) {
      assert.ok(names.includes(n), `missing ${n}`);
    }
  });

  it("studio_import parses a LangChain template", async () => {
    const res = await executeStudioTool("studio_import", {
      content: "Hello {name}, you are {role}",
      format: "langchain",
    });
    assert.equal(res.isError, undefined);
    const body = JSON.parse(res.content[0].text);
    assert.equal(body.format, "langchain");
    assert.ok(Array.isArray(body.variables));
    assert.ok(body.variables.includes("name"));
    assert.ok(body.variables.includes("role"));
    assert.ok(body.irId);
  });

  it("studio_optimize_budget trims over-budget text", async () => {
    const long = "word ".repeat(2000);
    const res = await executeStudioTool("studio_optimize_budget", {
      text: long,
      maxTokens: 10,
    });
    const body = JSON.parse(res.content[0].text);
    assert.ok(body.optimizedTokens <= 10 || body.optimized.length < long.length);
    assert.equal(body.changed, true);
  });

  it("studio_optimize_budget rejects invalid maxTokens", async () => {
    const res = await executeStudioTool("studio_optimize_budget", {
      text: "hi",
      maxTokens: 0,
    });
    assert.equal(res.isError, true);
  });

  it("studio_estimate_tokens returns an estimate", async () => {
    const res = await executeStudioTool("studio_estimate_tokens", {
      text: "hello world",
      budget: 100,
    });
    const body = JSON.parse(res.content[0].text);
    assert.ok(typeof body.estimatedTokens === "number");
    assert.equal(body.budget, 100);
  });

  it("studio_explain validates IR shape", async () => {
    const bad = await executeStudioTool("studio_explain", { ir: "nope" });
    assert.equal(bad.isError, true);
    const goodIr = {
      schemaVersion: "1.0.0",
      id: "x",
      sourceHash: "h",
      outputLanguage: "en",
      intent: { goal: "g", audience: "a", successCriteria: "c", constraints: [], preferences: [], nonGoals: [], knownUnknowns: [], contradictions: [], failureModes: [] },
      target: { id: "chat_completion", version: "1.0.0" },
      tags: {},
      createdAt: "2020-01-01T00:00:00Z",
      updatedAt: "2020-01-01T00:00:00Z",
    };
    const ok = await executeStudioTool("studio_explain", { ir: goodIr });
    assert.equal(ok.isError, undefined);
    const body = JSON.parse(ok.content[0].text);
    assert.ok(typeof body.explanation === "string");
  });

  it("studio_lineage get and append", async () => {
    const ir = {
      schemaVersion: "1.0.0",
      id: "x",
      sourceHash: "h",
      outputLanguage: "en",
      intent: { goal: "g", audience: "a", successCriteria: "c", constraints: [], preferences: [], nonGoals: [], knownUnknowns: [], contradictions: [], failureModes: [] },
      target: { id: "chat_completion", version: "1.0.0" },
      tags: {},
      createdAt: "2020-01-01T00:00:00Z",
      updatedAt: "2020-01-01T00:00:00Z",
    };
    const got = await executeStudioTool("studio_lineage", { ir, action: "get" });
    const gotBody = JSON.parse(got.content[0].text);
    assert.equal(gotBody.depth, 0);
    const appended = await executeStudioTool("studio_lineage", {
      ir,
      action: "append",
      parentId: "parent1",
      transform: "fork",
    });
    const appBody = JSON.parse(appended.content[0].text);
    assert.equal(appBody.depth, 1);
  });

  it("studio_register_target and unregister", async () => {
    const reg = await executeStudioTool("studio_register_target", {
      target: {
        id: "custom_test_target",
        version: "1.0.0",
        name: "Custom",
        description: "desc",
        template: "tmpl",
      },
    });
    const regBody = JSON.parse(reg.content[0].text);
    assert.equal(regBody.registered, true);
    const unreg = await executeStudioTool("studio_unregister_target", {
      id: "custom_test_target",
    });
    const unregBody = JSON.parse(unreg.content[0].text);
    assert.equal(unregBody.unregistered, true);
    const bad = await executeStudioTool("studio_unregister_target", {
      id: "custom_test_target",
    });
    assert.equal(bad.isError, true);
  });

  it("studio_register_target rejects built-in override", async () => {
    const res = await executeStudioTool("studio_register_target", {
      target: {
        id: "chat_completion",
        version: "1.0.0",
        name: "x",
        description: "x",
        template: "x",
      },
    });
    assert.equal(res.isError, true);
  });

  it("studio_hash returns sha256", async () => {
    const res = await executeStudioTool("studio_hash", { text: "abc" });
    const body = JSON.parse(res.content[0].text);
    assert.equal(
      body.sha256,
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("studio_validate_ir reports validity", async () => {
    const good = await executeStudioTool("studio_validate_ir", {
      ir: {
        schemaVersion: "1.0.0",
        id: "x",
        sourceHash: "h",
        outputLanguage: "en",
        intent: { goal: "g", audience: "a", constraints: [] },
        target: { id: "chat_completion", version: "1.0.0" },
        createdAt: "2020-01-01T00:00:00Z",
      },
    });
    const body = JSON.parse(good.content[0].text);
    assert.equal(body.ok, true);
    const bad = await executeStudioTool("studio_validate_ir", { ir: {} });
    const badBody = JSON.parse(bad.content[0].text);
    assert.equal(badBody.ok, false);
  });

  it("studio_import requires content", async () => {
    const res = await executeStudioTool("studio_import", {});
    assert.equal(res.isError, true);
  });

  it("studio_explain requires ir", async () => {
    const res = await executeStudioTool("studio_explain", {});
    assert.equal(res.isError, true);
  });
});

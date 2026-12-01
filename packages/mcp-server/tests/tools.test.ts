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
  type StudioTool,
  type StudioResource,
} from "../dist/index.js";

describe("MCP Server Tools", () => {
  it("should have exactly 9 tools", () => {
    assert.equal(STUDIO_TOOLS.length, 9);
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

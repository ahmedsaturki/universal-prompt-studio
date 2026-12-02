import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import {
  parseExternalPrompt,
  parseLangChainPrompt,
  parseLlamaIndexPrompt,
  extractExternalVariables,
} from "../dist/index.js";

describe("parseLangChainPrompt", () => {
  it("parses a raw template string with variables", () => {
    const ir = parseLangChainPrompt("You are a {role}. Task: {task}.");
    assert.equal(ir.tags.source, "langchain");
    assert.deepEqual((ir.tags.variables as string[]).sort(), ["role", "task"]);
    assert.ok(ir.intent.goal.includes("{role}"));
  });

  it("parses JSON serialized template", () => {
    const json = JSON.stringify({
      _type: "prompt",
      template: "System: {sys}\nUser: {q}",
      input_variables: ["sys", "q"],
    });
    const ir = parseLangChainPrompt(json);
    assert.deepEqual((ir.tags.variables as string[]).sort(), ["q", "sys"]);
  });

  it("parses chat messages", () => {
    const json = JSON.stringify({
      messages: [
        { role: "system", content: "You are {role}." },
        { role: "human", content: "{question}" },
      ],
    });
    const ir = parseLangChainPrompt(json);
    assert.ok(ir.intent.goal.includes("system: You are {role}."));
    assert.deepEqual((ir.tags.variables as string[]).sort(), ["question", "role"]);
  });
});

describe("parseLlamaIndexPrompt", () => {
  it("detects llamaindex from hint", () => {
    const json = JSON.stringify({ template: "Hi {name}", _type: "llama_prompt" });
    const ir = parseLlamaIndexPrompt(json);
    assert.equal(ir.tags.source, "llamaindex");
  });

  it("raw text defaults to llamaindex when requested", () => {
    const ir = parseLlamaIndexPrompt("Hello {x}");
    assert.equal(ir.tags.source, "llamaindex");
  });
});

describe("parseExternalPrompt auto", () => {
  it("auto-detects llamaindex from text", () => {
    const ir = parseExternalPrompt("llamaindex template {y}");
    assert.equal(ir.tags.source, "llamaindex");
  });

  it("auto-detects langchain by default", () => {
    const ir = parseExternalPrompt("Hello {z}");
    assert.equal(ir.tags.source, "langchain");
  });
});

describe("extractExternalVariables", () => {
  it("extracts from raw", () => {
    assert.deepEqual(extractExternalVariables("a {foo} b {bar}"), ["foo", "bar"]);
  });
  it("extracts from json", () => {
    const json = JSON.stringify({ template: "{a} {b}", input_variables: ["a", "b"] });
    assert.deepEqual(extractExternalVariables(json), ["a", "b"]);
  });
});

describe("IR shape", () => {
  it("has required fields", () => {
    const ir = parseLangChainPrompt("Hi {n}");
    assert.equal(ir.schemaVersion, "1.0.0");
    assert.equal(ir.target.id, "chat_completion");
    assert.equal(ir.outputLanguage, "en");
    assert.ok(ir.id.startsWith("import_"));
    assert.equal(ir.sourceHash.length, 64);
  });
});

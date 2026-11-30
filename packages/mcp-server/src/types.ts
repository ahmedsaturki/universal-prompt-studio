/**
 * Type declarations for @modelcontextprotocol/sdk
 * Extended types for Prompt Studio MCP server
 */

import type {
  CallToolRequest as SDKCallToolRequest,
  ListToolsRequest as SDKListToolsRequest,
  ListResourcesRequest as SDKListResourcesRequest,
  ReadResourceRequest as SDKReadResourceRequest,
} from "@modelcontextprotocol/sdk/types";

export interface CallToolRequest extends SDKCallToolRequest {}

export interface ListToolsRequest extends SDKListToolsRequest {}

export interface ListResourcesRequest extends SDKListResourcesRequest {}

export interface ReadResourceRequest extends SDKReadResourceRequest {}

export interface StudioToolCallRequest {
  method: "tools/call";
  params: {
    name: string;
    arguments?: Record<string, unknown>;
    _meta?: Record<string, unknown>;
  };
}

export interface StudioListToolsRequest {
  method: "tools/list";
  params: {
    cursor?: string;
    _meta?: Record<string, unknown>;
  };
}

export interface StudioReadResourceRequest {
  method: "resources/read";
  params: {
    uri: string;
    _meta?: Record<string, unknown>;
  };
}

// Local tool argument types
export interface StudioUnderstandArgs {
  input: string;
  mode?: "quick" | "guided";
  languageHint?: string;
}

export interface StudioCompileArgs {
  input?: string;
  understandingId?: string;
  targetId: string;
  mode?: "quick" | "guided";
  maxCycles?: number;
}

export interface StudioCritiqueArgs {
  understandingId: string;
  includeRubricScores?: boolean;
  detailLevel?: "brief" | "detailed";
}

export interface StudioRefineArgs {
  understandingId: string;
  critiqueId: string;
  targetId?: string;
  constraints?: string[];
  mode?: "quick" | "guided";
}

export interface StudioDecomposeArgs {
  prompt: string;
  targetId?: string;
}

export interface StudioLibraryArgs {
  action: string;
  id?: string;
  title?: string;
  tags?: string[];
  query?: string;
}

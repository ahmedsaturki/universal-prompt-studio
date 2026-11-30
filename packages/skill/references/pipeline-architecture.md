# Pipeline Architecture Reference

## Overview

The Prompt Studio pipeline transforms raw input into high-quality prompts through a series of well-defined stages. Each stage produces structured output that feeds into the next.

## Stage Flow

```
Input (raw) → understand → premise_audit → gap_resolution → compile → critique → revise → Package/Deploy
```

## Stage Details

### 1. Understand (`studio_understand`)

- **Purpose**: Extract intent from raw input
- **Output**: Intent Ledger (goal, audience, successCriteria, constraints, gaps, assumptions)
- **Mode**: quick (auto-defaults) or guided (blocking questions)

### 2. Premise Audit

- **Purpose**: Validate assumptions and detect edge cases
- **Output**: Validated intent with risk flags

### 3. Gap Resolution

- **Purpose**: Identify and fill missing information
- **Output**: Complete intent with all required elements

### 4. Compile (`studio_compile`)

- **Purpose**: Render to target prompt format
- **Output**: Compiled prompt text with provenance
- **Targets**: chat_completion, system_prompt, markdown_prompt, etc.

### 5. Critique (`studio_critique`)

- **Purpose**: Evaluate prompt quality
- **Output**: 10-dimension rubric scores, verdict, issues
- **Verdict**: pass (>=40), revise (>=30), fail (<30)

### 6. Revise (`studio_refine`)

- **Purpose**: Improve prompt based on feedback
- **Output**: Refined prompt version
- **Methods**: Natural language feedback or quick actions

### 7. Package

- **Purpose**: Make prompt deployment-ready
- **Output**: Versioned, documented, deployed prompt

## Quick Actions

The following quick actions are supported for studio_refine:

- "shorter" - Reduce token count
- "stricter" - Add more specific constraints
- "more concrete" - Add examples and specifics
- "remove assumptions" - Make implicit knowledge explicit
- "make it a system prompt" - Convert to system role format

## Error Handling

- Critical errors block further processing
- Warnings suggest improvements but don't block
- All stages include provenance for traceability

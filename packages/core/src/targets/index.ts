/**
 * Target Definitions
 * 
 * Versioned output target definitions for rendering.
 */

export * from '../ir'

import type { TargetDefinition } from '../ir'

/**
 * Get all available targets with their definitions
 */
export function getAllTargets(): Record<string, TargetDefinition> {
  return {
    chat_completion: {
      id: 'chat_completion',
      version: '1.0.0',
      name: 'Claude Task Prompt',
      description: 'XML-structured task prompt for Claude',
      constraints: {
        supportsMultiLanguage: true,
        requiresSuccessCriteria: true
      },
      template: `
<instructions>
<context>
{context}
</context>

<task>
{task}
</task>

{constraints_section}

{output_format}

{success_criteria}
</instructions>
      `.trim(),
      requiredFields: ['task', 'context'],
      optionalFields: ['constraints_list', 'output_format']
    },
    
    system_prompt: {
      id: 'system_prompt',
      version: '1.0.0',
      name: 'Claude System Prompt',
      description: 'System prompt describing situation, user, and principles',
      constraints: {
        maxLength: 4000,
        supportsMultiLanguage: true
      },
      template: `
<system_prompt>
{situation}

<user_profile>
{user_profile}
</user_profile>

<principles>
{principles}
</principles>

{decision_rules}
</system_prompt>
      `.trim(),
      requiredFields: ['situation'],
      optionalFields: ['user_profile', 'principles', 'decision_rules']
    },
    
    project_instructions: {
      id: 'project_instructions',
      version: '1.0.0',
      name: 'Claude Project Instructions',
      description: 'Persistent context and conventions for an ongoing workspace',
      constraints: {
        supportsMultiLanguage: true
      },
      template: `
# Project: {project_name}

## Context
{project_context}

## Conventions
{conventions}

## Conventions for this session
{session_conventions}
      `.trim(),
      requiredFields: ['project_name', 'project_context'],
      optionalFields: ['conventions', 'session_conventions']
    },
    
    markdown_prompt: {
      id: 'markdown_prompt',
      version: '1.0.0',
      name: 'Markdown Prompt',
      description: 'Plain text prompt in Markdown format',
      constraints: {
        supportsMultiLanguage: true
      },
      template: `{title}

{body}

## Success Criteria
{success_criteria}
      `.trim(),
      requiredFields: ['title', 'body'],
      optionalFields: ['success_criteria']
    },
    
    two_step_chain: {
      id: 'two_step_chain',
      version: '1.0.0',
      name: 'Two-Step Prompt Chain',
      description: 'Chain of two prompts with input/output contracts',
      constraints: {
        supportsMultiLanguage: false
      },
      template: `
## Step 1: {step1_name}

{step1_description}

**Input Contract:** {step1_input_contract}

**Output Contract:** {step1_output_contract}

**Quality Gate:** {step1_quality_gate}

---

## Step 2: {step2_name}

{step2_description}

**Input Contract:** {step2_input_contract}

**Output Contract:** {step2_output_contract}

**Quality Gate:** {step2_quality_gate}
      `.trim(),
      requiredFields: ['step1_name', 'step1_description', 'step2_name', 'step2_description'],
      optionalFields: ['step1_input_contract', 'step1_output_contract', 'step1_quality_gate', 'step2_input_contract', 'step2_output_contract', 'step2_quality_gate']
    }
  }
}

/**
 * Get a specific target by ID
 */
export function getTarget(id: string): TargetDefinition | undefined {
  const targets = getAllTargets()
  return targets[id]
}

/**
 * List all available target IDs
 */
export function listTargetIds(): string[] {
  return Object.keys(getAllTargets())
}
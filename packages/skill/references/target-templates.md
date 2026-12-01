# Target Templates Reference

## Overview

Targets define how prompts are formatted for specific use cases. Each target has a template and version.

## Available Targets

### chat_completion (Default)

Best for: Standard assistant interactions
Template: `{system}{context}{task}{output_format}{success_criteria}`

### system_prompt

Best for: System-level instructions
Template: `You are a {role}. {behaviors}`

### developer_prompt

Best for: Developer/Engineer tasks
Template: `You are an expert {role}. {context} \n\n Your task is: {task}`

### markdown_prompt

Best for: Documentation and structured content
Template: `{title}\n\n{context}\n\n## Task\n{task}\n\n## Output Format\n{output_format}`

### json_prompt

Best for: Structured output
Template: `{"role": "assistant", "content": {"task": "{task}", "format": "json"}}`

### code_completion

Best for: Code generation
Template: `language\n{imports}\n{instructions}\n{final_code}`

## Template Variables

Variables that can be used in templates:

- `{system}` - System role instruction
- `{context}` - Background information
- `{task}` - Main objective
- `{output_format}` - Required output format
- `{success_criteria}` - How success is measured
- `{constraints_section}` - Any constraints or preferences
- `{goal}` - High-level goal statement
- `{audience}` - Target audience

## Using Targets

To compile to a specific target:

1. Call studio_compile with `targetId` set to your desired target
2. The pipeline will render your intent using that target's template
3. You can then critique and refine as needed

## Adding Custom Targets

Custom targets can be added through the pipeline configuration. They follow the same structure:

```json
{
  "id": "custom_target",
  "version": "1.0.0",
  "template": "Full prompt template with {variables}",
  "description": "When to use this target",
  "tags": ["custom", "additional"]
}
```

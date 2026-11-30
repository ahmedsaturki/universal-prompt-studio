# Rubric Dimensions Reference

## Overview

The critique stage evaluates prompts across 10 dimensions, each scored 1-5 points (5 = best). Total possible score: 50.

## Dimensions

| Dimension       | Weight | Description                                            | Pass Threshold |
| --------------- | ------ | ------------------------------------------------------ | -------------- |
| intent_fidelity | 10%    | Does the prompt match the stated goal?                 | 4+             |
| completeness    | 10%    | Are all necessary context, roles, and format included? | 4+             |
| unambiguity     | 10%    | Are there contradictory or unclear directives?         | 4+             |
| economy         | 10%    | Is the prompt concise without losing meaning?          | 3+             |
| robustness      | 10%    | Does it handle edge cases gracefully?                  | 3+             |
| verifiability   | 10%    | Can success be measured or verified?                   | 3+             |
| format_clarity  | 10%    | Are output format and structure clear?                 | 3+             |
| model_fit       | 10%    | Is the prompt appropriate for the target model?        | 4+             |
| honesty         | 10%    | Are there unrealistic guarantees or absolutes?         | 4+             |
| safety_stakes   | 10%    | Are there safety considerations for output stakes?     | 4+             |

## Scoring Guide

### Score 5 (Excellent)

- Clear, explicit instructions
- No ambiguity whatsoever
- Handles edge cases
- Verifiable success criteria present

### Score 4 (Good)

- Most instructions clear
- Minor ambiguities possible
- Good coverage of requirements

### Score 3 (Adequate)

- Basic requirements met
- Some improvements possible
- May need clarification

### Score 2 (Poor)

- Significant ambiguities
- Missing key elements
- Risk of misunderstanding

### Score 1 (Critical)

- Fundamental flaws
- Contradictory instructions
- Unusable as-is

## Verdict Thresholds

- **Pass**: 40-50 points
- **Revise**: 30-39 points
- **Fail**: 0-29 points

## Deterministic Checks

In addition to rubric scoring, the following checks are performed:

1. **unfilled_placeholders**: Detects `{...}` syntax that wasn't filled
2. **malformed_xml**: Detects invalid `<arg_key>` style tags
3. **contradictory_directives**: Detects conflicting instructions (e.g., "be brief" + "be detailed")
4. **unfilled_args**: Detects missing arguments in multi-turn prompts
5. **output_format_mismatch**: Verifies output format specification matches target

## Getting Issue Fixes

When a critique returns issues, each issue includes:

- `description`: What the problem is
- `severity`: "error" or "warning"
- `location`: Which dimension or check identified it
- `fix`: Suggested improvement
- `autoFixable`: Whether a quick fix exists

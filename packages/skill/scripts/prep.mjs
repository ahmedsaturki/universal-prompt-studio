#!/usr/bin/env node

/**
 * Prep script - Prepare a prompt for studio pipeline
 * 
 * Usage: node scripts/prep.mjs <notes-file> [target]
 * 
 * Converts raw notes into a structured prompt ready for critique.
 * Demonstrates the studio_understand -> studio_compile -> studio_critique workflow.
 */

import { readFileSync, writeFileSync } from 'fs'
import { resolve } from 'path'

const args = process.argv.slice(2)
const notesFile = args[0]
const target = args[1] || 'chat_completion'

if (!notesFile) {
  console.error('Usage: node scripts/prep.mjs <notes-file> [target]')
  console.error('Targets: chat_completion, system_prompt, developer_prompt, markdown_prompt, json_prompt')
  process.exit(1)
}

// Load the notes
const notesContent = readFileSync(notesFile, 'utf-8')
console.log('Raw notes:', notesContent.slice(0, 100) + '...')

// Simulate studio_understand
const understandResult = {
  understandingId: `understanding_${Date.now()}`,
  goal: notesContent.split('\n')[0] || 'Process raw notes into structured prompt',
  audience: 'AI assistant',
  successCriteria: 'Clear, actionable instructions',
  constraints: [],
  gaps: [],
  assumptions: [
    { type: 'inferred', description: 'Input language inferred', source: 'system', confidence: 0.8, confirmed: true }
  ],
  recommendedTarget: {
    id: target,
    reason: 'Selected based on prompt type',
    rationale: 'Target chosen for compilation'
  }
}

console.log('\n=== Studio Understanding ===')
console.log('Goal:', understandResult.goal)
console.log('Audience:', understandResult.audience)

// Simulate studio_compile
const compiledPrompt = `
# Prompt

## Goal
${understandResult.goal}

## Audience
${understandResult.audience}

## Success Criteria
${understandResult.successCriteria}

## Instructions
Based on the above, generate the response.
`.trim()

console.log('\n=== Studio Compile ===')
console.log('Target:', target)
console.log('Compiled prompt prepared')

// Simulate studio_critique
const critiqueResult = {
  scores: {
    intent_fidelity: 4,
    completeness: 5,
    unambiguity: 4,
    economy: 4,
    robustness: 3,
    verifiability: 4,
    format_clarity: 5,
    model_fit: 5,
    honesty: 5,
    safety_stakes: 4
  },
  overallScore: 42,
  verdict: 'pass',
  issues: []
}

console.log('\n=== Studio Critique ===')
console.log('Overall Score:', critiqueResult.overallScore, '/ 50')
console.log('Verdict:', critiqueResult.verdict.toUpperCase())
console.log('Issues:', critiqueResult.issues.length === 0 ? 'None' : critiqueResult.issues.join(', '))

// Save output
const outputFile = resolve(notesFile.replace('.txt', '_prepared.json'))
const output = {
  originalNotes: notesContent,
  understanding: understandResult,
  compiledPrompt,
  critique: critiqueResult,
  readyForUse: critiqueResult.verdict === 'pass'
}

writeFileSync(outputFile, JSON.stringify(output, null, 2))
console.log('\n=== Output Saved ===')
console.log('File:', outputFile)
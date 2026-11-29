#!/usr/bin/env node

/**
 * Improve script - Run the full improve-the-prompt workflow
 * 
 * Usage: node scripts/improve.mjs <prompt-file> [feedback]
 * 
 * This script demonstrates the full prompt improvement cycle:
 * 1. Understand the prompt
 * 2. Critique it
 * 3. Apply feedback
 * 4. Re-critique
 */

import { readFileSync, writeFileSync } from 'fs'
import { resolve } from 'path'

const args = process.argv.slice(2)
const promptFile = args[0]
const feedback = args[1] || 'make it more specific'

if (!promptFile) {
  console.error('Usage: node scripts/improve.mjs <prompt-file> [feedback]')
  process.exit(1)
}

// Load the prompt
const promptContent = readFileSync(promptFile, 'utf-8')
console.log('Original prompt:', promptContent.slice(0, 100) + '...')

// Simulate workflow (in production, this would call the actual pipeline)
console.log('\n=== Studio Workflow ===\n')

console.log('1. studio_understand')
console.log('   Goal: Analyze prompt for issues')
console.log('   Input:', promptContent.slice(0, 50) + '...')

console.log('\n2. studio_critique')
console.log('   Running critique...')

console.log('\n3. studio_refine')
console.log('   Feedback:', feedback)

console.log('\n4. studio_critique (verify)')
console.log('   Checking improved version...')

console.log('\n=== Done ===')
console.log('Save improved prompt to:', resolve(promptFile + '.improved'))

writeFileSync(
  resolve(promptFile + '.improved'),
  `IMPROVED: ${promptContent} (feedback: ${feedback})`
)
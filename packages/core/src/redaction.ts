/**
 * Secret Redaction
 * 
 * Detects and redacts secrets, credentials, and personal identifiers
 * before any model call.
 */

export interface Redaction {
  /** Category of redaction */
  category: string
  
  /** Type */
  type: 'secret' | 'personal_identifier'
  
  /** Span that was redacted (start, end) */
  span: [number, number]
  
  /** What was redacted (for reporting only) */
  original?: string
}

export interface RedactionResult {
  /** Content with secrets redacted */
  content: string
  
  /** Redaction report for logging */
  redactionReport: Redaction[]
}

// Redaction placeholder
const REDACTED = '[REDACTED]'

/**
 * Redact secrets from content
 */
export function redactSecrets(content: string): RedactionResult {
  const redactions: Redaction[] = []
  let redactedContent = content
  let offset = 0
  
  // Patterns for detecting secrets
  const patterns: [RegExp, string][] = [
    [/sk-ant-[A-Za-z0-9]{32,}/g, 'anthropic-api-key'],
    [/xai-[A-Za-z0-9]{32,}/g, 'xai-api-key'],
    [/AKIA[0-9A-Z]{16}/g, 'aws-access-key-id'],
    [/-----BEGIN.*PRIVATE KEY-----[\s\S]*?-----END.*PRIVATE KEY-----/g, 'private-key'],
    [/password["']?\s*[:=]\s*["']?([^"',}\s]+)/gi, 'password'],
    [/api_key["']?\s*[:=]\s*["']?([^"',}\s]+)/gi, 'api-key'],
    [/secret["']?\s*[:=]\s*["']?([^'",}\s]+)/gi, 'secret'],
    [/token["']?\s*[:=]\s*["']?([^'",}\s]+)/gi, 'token'],
    [/\b\d{3}-\d{2}-\d{4}\b/g, 'ssn'],
    [/\b\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, 'credit-card'],
    [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, 'email'],
    [/\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g, 'phone']
  ]
  
  for (const [pattern, category] of patterns) {
    let match
    const allMatches = [...redactedContent.matchAll(pattern)]
    
    for (const m of allMatches) {
      if (!m[0]) break
      
      const start = m.index! + offset
      const end = start + m[0].length
      
      redactions.push({
        category,
        type: category.includes('key') || category.includes('token') || category.includes('password') || category.includes('secret') || category.includes('private') ? 'secret' : 'personal_identifier',
        span: [start, end],
        original: category.includes('key') || category.includes('token') || category.includes('private') ? '[REDACTED]' : m[0]
      })
    }
    
    // Replace all matches
    redactedContent = redactedContent.replace(pattern, REDACTED)
    offset += (REDACTED.length - (m?.[0]?.length ?? 0)) * allMatches.length
  }
  
  return {
    content: redactedContent,
    redactionReport: redactions
  }
}

/**
 * Get redaction summary for logging
 */
export function getRedactionSummary(report: Redaction[]): string {
  const byCategory = new Map<string, number>()
  for (const r of report) {
    byCategory.set(r.category, (byCategory.get(r.category) || 0) + 1)
  }
  
  const entries = Array.from(byCategory.entries())
    .map(([cat, count]) => `${count} ${cat}`)
    .join(', ')
  
  return entries || 'none'
}
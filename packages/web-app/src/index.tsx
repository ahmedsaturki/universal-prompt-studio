/**
 * Prompt Studio Web App - v0.1.8 (Phase 6 + Phase 9)
 *
 * React-based web application for prompt development and management.
 * Features: SSE streaming, real-time progress, rate limits, export, test bench, dark mode
 */

import React from 'react'
import ReactDOM from 'react-dom/client'

import './styles/index.css'

import type { RateLimitStatus } from './types/index'
import type { TestBench } from './types/testBench'
import type { PromptIR } from '@prompt-studio/core'

// ============================================================================
// Imports for App Component
// ============================================================================

import { useSSE } from './hooks/useSSE'
import { UsageIndicator, TokenMeter } from './components/auth/UsageIndicator'
import { ProgressBar } from './components/common/Progress'
import { Button } from './components/common/Button'
import { Menu } from './components/common/Menu'
import { QuickExport, useQuickExport } from './components/export/QuickExport'
import { ErrorBoundary } from './components/common/ErrorBoundary'

// Phase 9: Theme hook
import { useTheme } from './hooks/useTheme'
// Phase 9: Productivity Shortcuts
import { useProductivityShortcuts } from './hooks/useHotkeys'
// Phase 9.4: Offline detection and persistence
import { useOfflineStatus } from './hooks/useOfflineStatus'
import { useOfflinePersistence } from './hooks/useOfflinePersistence'
import { OfflineIndicator } from './components/common/OfflineIndicator'

// ============================================================================
// Type Exports
// ============================================================================

export interface WebAppConfig {
  title?: string
  locale?: 'en' | 'ar'
  apiBaseUrl?: string
}

export interface CaptureInput {
  content: string
  mode: 'quick' | 'guided'
  language: string
  outputLanguage?: string
}

export interface CompileResult {
  ir: PromptIR
  prompt: string
  scores?: Record<string, number>
  verdict?: 'pass' | 'revise' | 'fail'
  assumptions?: Array<{
    type: 'default' | 'inferred'
    description: string
    confidence: number
  }>
  title?: string
  description: string
  id?: string
}

export interface RefineResponse {
  ir: PromptIR
  feedback: string
  results: Array<{
    stage: string
    success: boolean
    durationMs: number
    error?: string
  }>
  traceId: string
  requestId?: string
}

// Export Phase 6 types from types directory
export type {
  PipelineStageId,
  PipelineStageInfo,
  PipelineEvent,
  PipelineRunState,
  PipelineProgressEvent,
  StageProgressEvent,
  StageCompleteEvent,
  TokenUpdateEvent,
  PipelineCompleteEvent,
  PipelineErrorEvent,
  WarningEvent
} from './types/pipeline'

export { PIPELINE_STAGES, STAGE_LABELS } from './types/pipeline'

export type { RateLimitStatus } from './types/rateLimit'

export type {
  TestBench,
  TestBenchmarkSession,
  TestVariant,
  TestResult,
  TestBenchMetrics
} from './types/testBench'

export type {
  ExportFormat,
  ExportFormatInfo,
  ExportSection
} from './types/export'

export { EXPORT_FORMATS } from './types/export'

// ============================================================================
// Store Exports
// ============================================================================

export { usePipelineStore } from './stores/pipelineStore'
export { useAuthStore, useAuth, useRateLimitWarning } from './stores/authStore'
export { useAppStore } from './stores/appStore'

// ============================================================================
// Component Exports - Phase 6 + Phase 9
// ============================================================================

export { Button, type ButtonProps } from './components/common/Button'
export { Card } from './components/common/Card'
export { Modal } from './components/common/Modal'
export { Badge, VerdictBadge } from './components/common/Badge'
export { ProgressBar, StepIndicator } from './components/common/Progress'

// Phase 9.5: PipelineTimeline is lazy-loaded (non-critical for initial render)
const PipelineTimeline = React.lazy(() =>
  import('./components/pipeline/PipelineTimeline').then((m) => ({ default: m.PipelineTimeline }))
)

export { PipelineTimeline }

export { RateLimitBanner, type RateLimitBannerProps } from './components/auth/RateLimitBanner'
export { UsageIndicator, TokenMeter } from './components/auth/UsageIndicator'

export const TestBenchDashboard = React.lazy(() =>
  import('./components/test-bench/TestBenchDashboard')
)
export const ExportDialog = React.lazy(() =>
  import('./components/export/ExportDialog')
)

// Phase 9: Theme export
export { useTheme, type ThemeContextValue } from './hooks/useTheme'
// Phase 9: Productivity Shortcuts
export { useProductivityShortcuts } from './hooks/useHotkeys'
// Phase 9.4: Offline support
export { useOfflinePersistence } from './hooks/useOfflinePersistence'
export { useOfflineStatus } from './hooks/useOfflineStatus'
export { OfflineIndicator } from './components/common/OfflineIndicator'

// Export SSE hooks
export { useSSE, usePipelineStage, type UseSSEReturn, type SSEOptions } from './hooks/useSSE'

// Export API client
export { APIClient, getAPIClient } from './services/apiClient'

// ============================================================================
// Constants
// ============================================================================

const API_BASE_URL = 'http://localhost:3000/v1'

// API key for auth middleware (must start with 'sk_' and be >20 chars)
const API_KEY = import.meta.env.VITE_API_KEY || ''

function apiHeaders(customHeaders: Record<string, string> = {}): Record<string, string> {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    ...customHeaders
  }
  if (API_KEY) {
    h.Authorization = `Bearer ${API_KEY}`
  }
  return h
}

// ============================================================================
// Main App (Phase 6 + Phase 9 Enhanced)
// ============================================================================

const App: React.FC = () => {
  const [language, setLanguage] = React.useState<'en' | 'ar'>('en')
  const [currentScreen, setCurrentScreen] = React.useState<'capture' | 'workspace' | 'test-bench' | 'refine' | 'decompose'>('capture')
  const [result, setResult] = React.useState<CompileResult | null>(null)
  const [rateLimit, setRateLimit] = React.useState<RateLimitStatus>({
    remaining: 100,
    limit: 100,
    used: 0,
    resetAt: new Date(Date.now() + 60000).toISOString(),
    isLimited: false
  })
  const [showExportDialog, setShowExportDialog] = React.useState(false)
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [refineFeedback, setRefineFeedback] = React.useState('')
  const [refineResult, setRefineResult] = React.useState<RefineResponse | null>(null)
  const [decomposeResult, setDecomposeResult] = React.useState<{ steps: Array<{ description: string; target: string; order: number; assumptions: string[] }>; ir: unknown; traceId: string; requestId?: string } | null>(null)
  const [decomposeContent, setDecomposeContent] = React.useState('')

  // Offline status for resetting wasOffline flag
  const { resetWasOffline } = useOfflineStatus()

  // Phase 9: Theme state
  const { theme, resolvedTheme, setTheme, toggleTheme } = useTheme()

  // Phase 9: Productivity Shortcuts
  useProductivityShortcuts()

  // Phase 9.4: Offline persistence for prompt IR data
  const offlinePersistence = useOfflinePersistence<CompileResult>({
    dbName: 'prompt-studio',
    storeName: 'prompts',
    version: 1,
  })

  // Phase 9.3: Quick Export keyboard shortcut (Cmd/Ctrl+E)
  useQuickExport(
    result?.prompt || '',
    result?.ir,
    result?.title,
    result?.description,
    result?.verdict,
    result?.scores,
    (result?.ir as { id?: string } | undefined)?.id ?? 'prompt'
  )

  const mockTestBench: TestBench = {
    id: 'test-bench-1',
    name: 'Sample Test Bench',
    variants: [
      { id: 'v1', input: 'Original input', createdAt: new Date().toISOString() },
      { id: 'v2', input: 'Rewritten input', createdAt: new Date().toISOString() }
    ],
    config: {
      workers: 1,
      stopOnFail: false,
      timeoutSeconds: 30,
      trackTokens: true,
      strictMode: false
    },
    results: [],
    status: 'idle',
    createdAt: new Date().toISOString()
  }

  // Track if we've already loaded persisted data to avoid repeated loads
  const loadedPersistedRef = React.useRef(false)

  // Load persisted IR data on mount (once)
  React.useEffect(() => {
    const loadPersistedData = async () => {
      if (offlinePersistence.isReady && !loadedPersistedRef.current) {
        loadedPersistedRef.current = true
        const all = await offlinePersistence.getAll()
        if (all.length > 0 && !result) {
          // Load the most recent prompt (by key order, which matches creation order)
          const latest = all[all.length - 1]
          setResult(latest.value)
        }
      }
    }
    loadPersistedData()
  }, [offlinePersistence.isReady, offlinePersistence.getAll])

  const handleSetRateLimit = (limit: RateLimitStatus) => {
    setRateLimit(limit)
  }

  const handleNavigate = (screen: 'capture' | 'workspace' | 'test-bench' | 'refine' | 'decompose') => {
    setCurrentScreen(screen)
  }

  const handleExport = (format: 'json' | 'markdown' | 'txt' | 'csv' | 'html') => {
    console.log('Export:', format)
    setShowExportDialog(false)
  }

  const handleRefine = async () => {
    if (!refineFeedback.trim()) return
    // Check if offline before attempting to refine
    if (!navigator.onLine) {
      setError('Cannot refine while offline. Please connect to the internet and try again.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const response = await fetch(`${API_BASE_URL}/refine`, {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({
          ir: result?.ir,
          feedback: refineFeedback
        })
      })
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error?.message || `HTTP ${response.status}`)
      }
      const data = await response.json() as RefineResponse
      setRefineResult(data)
      // Persist refined IR to IndexedDB and update result state
      if (offlinePersistence.isReady && result) {
        const refinedResult: CompileResult = {
          ...result,
          ir: data.ir,
        }
        await offlinePersistence.set(refinedResult.id ?? `prompt-${Date.now()}`, refinedResult)
        setResult(refinedResult)
      }
      // Reset wasOffline flag on successful online operation
      resetWasOffline()
      setCurrentScreen('refine')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  const handleRunTests = () => {
    console.log('Run tests clicked')
  }

  const handleDelete = () => {
    console.log('Delete clicked')
  }

  const handleDecompose = async () => {
    if (!decomposeContent.trim()) return
    // Check if offline before attempting to decompose
    if (!navigator.onLine) {
      setError('Cannot decompose while offline. Please connect to the internet and try again.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const response = await fetch(`${API_BASE_URL}/decompose`, {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({
          content: decomposeContent
        })
      })
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error?.message || `HTTP ${response.status}`)
      }
      const data = await response.json()
      setDecomposeResult(data)
      // Reset wasOffline flag on successful online operation
      resetWasOffline()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  const handleGoBack = () => {
    if (currentScreen === 'workspace') {
      setCurrentScreen('capture')
    }
  }

  // ============================================================================
  // Capture Screen with SSE Integration
  // ============================================================================

  const CaptureScreenWithSSE: React.FC = () => {
    const [content, setContent] = React.useState('')
    const [mode, setMode] = React.useState<'quick' | 'guided'>('quick')
    const [languageState, setLanguageState] = React.useState('en')
    const [sseLoading, setSseLoading] = React.useState(false)
    const [sseError, setSseError] = React.useState<string | null>(null)
    const [pipelineState, setPipelineState] = React.useState<any>(null)

    const { startStream, stopStream, isStreaming, pipelineState: sseState, error: sseErr } = useSSE({
      autoConnect: false
    })

    const { isOnline, wasOffline, resetWasOffline } = useOfflineStatus()

    const handleSubmit = async () => {
      if (!content.trim()) return

      // Check if offline before attempting to compile
      if (!isOnline) {
        setSseError('Cannot compile while offline. Please connect to the internet and try again.')
        return
      }

      setSseLoading(true)
      setSseError(null)
      setPipelineState(null)

      const traceId = `trace_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`

      try {
        // Start SSE streaming
        startStream(`${API_BASE_URL}/compile/stream?traceId=${traceId}`)

        // Make the compile request
        const response = await fetch(`${API_BASE_URL}/compile`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            content,
            mode,
            language: languageState,
            outputLanguage: languageState
          })
        })

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}))
          throw new Error(errorData.error?.message || `HTTP ${response.status}`)
        }

        const data = await response.json()
        setPipelineState(data)
        // Persist to IndexedDB for offline access
        if (offlinePersistence.isReady) {
          await offlinePersistence.set(data.id ?? `prompt-${Date.now()}`, data)
        }
        setResult(data)
        // Reset wasOffline flag on successful online operation
        resetWasOffline()
        setCurrentScreen('workspace')
      } catch (e) {
        // Check if error is due to network failure
        if (!navigator.onLine) {
          setSseError('Network connection lost. Please check your internet and try again.')
        } else {
          setSseError(e instanceof Error ? e.message : 'Unknown error')
        }
      } finally {
        setSseLoading(false)
        stopStream()
      }
    }

    const handlePaste = async () => {
      try {
        const text = await navigator.clipboard.readText()
        setContent(text)
      } catch (e) {
        // Clipboard access not available
      }
    }

    // Update pipeline state from SSE
    React.useEffect(() => {
      if (sseState) {
        setPipelineState((prev: any) => ({
          ...prev,
          ...sseState
        }))
      }
      if (sseErr) {
        setSseError(sseErr)
      }
    }, [sseState, sseErr])

    const rtl = language === 'ar'

    return React.createElement(
      'div',
      { className: 'min-h-screen bg-subtle flex flex-col', dir: rtl ? 'rtl' : 'ltr' },
      React.createElement(
        'header',
        { className: 'bg-primary-600 text-white p-4 shadow-md flex items-center justify-between' },
        React.createElement('h1', { className: 'text-2xl font-bold' }, 'Prompt Studio'),
        // Skip link for accessibility
        React.createElement(
          'a',
          { href: '#main-content', className: 'sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-4 focus:bg-primary-600 focus:text-white' },
          'Skip to main content'
        ),
        React.createElement(
          'div',
          { className: 'flex items-center gap-3' },
          React.createElement(UsageIndicator, {
            inputTokens: (pipelineState as any)?.tokensUsed?.input || 0,
            outputTokens: (pipelineState as any)?.tokensUsed?.output || 0,
            totalTokens: (pipelineState as any)?.tokensUsed?.total || 0,
            className: 'text-white text-sm'
          }),
          React.createElement(
            'button',
            {
              className: 'theme-toggle p-2 rounded-md hover:bg-subtle/80 transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2',
              onClick: () => {
                // Cycle: light -> dark -> system -> light
                const next = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light'
                setTheme(next)
              },
              'aria-label': `Theme: ${theme} (click to change)`,
              title: `Theme: ${theme === 'system' ? 'System (auto)' : theme} (click to cycle light/dark/system)`
            },
            theme === 'light'
              ? // Sun icon
                React.createElement('svg', {
                  key: 'sun', className: 'w-5 h-5', fill: 'none', stroke: 'currentColor',
                  strokeWidth: 2, viewBox: '0 0 24 24', 'aria-hidden': 'true'
                },
                  React.createElement('circle', { cx: 12, cy: 12, r: 4 }),
                  React.createElement('path', { d: 'M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41' })
                )
              : theme === 'dark'
                ? // Moon icon
                  React.createElement('svg', {
                    key: 'moon', className: 'w-5 h-5', fill: 'none', stroke: 'currentColor',
                    strokeWidth: 2, viewBox: '0 0 24 24', 'aria-hidden': 'true'
                  },
                    React.createElement('path', { d: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z' })
                  )
                : // System icon (monitor)
                  React.createElement('svg', {
                    key: 'system', className: 'w-5 h-5', fill: 'none', stroke: 'currentColor',
                    strokeWidth: 2, viewBox: '0 0 24 24', 'aria-hidden': 'true'
                  },
                    React.createElement('rect', { x: 2, y: 3, width: 20, height: 14, rx: 2 }),
                    React.createElement('path', { d: 'M8 21h8m-4-4v4' })
                  )
          ),
          React.createElement(QuickExport, {
              prompt: result?.prompt || '',
              ir: result?.ir,
              title: result?.title,
              description: result?.description,
              verdict: result?.verdict,
              scores: result?.scores,
              promptId: result?.ir?.id ?? 'prompt'
            }),
          React.createElement(OfflineIndicator, { isOnline, wasOffline, onSync: resetWasOffline }),
          React.createElement(
            'button',
            {
              className: 'btn-help p-2 rounded-md hover:bg-subtle/80 transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2',
              onClick: () => alert('Keyboard Shortcuts:\n• Cmd/Ctrl+K — Focus search/input\n• Cmd/Ctrl+S — Save prompt\n• Cmd/Ctrl+C — Copy\n• Cmd/Ctrl+V — Paste\n• Cmd/Ctrl+/ — Open help\n• Cmd/Ctrl+Shift+D — Decompose prompt\n• Cmd/Ctrl+Shift+R — Refine prompt\n• Cmd/Ctrl+E — Quick export (markdown)'),
              'aria-label': 'Open help and shortcuts',
              title: 'Help and shortcuts (Cmd/Ctrl+/)'
            },
            React.createElement('svg', {
              className: 'w-5 h-5',
              fill: 'none',
              stroke: 'currentColor',
              viewBox: '0 0 24 24',
              'aria-hidden': 'true'
            },
              React.createElement('circle', { cx: 12, cy: 12, r: 10 }),
              React.createElement('path', { d: 'M12 16v-4M12 8h.01' })
            )
          )
        )
      ),
      React.createElement(
        'main',
        { id: 'main-content', className: 'flex-1 max-w-3xl mx-auto w-full p-4' },
        React.createElement(
          'div',
          { className: 'bg-card rounded-lg shadow-sm p-6' },
          React.createElement('h2', { className: 'text-xl font-semibold mb-4 text-text' }, 'Create a Prompt'),

          // SSE Progress overlay
          isStreaming && pipelineState && React.createElement(
            'div',
            { className: 'mb-6 p-4 bg-muted rounded-lg border border-border' },
            React.createElement(
              'div',
              { className: 'flex items-center gap-3 mb-2' },
              React.createElement('span', { className: 'text-primary-600 dark:text-primary-400' }, '⏳'),
              React.createElement('span', { className: 'font-medium text-primary-600 dark:text-primary-400' }, 'Processing...')
            ),
            React.createElement(PipelineTimeline, {
              stages: (pipelineState as any)?.pipelineState?.stages || [],
              currentStage: (pipelineState as any)?.pipelineState?.currentStage
            }),
            React.createElement(
              'div',
              { className: 'mt-4' },
              React.createElement(ProgressBar, {
                value: ((pipelineState as any)?.progress || 0) * 100,
                max: 100
              })
            )
          )
        ),
        React.createElement(
          'div',
          { className: 'fixed bottom-0 w-full bg-card border-t border-border shadow-lg p-4' },
          React.createElement(
            'div',
            { className: 'max-w-3xl mx-auto flex gap-2 justify-end' },
            React.createElement(
              'div',
              { className: 'flex gap-2' },
              React.createElement(
                'button',
                {
                  onClick: () => setShowExportDialog(true),
                  disabled: loading || !result,
                  className: 'px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed'
                },
                'Export'
              ),
              result && React.createElement(
                'button',
                {
                  onClick: () => setCurrentScreen('refine'),
                  disabled: loading,
                  className: 'px-4 py-2 bg-secondary-600 text-white rounded hover:bg-secondary-700 disabled:opacity-50 disabled:cursor-not-allowed',
                  title: 'Refine prompt with feedback'
                },
                'Refine'
              )
            )
          )
        )
      )
    )
  }

  const WorkspaceScreen: React.FC<{
    result: CompileResult | null
    error: string | null
    loading: boolean
    setLoading: (v: boolean) => void
    setError: (v: string | null) => void
    onBack: () => void
  }> = ({ result, error, loading, setLoading, setError, onBack }) => {
    return React.createElement(
      'div',
      { className: 'p-4' },
      React.createElement('h2', { className: 'text-xl font-semibold text-text' }, 'Workspace'),
      error && React.createElement('div', { className: 'text-red-600' }, error)
    )
  }

  const TestBenchScreen: React.FC<{
    testBench: any
    onRunTests: () => void
    onDelete: () => void
    showRunButton: boolean
  }> = ({ testBench, onRunTests, onDelete, showRunButton }) => {
    return React.createElement(
      'div',
      { className: 'p-4' },
      React.createElement(TestBenchDashboard, {
        testBench,
        onRunTests,
        onDelete,
        showRunButton
      })
    )
  }

  const RefineScreen: React.FC = () => {
    if (!result?.ir) {
      return React.createElement(
        'div',
        { className: 'p-4' },
        React.createElement('p', { className: 'text-muted' }, 'Please compile a prompt first to refine it.')
      )
    }
    return React.createElement(
      'div',
      { className: 'p-4' },
      React.createElement('h2', { className: 'text-xl font-semibold text-text' }, 'Refine Prompt'),
      refineResult && React.createElement('div', { className: 'mb-4' },
        React.createElement('h3', { className: 'text-lg font-medium mb-3' }, 'Refined IR'),
        React.createElement('pre', { className: 'bg-subtle p-3 rounded border border-border text-sm overflow-x-auto' }, JSON.stringify(refineResult?.ir, null, 2))
      ),
      refineResult && React.createElement('div', { className: 'mb-4' },
        React.createElement('h3', { className: 'text-lg font-medium mb-3' }, 'Stage Results'),
        refineResult?.results && React.createElement('pre', { className: 'bg-subtle p-3 rounded border border-border text-sm overflow-x-auto' }, JSON.stringify(refineResult.results, null, 2))
      ),
      !refineResult && React.createElement('p', { className: 'text-muted' }, 'Enter feedback to refine the prompt'),
      React.createElement('textarea', {
        value: refineFeedback,
        onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => setRefineFeedback(e.target.value),
        className: 'w-full p-3 border rounded mb-4 resize-y',
        placeholder: 'Add feedback for refinement...',
        disabled: loading,
        rows: 3
      }),
      !loading && React.createElement(
        'button',
        {
          onClick: handleRefine,
          disabled: !refineFeedback.trim() || loading,
          className: 'px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed'
        },
        loading ? 'Refining...' : 'Refine Prompt'
      )
    )
  }

  const DecomposeScreen: React.FC = () => {
    return React.createElement(
      'div',
      { className: 'p-4' },
      React.createElement('h2', { className: 'text-xl font-semibold text-text' }, 'Decompose Prompt'),
      decomposeResult && React.createElement('div', { className: 'mb-4' },
        React.createElement('h3', { className: 'text-lg font-medium mb-3 text-text' }, 'Decomposition Steps'),
        React.createElement('pre', { className: 'bg-card p-3 rounded border border-border text-xs overflow-x-auto' }, JSON.stringify(decomposeResult?.steps, null, 2))
      ),
      decomposeResult && React.createElement('div', { className: 'mb-4' },
        React.createElement('h3', { className: 'text-lg font-medium mb-3 text-text' }, 'Generated IR'),
        React.createElement('pre', { className: 'bg-card p-3 rounded border border-border text-sm overflow-x-auto' }, JSON.stringify(decomposeResult?.ir, null, 2))
      ),
      !decomposeResult && React.createElement('p', { className: 'text-muted' }, 'Enter prompt content to decompose'),
      React.createElement('textarea', {
        value: decomposeContent,
        onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => setDecomposeContent(e.target.value),
        className: 'w-full p-3 border rounded mb-4 resize-y',
        placeholder: 'Enter prompt content to decompose...',
        disabled: loading,
        rows: 5
      }),
      !loading && React.createElement(
        'button',
        {
          onClick: handleDecompose,
          disabled: !decomposeContent.trim() || loading,
          className: 'px-4 py-2 bg-primary-600 text-white rounded hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed'
        },
        loading ? 'Decomposing...' : 'Decompose Prompt'
      )
    )
  }

  return React.createElement(
    AppProvider,
    {
      currentScreen,
      result,
      rateLimit,
      rtl: language === 'ar',
      children: React.createElement(
        ErrorBoundary,
        null,
        React.createElement(
          React.Suspense,
          {
            fallback: React.createElement(
              'div',
              { className: 'p-4 text-muted', role: 'status', 'aria-live': 'polite' },
              'Loading...'
            )
          },
          React.createElement(
            React.Fragment,
            null,
        currentScreen === 'capture' && React.createElement(CaptureScreenWithSSE),
        currentScreen === 'workspace' && React.createElement(WorkspaceScreen, {
          result,
          error,
          loading,
          setLoading,
          setError,
          onBack: handleGoBack
        }),
        currentScreen === 'test-bench' && React.createElement(TestBenchScreen, {
          testBench: mockTestBench,
          onRunTests: handleRunTests,
          onDelete: handleDelete,
          showRunButton: true
        }),
        currentScreen === 'refine' && React.createElement(RefineScreen),
        currentScreen === 'decompose' && React.createElement(DecomposeScreen),
        React.createElement(ExportDialog, {
          isOpen: showExportDialog,
          onClose: () => setShowExportDialog(false),
          promptId: result?.ir?.id ?? 'unknown',
          prompt: result?.prompt || '',
          ir: result?.ir,
          title: result?.title,
          description: result?.description,
          verdict: result?.verdict
        })
        )
      )
      )
    }
  )
}

interface AppProviderProps {
  currentScreen: string
  result: CompileResult | null
  rateLimit: RateLimitStatus
  rtl: boolean
  children?: React.ReactNode
}

function AppProvider({ currentScreen, result, rateLimit, rtl, children }: AppProviderProps) {
  return React.createElement(React.Fragment, null, children)
}

// ============================================================================
// Root Render
// ============================================================================

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement)
root.render(
  React.createElement(App)
)

// Phase 9.4: Register Service Worker for offline support
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js').then((registration) => {
      console.log('Service Worker registered with scope:', registration.scope)
    }).catch((err) => {
      console.error('Service Worker registration failed:', err)
    })
  })
}
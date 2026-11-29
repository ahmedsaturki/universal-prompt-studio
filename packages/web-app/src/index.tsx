/**
 * Prompt Studio Web App - v0.1.8 (Phase 6)
 *
 * React-based web application for prompt development and management.
 * Features: SSE streaming, real-time progress, rate limits, export, test bench
 */

import React from 'react'
import ReactDOM from 'react-dom/client'

import type { RateLimitStatus } from './types/index'
import type { TestBench } from './types/testBench'
import type { PromptIR } from '@prompt-studio/core'

// ============================================================================
// Imports for App Component
// ============================================================================

import { useSSE } from './hooks/useSSE'
import { UsageIndicator, TokenMeter } from './components/auth/UsageIndicator'
import { PipelineTimeline } from './components/pipeline/PipelineTimeline'
import { ProgressBar } from './components/common/Progress'
import { ExportDialog } from './components/export/ExportDialog'
import { TestBenchDashboard } from './components/test-bench/TestBenchDashboard'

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
// Component Exports - Phase 6
// ============================================================================

export { Button, type ButtonProps } from './components/common/Button'
export { Card } from './components/common/Card'
export { Modal } from './components/common/Modal'
export { Badge, VerdictBadge } from './components/common/Badge'
export { ProgressBar, StepIndicator } from './components/common/Progress'

export { PipelineTimeline } from './components/pipeline/PipelineTimeline'

export { RateLimitBanner, type RateLimitBannerProps } from './components/auth/RateLimitBanner'
export { UsageIndicator, TokenMeter } from './components/auth/UsageIndicator'

export { TestBenchDashboard } from './components/test-bench/TestBenchDashboard'
export { ExportDialog } from './components/export/ExportDialog'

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
// Main App (Phase 6 Enhanced with SSE Streaming)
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

  const handleCompile = async (content: string) => {
    setLoading(true)
    setError(null)

    const response = await fetch(`${API_BASE_URL}/compile`, {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        content,
        mode: 'quick',
        language: language
      })
    }).catch((e: unknown) => {
      throw new Error(e instanceof Error ? e.message : 'Unknown error')
    })

    if (!response.ok) {
      throw new Error('Failed to compile')
    }

    const data = await response.json()
    setResult(data)
    setCurrentScreen('workspace')
    setLoading(false)
  }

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

    const handleSubmit = async () => {
      if (!content.trim()) return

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
        setCurrentScreen('workspace')
      } catch (e) {
        setSseError(e instanceof Error ? e.message : 'Unknown error')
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
      { className: 'min-h-screen bg-gray-50 flex flex-col', dir: rtl ? 'rtl' : 'ltr' },
      React.createElement(
        'header',
        { className: 'bg-primary-600 text-white p-4 shadow-md flex items-center justify-between' },
        React.createElement('h1', { className: 'text-2xl font-bold' }, 'Prompt Studio'),
        React.createElement(
          'div',
          { className: 'flex items-center gap-3' },
          React.createElement(UsageIndicator, {
            inputTokens: (pipelineState as any)?.tokensUsed?.input || 0,
            outputTokens: (pipelineState as any)?.tokensUsed?.output || 0,
            totalTokens: (pipelineState as any)?.tokensUsed?.total || 0,
            className: 'text-white text-sm'
          })
        )
      ),
      React.createElement(
        'main',
        { className: 'flex-1 max-w-3xl mx-auto w-full p-4' },
        React.createElement(
          'div',
          { className: 'bg-white rounded-lg shadow-sm p-6' },
          React.createElement('h2', { className: 'text-xl font-semibold mb-4' }, 'Create a Prompt'),

          // SSE Progress overlay
          isStreaming && pipelineState && React.createElement(
            'div',
            { className: 'mb-6 p-4 bg-blue-50 rounded-lg border border-blue-200' },
            React.createElement(
              'div',
              { className: 'flex items-center gap-3 mb-2' },
              React.createElement('span', { className: 'text-blue-600' }, '⏳'),
              React.createElement('span', { className: 'font-medium text-blue-800' }, 'Processing...')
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
          { className: 'fixed bottom-0 w-full bg-white border-t shadow-lg p-4' },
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
      React.createElement('h2', { className: 'text-xl font-semibold' }, 'Workspace'),
      error && React.createElement('div', { className: 'text-red-500' }, error)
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
        React.createElement('p', { className: 'text-gray-600' }, 'Please compile a prompt first to refine it.')
      )
    }
    return React.createElement(
      'div',
      { className: 'p-4' },
      React.createElement('h2', { className: 'text-xl font-semibold' }, 'Refine Prompt'),
      refineResult && React.createElement('div', { className: 'mb-4' },
        React.createElement('h3', { className: 'text-lg font-medium mb-3' }, 'Refined IR'),
        React.createElement('pre', { className: 'bg-white p-3 rounded border border-gray-200 text-sm overflow-x-auto' }, JSON.stringify(refineResult?.ir, null, 2))
      ),
      refineResult && React.createElement('div', { className: 'mb-4' },
        React.createElement('h3', { className: 'text-lg font-medium mb-3' }, 'Stage Results'),
        refineResult?.results && React.createElement('pre', { className: 'bg-white p-3 rounded border border-gray-200 text-sm overflow-x-auto' }, JSON.stringify(refineResult.results, null, 2))
      ),
      !refineResult && React.createElement('p', { className: 'text-gray-600' }, 'Enter feedback to refine the prompt'),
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
      React.createElement('h2', { className: 'text-xl font-semibold' }, 'Decompose Prompt'),
      decomposeResult && React.createElement('div', { className: 'mb-4' },
        React.createElement('h3', { className: 'text-lg font-medium mb-3' }, 'Decomposition Steps'),
        React.createElement('pre', { className: 'bg-white p-3 rounded border border-gray-200 text-xs overflow-x-auto' }, JSON.stringify(decomposeResult?.steps, null, 2))
      ),
      decomposeResult && React.createElement('div', { className: 'mb-4' },
        React.createElement('h3', { className: 'text-lg font-medium mb-3' }, 'Generated IR'),
        React.createElement('pre', { className: 'bg-white p-3 rounded border border-gray-200 text-sm overflow-x-auto' }, JSON.stringify(decomposeResult?.ir, null, 2))
      ),
      !decomposeResult && React.createElement('p', { className: 'text-gray-600' }, 'Enter prompt content to decompose'),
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
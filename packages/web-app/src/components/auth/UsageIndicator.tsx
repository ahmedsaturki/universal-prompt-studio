/**
 * Phase 6 Usage Indicator Component
 * Real-time token usage display for API calls
 */

import React from 'react'

export interface UsageIndicatorProps {
  inputTokens?: number
  outputTokens?: number
  totalTokens?: number
  costEstimate?: number
  showCost?: boolean
  className?: string
  compact?: boolean
}

export const UsageIndicator: React.FC<UsageIndicatorProps> = ({
  inputTokens = 0,
  outputTokens = 0,
  totalTokens,
  costEstimate,
  showCost = false,
  className = '',
  compact = false
}) => {
  const computedTotal = totalTokens ?? (inputTokens + outputTokens)
  const formattedInput = inputTokens.toLocaleString()
  const formattedOutput = outputTokens.toLocaleString()
  const formattedTotal = computedTotal.toLocaleString()

  // Estimate cost based on typical pricing (this would come from API in production)
  const estimatedCost = costEstimate ?? (computedTotal * 0.0001) // $0.0001 per token estimate
  const formattedCost = `$${estimatedCost.toFixed(4)}`

  if (compact) {
    return React.createElement(
      'div',
      {
        className: [
          'flex items-center gap-2 px-3 py-1.5 bg-gray-100 rounded-full text-xs',
          className
        ].join(' ')
      },
      React.createElement('span', { className: 'font-mono' }, `${formattedTotal} tok`),
      showCost && React.createElement('span', { className: 'text-gray-600' }, `$${estimatedCost.toFixed(4)}`)
    )
  }

  return React.createElement(
    'div',
    {
      className: [
        'bg-white border border-gray-200 rounded-lg p-4 shadow-sm',
        className
      ].join(' ')
    },
    React.createElement(
      'div',
      { className: 'flex items-center justify-between mb-3' },
      React.createElement(
        'h4',
        { className: 'text-sm font-medium text-gray-700' },
        'Token Usage'
      ),
      React.createElement(
        'span',
        { className: 'text-xs text-gray-500' },
        new Date().toISOString().split('T')[0]
      )
    ),
    React.createElement(
      'div',
      { className: 'grid grid-cols-3 gap-4 text-center' },
      React.createElement(
        'div',
        null,
        React.createElement('div', { className: 'text-xl font-semibold text-primary-600' }, formattedInput),
        React.createElement('p', { className: 'text-xs text-gray-500' }, 'Input')
      ),
      React.createElement(
        'div',
        null,
        React.createElement('div', { className: 'text-xl font-semibold text-secondary-600' }, formattedOutput),
        React.createElement('p', { className: 'text-xs text-gray-500' }, 'Output')
      ),
      React.createElement(
        'div',
        null,
        React.createElement('div', { className: 'text-xl font-semibold text-green-600' }, formattedTotal),
        React.createElement('p', { className: 'text-xs text-gray-500' }, 'Total')
      )
    ),
    showCost && React.createElement(
      'div',
      { className: 'mt-3 pt-3 border-t border-gray-100 flex items-center justify-between' },
      React.createElement('span', { className: 'text-xs text-gray-600' }, 'Estimated Cost'),
      React.createElement('span', { className: 'font-medium text-gray-900' }, formattedCost)
    )
  )
}

export interface TokenMeterProps {
  input: number
  output: number
  max?: number
  className?: string
}

export const TokenMeter: React.FC<TokenMeterProps> = ({
  input,
  output,
  max = 100000,
  className = ''
}) => {
  const total = input + output
  const percentage = Math.min(100, (total / max) * 100)

  const getPercentageColor = (pct: number) => {
    if (pct < 60) return 'bg-green-500'
    if (pct < 85) return 'bg-amber-500'
    return 'bg-red-500'
  }

  return React.createElement(
    'div',
    { className: `w-full ${className}` },
    React.createElement(
      'div',
      { className: 'flex justify-between items-center mb-1' },
      React.createElement(
        'span',
        { className: 'text-xs text-gray-500' },
        'Total Tokens: ' + total.toLocaleString()
      ),
      React.createElement(
        'span',
        { className: 'text-xs text-gray-600' },
        `${percentage.toFixed(0)}%`
      )
    ),
    React.createElement(
      'div',
      { className: 'w-full bg-gray-200 rounded-full h-2' },
      React.createElement(
        'div',
        {
          className: [
            'h-2 rounded-full transition-all duration-300',
            getPercentageColor(percentage)
          ].join(' '),
          style: { width: `${percentage}%` }
        }
      )
    )
  )
}

export default UsageIndicator
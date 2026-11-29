/**
 * Phase 9.4 Offline Indicator Component
 * Displays current online/offline status in the UI with sync capability
 */

import React from 'react'
import { useOfflineStatus } from './../../hooks/useOfflineStatus'

interface OfflineIndicatorProps {
  showNetworkOnly?: boolean
  className?: string
  onSync?: () => void
}

export function OfflineIndicator({ showNetworkOnly = false, className = '', onSync }: OfflineIndicatorProps) {
  const { isOnline, wasOffline, resetWasOffline } = useOfflineStatus()

  if (showNetworkOnly && isOnline) return null

  const handleSync = () => {
    if (onSync) onSync()
    resetWasOffline()
  }

  return (
    <div
      className={`fixed bottom-4 right-4 z-50 flex items-center gap-2 px-4 py-2 rounded-lg shadow-lg transition-all duration-200 ${
        isOnline
          ? 'bg-green-50 border border-green-200'
          : 'bg-red-50 border border-red-200'
      } ${className}`}
    >
      <div className="flex items-center gap-1">
        {isOnline ? (
          <>
            <svg className="w-4 h-4 text-green-600" fill="currentColor" viewBox="0 0 24 24">
              <path d="M9 12l2 2 4-4M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z"/>
            </svg>
            <span className="text-sm font-medium text-green-800">Online</span>
          </>
        ) : (
          <>
            <svg className="w-4 h-4 text-red-600" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h-2v-2h2V7h2v6h2v2h-2v6z"/>
            </svg>
            <span className="text-sm font-medium text-red-800">Offline</span>
          </>
        )}
      </div>
      {wasOffline && isOnline && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-600">Was offline</span>
          <button
            type="button"
            onClick={handleSync}
            className="text-xs px-2 py-1 bg-green-100 text-green-800 rounded hover:bg-green-200 transition-colors"
            title="Mark as synced"
          >
            Synced
          </button>
        </div>
      )}
      {wasOffline && !isOnline && (
        <span className="text-xs text-gray-600">Working offline</span>
      )}
    </div>
  )
}
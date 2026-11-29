/**
 * Phase 9.4 Offline Detection Hook
 * Provides online/offline status detection using navigator.onLine
 * and Service Worker communication
 */

import React from 'react'

export interface OfflineStatus {
  isOnline: boolean
  wasOffline: boolean
}

export function useOfflineStatus(): OfflineStatus & { resetWasOffline: () => void } {
  const [isOnline, setIsOnline] = React.useState(() => navigator.onLine)
  const [wasOffline, setWasOffline] = React.useState(false)

  const resetWasOffline = React.useCallback(() => {
    setWasOffline(false)
  }, [])

  React.useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      setWasOffline(true)
    }

    const handleOffline = () => {
      setIsOnline(false)
      setWasOffline(true)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  return { isOnline, wasOffline, resetWasOffline }
}

export function useServiceWorkerStatus(): {
  isSupported: boolean
  isRegistered: boolean
  isControlling: boolean
} {
  const [isSupported, setIsSupported] = React.useState(() => 'serviceWorker' in navigator)
  const [isRegistered, setIsRegistered] = React.useState(false)
  const [isControlling, setIsControlling] = React.useState(false)

  React.useEffect(() => {
    if (!isSupported) return

    navigator.serviceWorker.ready.then((registration) => {
      setIsRegistered(true)
      if (registration.active) {
        setIsControlling(true)
      }
    })

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      setIsControlling(true)
    })
  }, [isSupported])

  return { isSupported, isRegistered, isControlling }
}
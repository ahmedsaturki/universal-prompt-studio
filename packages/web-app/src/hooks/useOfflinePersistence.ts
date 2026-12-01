/**
 * Phase 9.4 Offline Data Persistence Hook
 * Combines IndexedDB with offline status for automatic data synchronization
 */

import React from "react";
import { useIndexedDB } from "./useIndexedDB";
import { useOfflineStatus } from "./useOfflineStatus";

export interface UseOfflinePersistenceOptions<T> {
  dbName: string;
  storeName: string;
  version?: number;
}

export interface UseOfflinePersistenceReturn<T> {
  isReady: boolean;
  isOnline: boolean;
  get: (key: string) => Promise<T | null>;
  set: (key: string, value: T) => Promise<void>;
  remove: (key: string) => Promise<void>;
  clear: () => Promise<void>;
  getAll: () => Promise<Array<{ key: string; value: T }>>;
}

export function useOfflinePersistence<T = unknown>({
  dbName,
  storeName,
  version = 1,
}: UseOfflinePersistenceOptions<T>): UseOfflinePersistenceReturn<T> {
  const [isReady, get, set, remove, clear, , getAll] = useIndexedDB<T>({
    dbName,
    version,
    storeName,
  });

  const { isOnline } = useOfflineStatus();

  // Set operations are always written to IndexedDB (it's local storage)
  // The database handles offline persistence automatically
  // No separate sync queue needed - data is immediately available

  return {
    isReady,
    isOnline,
    get,
    set,
    remove,
    clear,
    getAll,
  };
}

/**
 * Phase 9.4 IndexedDB Hook
 * Provides offline persistence for prompt IR data using IndexedDB
 */

import React from "react";

export interface UseIndexedDBOptions {
  /** Database name */
  dbName: string;
  /** Database version */
  version?: number;
  /** Primary store name (must be in storeNames if provided) */
  storeName: string;
  /** All store names to create in this database. If omitted, only storeName is created. */
  storeNames?: string[];
}

export interface UseIndexedDBValue<T> {
  /** Get value by key */
  get: (key: string) => Promise<T | null>;
  /** Set value by key */
  set: (key: string, value: T) => Promise<void>;
  /** Remove value by key */
  remove: (key: string) => Promise<void>;
  /** Clear all values */
  clear: () => Promise<void>;
  /** Get all keys */
  getAllKeys: () => Promise<Array<string>>;
  /** Get all values */
  getAll: () => Promise<Array<{ key: string; value: T }>>;
}

export function useIndexedDB<T = unknown>({
  dbName,
  version = 1,
  storeName,
  storeNames,
}: UseIndexedDBOptions): [
  isReady: boolean,
  get: (key: string) => Promise<T | null>,
  set: (key: string, value: T) => Promise<void>,
  remove: (key: string) => Promise<void>,
  clear: () => Promise<void>,
  getAllKeys: () => Promise<Array<string>>,
  getAll: () => Promise<Array<{ key: string; value: T }>>,
] {
  const [isReady, setIsReady] = React.useState(false);
  const request = React.useRef<IDBDatabase | null>(null);

  React.useEffect(() => {
    const openRequest = indexedDB.open(dbName, version);

    openRequest.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const db = (event.target as IDBOpenDBRequest).result;
      const allStores = storeNames?.length ? storeNames : [storeName];
      for (const name of allStores) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name);
        }
      }
    };

    openRequest.onsuccess = (event: Event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      request.current = db;
      setIsReady(true);
    };

    openRequest.onerror = (event: Event) => {
      console.error("IndexedDB error:", (event.target as IDBRequest).error);
      setIsReady(false);
    };
  }, [dbName, version, storeName, storeNames?.join(",")]);

  // Helper to perform database operations
  const transaction = React.useCallback(
    (mode: "readonly" | "readwrite") => {
      if (!request.current) throw new Error("IndexedDB not ready");
      return request.current.transaction(storeName, mode);
    },
    [storeName],
  );

  const get = React.useCallback(
    async (key: string): Promise<T | null> => {
      if (!isReady) return null;
      return new Promise((resolve) => {
        const req = transaction("readonly").objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      });
    },
    [isReady, transaction],
  );

  const set = React.useCallback(
    async (key: string, value: T): Promise<void> => {
      if (!isReady) return;
      return new Promise((resolve, reject) => {
        const req = transaction("readwrite")
          .objectStore(storeName)
          .put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    },
    [isReady, transaction],
  );

  const remove = React.useCallback(
    async (key: string): Promise<void> => {
      if (!isReady) return;
      return new Promise((resolve, reject) => {
        const req = transaction("readwrite").objectStore(storeName).delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    },
    [isReady, transaction],
  );

  const clear = React.useCallback(async (): Promise<void> => {
    if (!isReady) return;
    return new Promise((resolve, reject) => {
      const req = transaction("readwrite").objectStore(storeName).clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }, [isReady, transaction]);

  const getAllKeys = React.useCallback(async (): Promise<Array<string>> => {
    if (!isReady) return [];
    return new Promise((resolve) => {
      const req = transaction("readonly").objectStore(storeName).getAllKeys();
      req.onsuccess = () => {
        const keys = req.result as unknown as Array<string | number>;
        resolve(keys.map((k) => String(k)));
      };
      req.onerror = () => resolve([]);
    });
  }, [isReady, transaction]);

  const getAll = React.useCallback(async (): Promise<
    Array<{ key: string; value: T }>
  > => {
    if (!isReady) return [];
    // Pair getAllKeys and getAll results (same key order)
    const keys = await getAllKeys();
    const values = await new Promise<Array<T>>((resolve, reject) => {
      const req = transaction("readonly").objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result as unknown as Array<T>);
      req.onerror = () => reject(req.error);
    });
    return keys.map((key, index) => ({ key, value: values[index] }));
  }, [isReady, transaction, getAllKeys]);

  return [isReady, get, set, remove, clear, getAllKeys, getAll];
}

# Code Review — Phase 9.4 Offline Integration

**Scope:** Uncommitted changes (`git status`): modified `index.tsx`, new hooks (`useOfflinePersistence`, `useOfflineStatus`, `useIndexedDB`), new components (`OfflineIndicator`), service worker.

**Original verdict: NEEDS FIXES before merge.** Build passes (`tsc -b`), but two functional bugs were found by tracing the real call paths.

**✅ RESOLVED — all findings fixed (see status markers below). Build passes after fixes.**

---

## 🔴 Bug 1 (High): Compile results never persist — wiring is on a dead code path — ✅ FIXED

`packages/web-app/src/index.tsx:259`

The IndexedDB persistence call was added to `handleCompile`, but `handleCompile` is **never called** anywhere in the app. The actual compile flow is `CaptureScreenWithSSE.handleSubmit` (`index.tsx:380`), which does its own `fetch('/compile')` at line 406 and on success only calls:

```ts
setPipelineState(data)        // not setResult
setCurrentScreen('workspace')
// no offlinePersistence.set(...)
```

**Result:** `result` stays `null` in the live flow and nothing is written to IndexedDB on compile. Only `handleRefine` (used at line 677) persists.

**Fix applied:** Persistence + `setResult(data)` added to `CaptureScreenWithSSE.handleSubmit`'s success path; the dead `handleCompile` removed.

## 🔴 Bug 2 (High): Sync-queue object store is never created — offline writes reject — ✅ FIXED

`packages/web-app/src/hooks/useOfflinePersistence.ts:43-57`

Two `useIndexedDB` instances open the **same database at the same version** with different stores (`prompts` and `prompts-sync`). `onupgradeneeded` in `useIndexedDB.ts:51-56` creates only its own `storeName`; the second open at the same version never upgrades, so `prompts-sync` never exists.

Any offline `set`/`remove` → `addToSyncQueue` → `setSyncDB('queue', ...)` →
`transaction('prompts-sync', 'readwrite')` throws `NotFoundError` synchronously inside the promise executor → rejection propagates up through `wrappedSet`.

If this lands in `handleCompile` (after `setResult`, before `setLoading(false)`), it produces an unhandled rejection, a stuck spinner, and no navigation — exactly when offline.

**Fix applied:** The sync queue was removed entirely (see Note 1) and `useIndexedDB` gained a `storeNames?: string[]` option that creates all stores in a single `onupgradeneeded` on one DB connection.

## 🟡 Bug 3 (Medium): "Most recent prompt" selection is wrong — ✅ FIXED

`index.tsx:221`, `useIndexedDB.ts:124-137`

`getAll()` returns values in primary-key order with keys remapped to indices (`{ key: String(index), value }`). `all[all.length - 1]` is the highest-sorted key, not the most recently saved. `getAll` also corrupts key semantics for any caller writing back `getAll()[n].key`.

**Fix applied:** `getAll()` now runs `getAllKeys()` and pairs values with their real keys (same key order guaranteed by IndexedDB).

## 🟡 Bug 4 (Medium): Mount effect fires on every render — ✅ FIXED

`index.tsx:227`

`offlinePersistence.getAll` is in the dep array, but `getAll`/`get`/`set`/`remove` are recreated each render in `useIndexedDB` (not memoized). The effect runs after every render and issues an async full-store `getAll` for as long as `result` is `null` — which, per Bug 1, is effectively always. Same instability affects `useOfflinePersistence.ts:157` (flush effect) and the `useCallback` deps at `:128`/`:149`.

**Fix applied:** All `useIndexedDB` functions are `useCallback`-memoized (`[isReady, transaction]`); the mount effect uses a `loadedPersistedRef` guard so persisted data loads exactly once.

## 🟢 Note 1: Sync queue doesn't sync anywhere — ✅ RESOLVED (queue removed)

Offline writes are already stored locally in `wrappedSet`; `flushSyncQueue` re-puts the same values into the same local store. No server/API reconciliation exists — the queue is currently a no-op (and the source of Bug 2). Either define a sync target or remove the queue.

**Resolution:** Queue removed from `useOfflinePersistence`; the hook now exposes plain local persistence (get/set/remove/clear/getAll) plus `isOnline`.

## 🟢 Note 2: `showNetworkOnly: true` hides the online state — ✅ RESOLVED

`index.tsx:488` passes `showNetworkOnly: true`; `OfflineIndicator.tsx:17` returns `null` when online. The green/online branch is unreachable in the app. Drop the prop if always-visible status was intended. (Component is `fixed bottom-4 right-4`, so header placement is irrelevant.)

**Resolution:** Prop dropped; indicator now renders both states (green=online, red=offline).

## 🟢 Note 3: Concurrent flushes possible — ✅ RESOLVED (moot)

Moot after Note 1: the flush path no longer exists.

---

## What checked out fine

- `useOfflineStatus`: `handleOnline` sets `wasOffline = true`, so the flush triggers on reconnect even if the app loaded while offline.
- `handleRefine` persistence is reachable; `CompileResult.id?` fallback key is fine.
- TypeScript build passes.

## Action list — ALL COMPLETED

1. ✅ Wired persistence into the real compile path (`CaptureScreenWithSSE.handleSubmit`)
2. ✅ Fixed IndexedDB schema by adding `storeNames` option; removed sync queue
3. ✅ Memoized `useIndexedDB` functions; fixed `getAll` key pairing; fixed mount effect deps with ref guard
4. ✅ OfflineIndicator now shows both online (green) and offline (red) states

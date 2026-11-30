"""Phase 9.4 E2E verification: service worker, offline indicator, IndexedDB persistence."""
import sys
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:3002'
results = []

def check(name, ok, detail=''):
    results.append((name, ok, detail))
    print(f"{'PASS' if ok else 'FAIL'} - {name}" + (f" ({detail})" if detail else ''))

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    context = browser.new_context()
    page = context.new_page()

    console_errors = []
    page.on('pageerror', lambda e: console_errors.append(str(e)))

    page.goto(BASE, wait_until='networkidle')
    check('app loads', page.locator('#root').inner_text().strip() != '', 'root rendered')

    # 1. Service worker registration
    page.wait_for_timeout(1500)
    sw_state = page.evaluate("""async () => {
        if (!('serviceWorker' in navigator)) return 'unsupported'
        const reg = await navigator.serviceWorker.getRegistration()
        if (!reg) return 'not-registered'
        return reg.active ? 'active' : (reg.installing ? 'installing' : 'registered')
    }""")
    check('service worker registered', sw_state in ('active', 'registered', 'installing'), sw_state)

    # 2. OfflineIndicator present in DOM (green/online by default)
    body_text = page.locator('body').inner_text()
    check('offline indicator shows Online', 'Online' in body_text)

    # 3. Go offline
    context.set_offline(True)
    page.wait_for_timeout(500)
    body_text = page.locator('body').inner_text()
    check('indicator flips to Offline', 'Offline' in body_text and 'Online' not in body_text.replace('Offline', ''))

    # 4. App shell still served from cache while offline (SW network-first HTML fallback)
    page.reload(wait_until='domcontentloaded')
    page.wait_for_timeout(1000)
    check('app shell loads while offline', page.locator('#root').inner_text().strip() != '')

    # 5. IndexedDB persistence: write a record, reload, read back
    wrote = page.evaluate("""async () => {
        const db = await new Promise((res, rej) => {
            const r = indexedDB.open('prompt-studio', 1)
            r.onsuccess = () => res(r.result)
            r.onerror = () => rej(r.error)
        })
        await new Promise((res, rej) => {
            const tx = db.transaction('prompts', 'readwrite')
            tx.objectStore('prompts').put({ title: 'e2e-check', prompt: 'x' }, 'prompt-e2e-1')
            tx.oncomplete = res
            tx.onerror = () => rej(tx.error)
        })
        db.close()
        return true
    }""")
    check('write to IndexedDB store', bool(wrote))

    page.reload(wait_until='networkidle')
    page.wait_for_timeout(800)
    readback = page.evaluate("""async () => {
        const db = await new Promise((res, rej) => {
            const r = indexedDB.open('prompt-studio', 1)
            r.onsuccess = () => res(r.result)
            r.onerror = () => rej(r.error)
        })
        const v = await new Promise((res, rej) => {
            const tx = db.transaction('prompts', 'readonly')
            const q = tx.objectStore('prompts').get('prompt-e2e-1')
            q.onsuccess = () => res(q.result)
            q.onerror = () => rej(q.error)
        })
        db.close()
        return v
    }""")
    check('persisted record survives reload', bool(readback) and readback.get('title') == 'e2e-check',
          f"title={readback.get('title') if readback else None}")

    # 6. Back online -> Synced button appears (wasOffline flag)
    context.set_offline(False)
    # Playwright's set_offline doesn't fire native 'online' event, dispatch manually
    page.evaluate("""window.dispatchEvent(new Event('online'))""")
    page.wait_for_timeout(1000)
    body_text = page.locator('body').inner_text()
    check('Synced button appears after reconnect', 'Synced' in body_text)
    if 'Synced' in body_text:
        page.get_by_role('button', name='Synced').click()
        page.wait_for_timeout(300)
        check('Synced button clears flag', 'Synced' not in page.locator('body').inner_text())

    # 7. No uncaught page errors (console noise like SW logs is fine)
    fatal = [e for e in console_errors if 'exports is not defined' in e or 'Failed to fetch' not in e]
    check('no uncaught page errors', len(fatal) == 0, '; '.join(fatal[:2]))

    browser.close()

failed = [r for r in results if not r[1]]
print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
sys.exit(1 if failed else 0)

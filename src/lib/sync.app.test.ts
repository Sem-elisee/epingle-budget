import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Link } from './engine'
import type { Shared } from './merge'
import type { Category, Tx } from './types'

/** L'app entière sans l'écran : vrais modules, un par onglet, sur un petit navigateur et un petit service en mémoire. */
vi.setConfig({ testTimeout: 60_000 })
vi.stubEnv('VITE_SYNC_URL', 'https://x.supabase.co')
vi.stubEnv('VITE_SYNC_KEY', 'sb_publishable_k')

type Any = any
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const until = async (f: () => boolean, ms = 8000) => { for (const t = Date.now(); !f();) { if (Date.now() - t > ms) throw new Error('jamais'); await new Promise((r) => setImmediate(r)) } }
declare const setImmediate: (f: (x?: unknown) => void) => void

let disk: Map<string, Any>, rows: Map<string, { version: number; data: string }>, boxes: Map<string, string>, log: string[]
let page: { dialog: boolean; full: boolean; unreadable: string; clock: number; answer: (name: string, args: Any) => Response | undefined }

function browser() {
  const store = disk = new Map(), bus = new Set<Any>(), local = new Map<string, string>()
  rows = new Map(); boxes = new Map(); log = []
  page = { dialog: false, full: false, unreadable: '', clock: 0, answer: () => undefined }
  const here = page
  // Transactions en série, tout ou rien, comme IndexedDB.
  let line = Promise.resolve()
  const transaction = () => {
    const jobs: (() => void)[] = []
    const t: Any = { objectStore: () => ({ transaction: t, get: (k: string) => ask(() => { if (k === here.unreadable) throw new Error('illisible'); return staged.get(k) }), put: (v: unknown, k: string) => { const c = structuredClone(v); return ask(() => { if (here.full) throw new Error('plein'); staged.set(k, c) }) }, delete: (k: string) => ask(() => staged.delete(k)) }) }
    let staged = new Map<string, Any>()
    const ask = (f: () => unknown) => { const r: Any = { transaction: t }; jobs.push(() => { try { r.result = f() } catch (e) { r.error = e; r.onerror?.(); throw e } r.onsuccess?.() }); return r }
    line = line.then(() => new Promise<void>((done) => {
      staged = new Map(store)
      const step = () => setImmediate(() => {
        try { const job = jobs.shift(); if (job) { job(); return step() } } catch (e) { t.error = e; t.onabort?.(); return done() }
        store.clear()
        for (const [k, v] of staged) store.set(k, v)
        t.oncomplete?.()
        done()
      })
      step()
    }))
    return t
  }
  vi.stubGlobal('indexedDB', { open() { const r: Any = {}; setImmediate(() => { r.result = { transaction, createObjectStore() {} }; r.onsuccess?.() }); return r } })
  vi.stubGlobal('BroadcastChannel', class {
    f: Any; constructor(public name: string) { bus.add(this) }
    addEventListener(_: string, f: Any) { this.f = f }
    postMessage(data: unknown) { for (const x of bus) if (x !== this && x.name === this.name) setTimeout(() => x.f?.({ data }), 5) }
  })
  vi.stubGlobal('localStorage', { getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => local.set(k, v), removeItem: (k: string) => local.delete(k) })
  vi.stubGlobal('document', { querySelector: () => (here.dialog ? {} : null), addEventListener() {}, hidden: false, visibilityState: 'visible' })
  vi.stubGlobal('addEventListener', () => {})
  vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
    const name = url.split('/').pop()!, a = JSON.parse(init.body)
    log.push(name)
    const special = here.answer(name, a)
    if (special) return special
    const r = rows.get(a.p_id), out: Any = { heure: Date.now() + here.clock }
    if (name === 'lire') Object.assign(out, r ? { etat: 'ok', version: r.version, ...(r.version > a.p_depuis && { data: r.data }) } : { etat: 'absent' })
    if (name === 'ecrire') {
      if ((r?.version ?? 0) !== a.p_version) Object.assign(out, { etat: 'conflit', version: r?.version })
      else { rows.set(a.p_id, { version: a.p_version + 1, data: a.p_data }); Object.assign(out, { etat: 'ok', version: a.p_version + 1 }) }
    }
    if (name === 'effacer') out.etat = 'absent'
    if (name === 'deposer') { boxes.set(a.p_id, a.p_data); Object.assign(out, { etat: 'ok', duree: 600 }) }
    if (name === 'prendre') Object.assign(out, boxes.has(a.p_id) ? { etat: 'ok', data: boxes.get(a.p_id) } : { etat: 'faux' })
    if (name === 'retirer') out.etat = 'ok'
    return new Response(JSON.stringify(out))
  })
}

const tx = (id: string, p: Partial<Tx> = {}): Tx => ({ id, type: 'expense', amount: 1000, categoryId: 'a', date: '2026-02-10', note: '', ...p })
const categories = ['autre', 'a'].map((id): Category => ({ id, name: id, scene: 'autre', tint: 'ciel', type: 'expense', budget: 0 }))
const saved = (p: Partial<Shared> = {}) => JSON.stringify({ state: { ready: true, name: '', currency: 'EUR', theme: 'auto', categories, txs: [tx('vieux')], recurring: [], goals: [], ...p }, version: 1 })
const photo = (n: number) => 'data:image/jpeg;base64,' + Array.from({ length: n }, () => 'abcdefghijklmnopqrstuvwxyzABCDEF0123456789'[Math.floor(Math.random() * 42)]).join('')

const open: { unlink: () => Promise<void> }[] = []
async function tab() {
  vi.resetModules()
  const store = await import('./store'), sync = await import('./sync'), vault = await import('./vault')
  await sleep(40)
  sync.startSync()
  await sleep(40)
  const t = { ...store, ...sync, vault, get: () => store.useStore.getState(), state: () => sync.useSync.getState(), ids: () => store.useStore.getState().txs.map((x) => x.id).sort() }
  open.push(t)
  return t
}
type Tab = Awaited<ReturnType<typeof tab>>
const online = async (t: Tab) => { const link = disk.get('epingle-lien') as Link, row = rows.get(link.id)!; return t.vault.open(link, row.version, row.data) }
const onlineIds = async (t: Tab) => (await online(t)).data.txs.map((x) => x.id).sort()
/** L'autre appareil modifie la copie en ligne. */
async function phone(t: Tab, f: (d: Shared) => Shared) {
  const link = disk.get('epingle-lien') as Link, { data, seen } = await online(t), { version } = rows.get(link.id)!
  rows.set(link.id, { version: version + 1, data: await t.vault.seal(link, version + 1, { data: f(data), seen }) })
}
const add = (id: string) => (d: Shared): Shared => ({ ...d, txs: [...d.txs, tx(id)] })
async function linked(p?: Partial<Shared>) { disk.set('epingle', saved(p)); const t = await tab(); await t.createVault(); await sleep(60); return t }
const codeOf = (p: Promise<unknown>) => p.then(() => 'ok', (e: Any) => e.code ?? String(e))

beforeEach(browser)
afterEach(async () => { page.full = false; page.unreadable = ''; for (const t of open.splice(0)) await t.unlink().catch(() => {}) })

it.each([0, 5, 50])('deux onglets : une opération reçue par l’un n’est pas effacée par l’autre (écart %i ms)', async (gap) => {
  const A = await linked(), B = await tab()
  await phone(A, add('tel'))
  const go = A.syncNow()
  await until(() => String(disk.get('epingle')).includes('tel'))
  if (gap) await sleep(gap)
  B.get().saveTx(tx('dans-B'))
  await go; await sleep(120); await A.syncNow(); await B.syncNow()
  expect(await onlineIds(A)).toEqual(['dans-B', 'tel', 'vieux'])
  expect([A.ids(), B.ids()]).toEqual([A.ids(), ['dans-B', 'tel', 'vieux']])
})
it('deux onglets écrivent au même instant : les deux opérations restent ; effacer tout vaut pour les deux', async () => {
  disk.set('epingle', saved())
  const A = await tab(), B = await tab()
  A.get().saveTx(tx('a')); B.get().saveTx(tx('b')); A.get().saveTx(tx('a2')); B.get().removeTx('vieux')
  await sleep(150)
  for (const t of [A, B]) expect(t.ids()).toEqual(['a', 'a2', 'b'])
  A.get().reset(); await sleep(100)
  expect([B.get().ready, JSON.parse(disk.get('epingle')).state.txs]).toEqual([false, []])
})
it.each([['413', () => new Response('{}', { status: 413 })], ['500', () => new Response('{}', { status: 500 })], ['57014', () => new Response('{"code":"57014"}', { status: 500 })]])('un envoi refusé sans fin (%s) ne bloque pas le suivant', async (_, refuse) => {
  const A = await linked()
  page.answer = (name, a) => (name === 'ecrire' && a.p_data.length > 50_000 ? refuse() : undefined)
  A.get().patch({ avatar: photo(90_000) })
  await A.syncNow(); await A.syncNow()
  expect(['error', 'offline']).toContain(A.state().status)
  A.get().patch({ avatar: undefined }); A.get().saveTx(tx('apres'))
  await A.syncNow()
  expect([A.state().status, await onlineIds(A)]).toEqual(['idle', ['apres', 'vieux']])
})
it('plusieurs envois sans réponse, dont le premier arrive en retard : rien ne revient, rien ne se perd', async () => {
  const A = await linked()
  let first: Any
  page.answer = (name, a) => { if (name === 'ecrire') { first ??= a; return new Response('', { status: 504 }) } return undefined }
  A.get().saveTx(tx('un')); await A.syncNow()
  A.get().removeTx('un'); A.get().saveTx(tx('deux')); await A.syncNow()
  expect(disk.get('epingle-lien').pending).toHaveLength(2)
  page.answer = () => undefined
  rows.set(first.p_id, { version: first.p_version + 1, data: first.p_data })
  await A.syncNow()
  expect(await onlineIds(A)).toEqual(['deux', 'vieux'])
})
it('trop lourd : refusé ici, sans rien envoyer', async () => {
  const A = await linked()
  A.get().patch({ avatar: photo(6_000_000) }); log = []
  await A.syncNow()
  expect([A.state().reason, log.includes('ecrire')]).toEqual(['toobig', false])
})
it('saisie ouverte : du nouveau n’est téléchargé qu’une fois, puis arrive à la fermeture', async () => {
  const A = await linked()
  await phone(A, add('tel'))
  A.get().saveTx(tx('ici')); page.dialog = true; log = []
  await sleep(7000)
  expect(log).toEqual(['lire'])
  page.dialog = false
  await until(() => A.ids().includes('tel'))
  await A.syncNow()
  expect(await onlineIds(A)).toEqual(['ici', 'tel', 'vieux'])
})
it('réception lente : seul un silence de 30 s l’arrête', async () => {
  const { connect } = await import('./vault')
  vi.useFakeTimers()
  try {
    const slow = (gap: number) => vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
      const parts = ['{"etat":"ok",', '"version":2,', '"data":"é"}'].map((x) => new TextEncoder().encode(x))
      return new Response(new ReadableStream({ start(c) { init.signal!.addEventListener('abort', () => c.error(new Error('abort'))) }, async pull(c) { await new Promise((r) => setTimeout(r, gap)); const p = parts.shift(); try { if (p) c.enqueue(p); else c.close() } catch { /* coupé */ } } }))
    })
    const read = async () => { const r = codeOf(connect('https://x.supabase.co', 'k', () => new AbortController().signal).read('id', 1)); await vi.advanceTimersByTimeAsync(200_000); return r }
    slow(25_000); expect(await read()).toBe('ok')
    slow(35_000); expect(await read()).toBe('offline')
  } finally { vi.useRealTimers() }
})
it('date de l’appareil fausse : rien n’est envoyé, reçu, créé ni remplacé', async () => {
  const A = await linked()
  await phone(A, add('tel')); A.get().saveTx(tx('ici'))
  for (const days of [2, -3650]) {
    page.clock = days * 86_400_000; log = []
    await A.syncNow()
    expect([A.state().status, A.state().reason, log]).toEqual(['error', 'clock', ['lire']])
    expect(A.ids()).toEqual(['ici', 'vieux'])
  }
  page.clock = 35 * 3_600_000
  await A.syncNow()
  expect(await onlineIds(A)).toEqual(['ici', 'tel', 'vieux'])
  page.clock = 48 * 3_600_000
  const { code } = await A.newCode()
  await A.unlink()
  expect([await codeOf(A.createVault()), await codeOf(A.findVault(code)), rows.size]).toEqual(['clock', 'clock', 1])
})
it('stockage plein : la bonne cause, puis reprise toute seule quand la place revient', async () => {
  const A = await linked()
  page.full = true
  A.get().saveTx(tx('plein')); await sleep(30); await A.syncNow()
  expect([A.state().reason, A.useDisk.getState().saveFailed]).toEqual(['storage', true])
  expect(await onlineIds(A)).toEqual(['vieux'])
  page.full = false
  const row = [...rows.values()][0]
  for (const t = Date.now(); [...rows.values()][0] === row && Date.now() - t < 25_000;) await sleep(200)
  expect(await onlineIds(A)).toEqual(['plein', 'vieux'])
  expect([A.state().status, A.useDisk.getState().saveFailed]).toEqual(['idle', false])
})
it('rejoindre qui échoue plusieurs fois ne chasse pas les anciennes copies', async () => {
  const A = await linked()
  const { code } = await A.newCode()
  await A.unlink()
  const old = [1, 2].map((at) => ({ at, extent: { count: at, last: '' }, json: 'ancienne ' + at }))
  disk.set('epingle-avant-liaison', old); disk.set('epingle', saved({ txs: [tx('ici')] }))
  const B = await tab(), found = await B.findVault(code)
  page.full = true
  for (let i = 0; i < 3; i++) expect(await codeOf(found.join())).toBe('storage')
  page.full = false
  expect([disk.get('epingle-avant-liaison'), B.ids()]).toEqual([old, ['ici']])
  await found.join()
  expect(B.ids()).toEqual(['vieux'])
  const copies = await B.previousCopies()
  expect(copies.map((c) => c.at).slice(1)).toEqual([1, 2])
  expect(JSON.parse(copies[0].json).txs[0].id).toBe('ici')
  // Les mêmes données remplacées deux fois : une seule copie de plus.
  for (let i = 0; i < 2; i++) {
    await B.unlink(); await B.createVault()
    const { code } = await B.newCode()
    await B.unlink(); await (await B.findVault(code)).join()
  }
  expect((await B.previousCopies()).map((c) => c.json).filter((x, i, l) => l.indexOf(x) !== i)).toEqual([])
})
it('lien illisible au démarrage : jamais cru délié, aucune deuxième copie', async () => {
  await linked()
  page.unreadable = 'epingle-lien'
  const B = await tab()
  expect([B.state().linked, B.state().reason]).toEqual([true, 'storage'])
  expect([await codeOf(B.createVault()), rows.size]).toEqual(['storage', 1])
  page.unreadable = ''
  await B.createVault()
  expect(rows.size).toBe(1)
  await B.syncNow()
  expect([B.state().linked, B.state().status]).toEqual([true, 'idle'])
})
it('données qui ne passeraient pas la relecture : rien n’est envoyé, et la cause n’accuse pas la copie en ligne', async () => {
  disk.set('epingle', saved({ txs: [tx('x', { date: '0026-1-1' })] }))
  const A = await tab()
  expect([await codeOf(A.createVault()), log]).toEqual(['invalid', []])
  A.get().removeTx('x'); await A.createVault()
  A.get().saveTx(tx('y', { date: '0026-1-1' })); await A.syncNow()
  expect([A.state().reason, await onlineIds(A)]).toEqual(['invalid', []])
})

// ---- Même code d'accès

const theirCode = async (t: Tab) => (await online(t)).seen.code as string | undefined
async function phoneCode(t: Tab, code: string) {
  const link = disk.get('epingle-lien') as Link, { data, seen } = await online(t), { version } = rows.get(link.id)!
  rows.set(link.id, { version: version + 1, data: await t.vault.seal(link, version + 1, { data, seen: { ...seen, code } }) })
}

it('code d’accès : part, revient changé, puis disparaît partout', async () => {
  const t = await linked(), lock = await import('./lock')
  await lock.loadLock()
  await lock.setPin('1234'); await sleep(900)
  const first = await theirCode(t)
  expect(first).toMatch(/^1\./)
  expect(first).not.toContain('1234')
  await t.syncNow()
  const { version } = rows.get(disk.get('epingle-lien').id)!
  await t.syncNow()
  expect(rows.get(disk.get('epingle-lien').id)!.version).toBe(version) // rien de neuf : rien n'est renvoyé
  // L'autre appareil choisit un nouveau code (ici, la même empreinte sous un autre sel ne s'ouvre plus avec 1234).
  await phoneCode(t, first!.replace(/^1\.(.)/, (_, c) => `2.${c === '0' ? '1' : '0'}`).replace(/.$/, (c) => (c === '0' ? '1' : '0')))
  lock.lockNow()
  await t.syncNow()
  expect(lock.useLock.getState()).toMatchObject({ enabled: true, status: 'locked', other: true })
  expect(await lock.checkPin('1234')).toBe(false)
  await phoneCode(t, '3.off')
  await t.syncNow()
  expect(lock.useLock.getState()).toMatchObject({ enabled: false, status: 'open' })
  expect(t.ids()).toEqual(['vieux'])
})
it('code d’accès : déjà là quand la copie en ligne est créée', async () => {
  disk.set('epingle', saved())
  const t = await tab(), lock = await import('./lock')
  await lock.loadLock(); await lock.setPin('1234')
  page.dialog = true // la fenêtre du code de liaison reste ouverte
  await t.createVault()
  expect(await theirCode(t)).toMatch(/^1\./)
})
it('code d’accès : délier puis effacer ici ne le retire pas aux autres', async () => {
  const t = await linked(), lock = await import('./lock')
  await lock.loadLock(); await lock.setPin('1234'); await sleep(900)
  const link = disk.get('epingle-lien') as Link, before = await theirCode(t)
  await t.unlink(); await lock.clearPin(); await sleep(700)
  const row = rows.get(link.id)!
  expect((await t.vault.open(link, row.version, row.data)).seen.code).toBe(before)
  expect(disk.get('epingle-code')).toBeUndefined()
})
it('code d’accès : relier un appareil le lui donne', async () => {
  const t = await linked(), lock = await import('./lock')
  await lock.loadLock(); await lock.setPin('1234'); await sleep(900)
  const { code } = await t.newCode()
  await t.unlink(); await lock.clearPin()
  const { join } = await t.findVault(code)
  await join(); await sleep(400)
  expect(lock.useLock.getState()).toMatchObject({ enabled: true, status: 'open', other: true })
  expect(await lock.checkPin('0000')).toBe(false)
  expect(await lock.checkPin('1234')).toBe(true)
  expect(lock.useLock.getState().other).toBe(false)
})

it('crédits : partent en ligne, se complètent, et le dernier effacé disparaît vraiment', async () => {
  const t = await linked()
  const loan = { id: 'pret', name: 'Banque', way: 'owe' as const, total: 9000, start: '2026-01-01', payments: [] }
  const format = () => rows.get(disk.get('epingle-lien').id)!.data.slice(0, 2)
  expect(format()).toBe('1.')
  t.get().saveLoan(loan); t.get().payLoan('pret', 100, '2026-02-01', '2026-02'); await t.syncNow()
  expect(format()).toBe('2.')
  await phone(t, (d) => ({ ...d, loans: d.loans!.map((l) => ({ ...l, payments: [...l.payments, { id: 'tel', amount: 50, date: '2026-02-02' }] })) }))
  await t.syncNow()
  expect(t.get().loans![0].payments.map((p) => p.id)).toEqual(['pret:2026-02', 'tel'])
  await phone(t, (d) => ({ ...d, loans: undefined }))
  await t.syncNow()
  expect(t.get().loans).toBeUndefined()
  expect(String(disk.get('epingle'))).not.toContain('Banque')
  expect(format()).toBe('1.')
})

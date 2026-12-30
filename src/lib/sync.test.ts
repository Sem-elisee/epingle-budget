import { describe, expect, it, vi } from 'vitest'
import { archiveGoal, archiveLoan, autoTx, postRecurring, correct } from './budget'
import { addMonths, dayInMonth } from './dates'
import { openDisk, toText } from './disk'
import { syncOnce, type Link, type Ports } from './engine'
import { isValid, merge, pickShared, revert, same, type Shared } from './merge'
import { cancelBox, checkCode, drawCode, giveCode, takeCode, type Slot } from './pairing'
import { connect, deriveBox, deriveKeys, newSecret, open, seal, SyncError, type Payload, type Remote } from './vault'
import type { Category, Data, Goal, Recurring, Tx } from './types'

const cat = (id: string, budget = 0): Category => ({ id, name: id, scene: 'autre', tint: 'ciel', type: 'expense', budget })
const tx = (id: string, p: Partial<Tx> = {}): Tx => ({ id, type: 'expense', amount: 1000, categoryId: 'a', date: '2026-02-10', note: '', ...p })
const rec = (p: Partial<Recurring> = {}): Recurring => ({ id: 'r', type: 'expense', amount: 5000, categoryId: 'a', note: 'Loyer', day: 5, nextMonth: '2026-02', ...p })
const goal = (p: Partial<Goal> = {}): Goal => ({ id: 'g', name: 'Mer', target: 9000, scene: 'voyage', tint: 'ciel', deposits: [], ...p })
const data = (p: Partial<Shared> = {}): Shared => ({ name: '', avatar: undefined, currency: 'EUR', categories: [cat('a'), cat('b'), cat('autre')], txs: [], recurring: [], goals: [], ...p })
const ids = (l: { id: string }[]) => l.map((x) => x.id)

describe('fusion', () => {
  it('garde les ajouts des deux côtés, l’ordre de la copie en ligne d’abord', () => {
    const base = data({ txs: [tx('1'), tx('2')] })
    expect(ids(merge(base, data({ txs: [tx('1'), tx('l'), tx('2')] }), data({ txs: [tx('1'), tx('2'), tx('r')] })).txs)).toEqual(['1', 'l', '2', 'r'])
  })
  it('fusionne champ par champ ; le même champ revient à l’appareil qui fusionne', () => {
    const m = merge(data({ txs: [tx('1')] }), data({ txs: [tx('1', { amount: 5, note: 'ici' })] }), data({ txs: [tx('1', { date: '2026-03-01', note: 'là' })] }))
    expect(m.txs).toEqual([tx('1', { amount: 5, note: 'ici', date: '2026-03-01' })])
  })
  it('supprimé d’un côté : supprimé, sauf si l’autre l’a modifié', () => {
    const base = data({ txs: [tx('1')] })
    expect(merge(base, data(), base).txs).toEqual([])
    expect(merge(base, base, data()).txs).toEqual([])
    expect(merge(base, data({ txs: [tx('1', { amount: 7 })] }), data()).txs[0].amount).toBe(7)
    expect(merge(base, data(), data({ txs: [tx('1', { amount: 7 })] })).txs[0].amount).toBe(7)
  })
  it('range dans « autre » une opération dont la catégorie a disparu', () => {
    const base = data({ txs: [tx('1')] })
    const without = data({ categories: [cat('b'), cat('autre')], txs: [tx('1', { categoryId: 'autre' })] })
    const m = merge(base, data({ txs: [tx('1'), tx('2')] }), without)
    expect(m.txs.map((t) => t.categoryId)).toEqual(['autre', 'autre'])
    expect(isValid(m)).toBe(true)
    // Budget modifié ailleurs : gardé, et ses opérations y reviennent.
    expect(merge(base, data({ categories: [cat('a', 50), cat('b'), cat('autre')], txs: [tx('1')] }), without).txs[0].categoryId).toBe('a')
    // Une opération supprimée ne revient pas parce que sa catégorie l'a été aussi.
    expect(merge(base, data(), without).txs).toEqual([])
  })
  it('fusionne les versements un par un, et ne rend l’argent qu’une fois', () => {
    const d = (id: string, amount: number) => ({ id, amount, date: '2026-02-01' })
    const base = data({ goals: [goal({ deposits: [d('1', 100)] })] })
    const more = data({ goals: [goal({ deposits: [d('1', 100), d('2', 50)] })] })
    expect(ids(merge(base, more, data({ goals: [goal({ deposits: [d('1', 100), d('3', 5)] })] })).goals[0].deposits)).toEqual(['1', '2', '3'])
    const back = { ...base, goals: archiveGoal(base.goals, 'g', true, '2026-02-02') }
    for (const m of [merge(base, back, back), merge(base, back, more), merge(base, more, back)]) expect(m.goals[0].deposits.reduce((n, x) => n + x.amount, 0)).toBe(0)
  })
  it('annuler ne défait que sa propre action', () => {
    const before = data({ txs: [tx('1')] }), after = data({ txs: [tx('1'), tx('moi')] })
    expect(ids(revert(before, after, data({ txs: [tx('1'), tx('moi'), tx('autre-appareil')] })).txs)).toEqual(['1', 'autre-appareil'])
    expect(ids(revert(after, before, data({ txs: [tx('1'), tx('autre-appareil')] })).txs).sort()).toEqual(['1', 'autre-appareil', 'moi'])
  })
  it('garde deux éléments différents portant le même identifiant', () => {
    const d = data({ txs: [tx('1'), tx('1', { amount: 7 })] })
    const m = merge(d, d, data())
    expect(new Set(ids(merge(data(), d, data()).txs)).size).toBe(2)
    expect(new Set(ids(m.txs)).size).toBe(m.txs.length)
  })
})

describe('répétitions', () => {
  const run = (d: Shared, day: string): Shared => { const p = postRecurring(d.recurring, day, d.txs); return { ...d, recurring: p.recurring, txs: [...d.txs, ...p.created] } }
  const base = data({ recurring: [rec()] })
  it('une seule opération quand les deux appareils l’enregistrent', () => {
    const m = merge(base, run(base, '2026-02-06'), run(base, '2026-03-06'))
    expect(ids(m.txs)).toEqual(['r:2026-02', 'r:2026-03'])
    expect(m.recurring[0].nextMonth).toBe('2026-04')
  })
  it('ne ramène pas celle que l’autre a supprimée ou réglée, garde une correction', () => {
    const on = run(base, '2026-02-06')
    const removed = { ...on, txs: [] }
    const paid = { ...on, txs: [tx('hasard', { recurringId: 'r', date: '2026-02-02' })] }
    const fixed = { ...on, txs: [{ ...on.txs[0], amount: 4800 }] }
    expect(merge(base, on, removed).txs).toEqual([])
    expect(merge(base, removed, on).txs).toEqual([])
    expect(ids(merge(base, on, paid).txs)).toEqual(['hasard'])
    for (const m of [merge(base, on, fixed), merge(base, fixed, on)]) expect(m.txs.map((t) => t.amount)).toEqual([4800])
  })
  it('une répétition arrêtée ailleurs reste arrêtée, l’opération passée reste', () => {
    const m = merge(base, run(base, '2026-02-06'), data())
    expect([m.recurring, ids(m.txs)]).toEqual([[], ['r:2026-02']])
  })
  it('ne recrée pas une opération déjà là', () => expect(run({ ...base, txs: [autoTx(rec(), '2026-02')] }, '2026-02-06').txs).toHaveLength(1))
})

const code = (p: Promise<unknown>) => p.then(() => 'ok', (e) => (e as SyncError).code)

// Le calcul lent des codes prend du temps sur une machine chargée.
describe('code de liaison', { timeout: 60_000 }, () => {
  /** Mêmes règles que deposer, prendre et retirer dans coffre.sql. `lose` : la prochaine réponse se perd après exécution. */
  function service() {
    const TEN = 600_000
    const boxes = new Map<string, { data: string; end: number }>()
    let now = 0, bad = 0, since = 0, calls = 0
    const s = { boxes, lose: false, skip: (ms: number) => { now += ms }, calls: () => calls }
    const blocked = () => bad >= 20 && since > now - TEN
    const answer = async <T,>(job: () => T): Promise<T> => { calls++; const v = job(); if (s.lose) { s.lose = false; throw new SyncError('offline') } return v }
    const clean = () => { for (const [id, b] of boxes) if (b.end <= now) boxes.delete(id) }
    const remote: Pick<Remote, 'deposit' | 'take' | 'withdraw'> = {
      deposit: (id, data) => answer(() => {
        if (blocked()) return { etat: 'bloque' as const }
        clean()
        if (boxes.size >= 3) return { etat: 'plein' as const }
        boxes.set(id, { data, end: now + TEN })
        return { etat: 'ok' as const, duree: 600 }
      }),
      take: (id) => answer(() => {
        if (blocked()) return { etat: 'bloque' as const }
        clean()
        const box = boxes.get(id)
        if (boxes.delete(id)) return { etat: 'ok' as const, data: box!.data }
        if (bad && since > now - TEN) bad++
        else { bad = 1; since = now }
        if (bad < 20) return { etat: 'faux' as const }
        boxes.clear()
        return { etat: 'bloque' as const }
      }),
      withdraw: (id) => answer(() => { boxes.delete(id); return { etat: 'ok' as const } }),
    }
    return { ...s, s, remote }
  }
  const memory = (): Slot => { let id: string | undefined; return { get: async () => id, set: async (x) => { id = x } } }
  const secret = newSecret()

  it('tire tous les caractères, sans préférence', () => {
    const n = new Map<string, number>()
    for (let i = 0; i < 31_000; i++) { const c = drawCode(); expect(c).toHaveLength(6); for (const x of c) n.set(x, (n.get(x) ?? 0) + 1) }
    expect([...n.keys()].sort().join('')).toBe('23456789ABCDEFGHJKMNPQRSTUVWXYZ')
    // Khi carré à 30 degrés de liberté : 30 ± 8. 90 ne se produit pas par hasard ; un simple modulo dépasserait largement.
    expect([...n.values()].reduce((t, x) => t + (x - 6000) ** 2 / 6000, 0)).toBeLessThan(90)
  })
  it('accepte une saisie approximative', () => {
    for (const t of ['K7P4XM', 'k7p 4xm', ' K7P-4XM\n', 'k7p\u00a04xm\u200b', 'K7P–4XM']) expect(checkCode(t)).toEqual({ code: 'K7P4XM', complete: true, invalid: [] })
    expect(checkCode('k7o 4x0o')).toEqual({ code: 'K74X', complete: false, invalid: ['O', '0'] })
    expect(checkCode('K7P4X').complete).toBe(false)
    expect(checkCode('K7P4XMA').complete).toBe(false)
  })
  it('transmet le secret, une seule fois, sans montrer le code au service', async () => {
    const { s, remote } = service()
    const before = Date.now()
    const { code: c, expires } = await giveCode(remote, memory(), secret)
    expect(expires - before).toBeGreaterThanOrEqual(600_000)
    expect(expires - Date.now()).toBeLessThanOrEqual(600_000)
    expect(JSON.stringify([...s.boxes])).not.toContain(c)
    expect(await takeCode(remote, c.toLowerCase())).toEqual(secret)
    expect(s.boxes.size).toBe(0)
    expect(await code(takeCode(remote, c))).toBe('badcode')
  })
  it('refuse un code expiré ou mal recopié', async () => {
    const { s, remote } = service()
    const { code: c } = await giveCode(remote, memory(), secret)
    const n = s.calls()
    expect(await code(takeCode(remote, c.slice(1)))).toBe('badcode')
    expect(s.calls(), 'un code incomplet ne coûte pas un essai').toBe(n)
    s.skip(600_000)
    expect(await code(takeCode(remote, c))).toBe('badcode')
  })
  it('20 essais faux : tout est annulé, puis cela repart dix minutes plus tard', async () => {
    const { s, remote } = service()
    const slot = memory()
    const { code: c } = await giveCode(remote, slot, secret)
    for (let i = 0; i < 19; i++) expect((await remote.take('faux' + i)).etat).toBe('faux')
    expect(s.boxes.size).toBe(1)
    expect((await remote.take('faux')).etat).toBe('bloque')
    expect(s.boxes.size).toBe(0)
    expect(await code(takeCode(remote, c))).toBe('locked')
    expect(await code(giveCode(remote, slot, secret))).toBe('locked')
    s.skip(600_000)
    expect(await takeCode(remote, (await giveCode(remote, slot, secret)).code)).toEqual(secret)
  })
  it('réponse perdue en prenant le code : un nouveau code suffit', async () => {
    const { s, remote } = service()
    const slot = memory()
    const { code: c } = await giveCode(remote, slot, secret)
    s.lose = true
    expect(await code(takeCode(remote, c))).toBe('offline')
    expect(await code(takeCode(remote, c))).toBe('badcode')
    expect(await takeCode(remote, (await giveCode(remote, slot, secret)).code)).toEqual(secret)
  })
  it('deux codes de suite : le premier est annulé, même si sa réponse s’était perdue', async () => {
    const { s, remote } = service()
    const slot = memory()
    const first = await giveCode(remote, slot, secret)
    const second = await giveCode(remote, slot, secret)
    expect(await code(takeCode(remote, first.code))).toBe('badcode')
    expect(await takeCode(remote, second.code)).toEqual(secret)
    await giveCode(remote, slot, secret)
    await cancelBox(remote, slot)
    expect(s.boxes.size).toBe(0)
    s.lose = true
    expect(await code(giveCode(remote, slot, secret))).toBe('offline')
    expect(s.boxes.size).toBe(1)
    await giveCode(remote, slot, secret)
    expect(s.boxes.size).toBe(1)
  })
  it('deux appareils prennent le même code en même temps : un seul l’obtient', async () => {
    const { remote } = service()
    const { code: c } = await giveCode(remote, memory(), secret)
    expect((await Promise.all([takeCode(remote, c), takeCode(remote, c)].map(code))).sort()).toEqual(['badcode', 'ok'])
  })
  it('trois appareils au plus en même temps', async () => {
    const { remote } = service()
    for (let i = 0; i < 3; i++) await giveCode(remote, memory(), secret)
    expect(await code(giveCode(remote, memory(), secret))).toBe('full')
  })
  it('un dépôt abîmé ou déplacé est refusé', async () => {
    const { s, remote } = service()
    const { code: c } = await giveCode(remote, memory(), secret)
    const [[id, box]] = [...s.boxes]
    const other = await giveCode(remote, memory(), newSecret())
    s.boxes.set((await deriveBox(other.code)).id, box)
    expect(await code(takeCode(remote, other.code))).toBe('badcode')
    s.boxes.set(id, { ...box, data: '2' + box.data.slice(1) })
    expect(await code(takeCode(remote, c))).toBe('update')
  })
})

describe('chiffrement', { timeout: 60_000 }, async () => {
  const secret = Uint8Array.from({ length: 32 }, (_, i) => i)
  const keys = await deriveKeys(secret)
  const payload: Payload = { data: data({ name: 'Élise', avatar: undefined, txs: [tx('1', { note: 'secret' })] }), seen: { moi: 'x' } }
  const box = await seal(keys, 3, payload)
  it('aller-retour, clé non extractible', async () => {
    expect(await open(keys, 3, box)).toEqual(payload)
    expect(keys.id).toMatch(/^[0-9a-f]{64}$/)
    expect(keys.key.extractable).toBe(false)
    await expect(crypto.subtle.exportKey('raw', keys.key)).rejects.toThrow()
  })
  // Valeurs figées : si elles changent, les appareils déjà reliés et ceux d'une autre version ne se retrouvent plus.
  it('les mêmes secrets donnent toujours les mêmes identifiants', async () => {
    expect(keys.id).toMatchInlineSnapshot(`"7cce3e39d75e1084cb65e21840dabbf2e33a9997f801e62397ab1e07e4addda2"`)
    expect((await deriveBox('K7P4XM')).id).toMatchInlineSnapshot(`"2e6cd3a951da683cb5b52b21ddf09228c2357d6dd78639d0033b5cd7d4a2b204"`)
  })
  it('ne laisse rien en clair et ne se répète jamais', async () => {
    expect(atob(box.slice(2))).not.toContain('secret')
    expect(await seal(keys, 3, payload)).not.toBe(box)
  })
  it('refuse une autre version, une autre copie, une autre clé, un octet changé, un format plus récent', async () => {
    const other = await deriveKeys(newSecret())
    expect(await code(open(keys, 4, box))).toBe('corrupt')
    expect(await code(open({ ...keys, id: other.id }, 3, box))).toBe('corrupt')
    expect(await code(open({ ...other, id: keys.id }, 3, box))).toBe('corrupt')
    expect(await code(open(keys, 3, box.slice(0, 60) + (box[60] === 'A' ? 'B' : 'A') + box.slice(61)))).toBe('corrupt')
    expect(await code(open(keys, 3, '3' + box.slice(1)))).toBe('update')
    expect(await code(open(keys, 3, await seal(keys, 3, { ...payload, data: data({ categories: [] }) })))).toBe('corrupt')
  })
  it('supporte plusieurs mégaoctets de photos', async () => {
    const avatar = 'data:image/jpeg;base64,' + 'aZ9+'.repeat(700_000)
    expect((await open(keys, 1, await seal(keys, 1, { data: data({ avatar }), seen: {} }))).data.avatar).toBe(avatar)
  })
})

describe('service', () => {
  const call = async (r: () => Promise<Response>) => {
    vi.stubGlobal('fetch', vi.fn(r))
    try { return await connect('https://x.supabase.co/rest/', 'sb_publishable_k', () => new AbortController().signal).read('secret-id', 1).then(() => 'ok', (e) => (e as SyncError).code) }
    finally { vi.unstubAllGlobals() }
  }
  it('traduit les réponses', async () => {
    const http = (status: number, body = '{}') => async () => new Response(body, { status })
    expect(await call(http(200, '{"etat":"ok","version":1}'))).toBe('ok')
    expect(await call(http(540))).toBe('paused')
    for (const s of [500, 503, 544, 429]) expect(await call(http(s))).toBe('offline')
    for (const s of [401, 402, 404]) expect(await call(http(s))).toBe('server')
    expect(await call(http(200, '<html>Wi-Fi de l’hôtel'))).toBe('server')
    expect(await call(async () => { throw new TypeError('réseau') })).toBe('offline')
  })
  it('ne met rien dans l’adresse et n’envoie pas la clé en Authorization', async () => {
    const f = vi.fn(async (_: string, __: RequestInit) => new Response('{"etat":"ok","version":1}'))
    vi.stubGlobal('fetch', f)
    await connect('https://x.supabase.co/rest/', 'sb_publishable_k', () => new AbortController().signal).read('secret-id', 1)
    vi.unstubAllGlobals()
    expect(f.mock.calls[0][0]).toBe('https://x.supabase.co/rest/v1/rpc/lire')
    expect(f.mock.calls[0][1].headers).toEqual({ apikey: 'sb_publishable_k', 'content-type': 'application/json' })
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// Des milliers d'histoires au hasard : 2 ou 3 appareils de 1 à 3 onglets, coupures, réponses perdues, envois refusés
// plusieurs fois de suite ou arrivés en retard, stockage plein, écritures croisées, app fermée au pire moment. Un témoin note chaque geste et vérifie le résultat.

function world(seed: number, devices: number, real?: { keys: Awaited<ReturnType<typeof deriveKeys>> }) {
  let s = seed
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const int = (n: number) => Math.floor(rnd() * n)
  const one = <T,>(l: T[]) => l[int(l.length)]
  let serial = 0
  const uid = () => `n${++serial}`
  let month = '2026-01', day = 1
  const today = () => dayInMonth(month, day)
  let time = 1e12
  /** Laisse avancer ce qui est en cours : enregistrements et messages entre onglets se croisent. */
  const ticks = async (n: number) => { for (let i = 0; i < n; i++) await null }

  // Service : mêmes règles que coffre.sql.
  const server = { version: 0, data: '' }
  const late: (() => void)[] = []
  /** Panne qui dure : tout envoi est refusé, ou reste sans réponse. */
  let trouble: 'non' | 'refus' | 'silence' = 'non'
  const write = (expected: number, text: string) => {
    if (expected !== server.version) return { etat: 'conflit' as const, version: server.version }
    server.data = text
    return { etat: 'ok' as const, version: ++server.version }
  }

  // Témoin : ce que les personnes ont fait, vu depuis chaque écran.
  const fact = new Map<string, { born: boolean; byHand: boolean; removed: boolean; restored: boolean; fuzzy: boolean; edits: Map<string, { by: Set<number>; value: unknown }> }>()
  const about = (id: string) => { let f = fact.get(id); if (!f) fact.set(id, f = { born: false, byHand: false, removed: false, restored: false, fuzzy: false, edits: new Map() }); return f }
  const owner = new Map<string, string>()
  const items = (d: Shared) => new Map<string, Record<string, unknown>>([...d.txs.map((t) => [t.id, t] as const), ...d.goals.flatMap((g) => g.deposits.map((x) => [x.id, x] as const)), ...(d.loans ?? []).flatMap((l) => l.payments.map((x) => [x.id, x] as const))] as any)
  function witness(who: number, before: Shared, after: Shared, auto: boolean) {
    const [a, b] = [items(before), items(after)]
    for (const [id, x] of b) {
      const old = a.get(id)
      const f = about(id)
      // « Déjà payé » est un geste volontaire : supprimer l'opération sur l'autre appareil au même moment ne l'efface pas.
      if (!old && f.born && (!auto || f.byHand)) f.fuzzy = true
      if (!old && !auto) f.byHand = true
      f.born = true
      if (!old) { if (f.removed && !auto) f.restored = true; continue }
      for (const k of ['amount', 'note', 'date']) if (!same(old[k], x[k])) {
        const e = f.edits.get(k) ?? { by: new Set(), value: undefined }
        e.by.add(who); e.value = x[k]
        f.edits.set(k, e)
      }
      if (old.categoryId !== x.categoryId && before.categories.some((c) => c.id === old.categoryId) === after.categories.some((c) => c.id === old.categoryId)) f.edits.set('categoryId', { by: new Set([who, -1]), value: 0 })
    }
    for (const id of a.keys()) if (!b.has(id)) about(id).removed = true
    // Envie retirée d'un bloc : gardée si l'autre l'a modifiée, et ses versements avec elle.
    for (const g of [...before.goals, ...after.goals]) for (const x of g.deposits) owner.set(x.id, g.id)
    for (const g of before.goals) if (!after.goals.some((x) => x.id === g.id)) for (const [id, of] of owner) if (of === g.id) about(id).fuzzy = true
    // Crédit effacé d'un bloc : même règle.
    for (const l of [...(before.loans ?? []), ...(after.loans ?? [])]) for (const x of l.payments) owner.set(x.id, l.id)
    for (const l of before.loans ?? []) if (!after.loans?.some((x) => x.id === l.id)) for (const [id, of] of owner) if (of === l.id) about(id).fuzzy = true
    // Répétition modifiée, arrêtée ou ramenée en arrière : ses opérations supprimées peuvent légitimement revenir.
    const next = new Map(after.recurring.map((r) => [r.id, r]))
    for (const r of before.recurring) {
      const n = next.get(r.id)
      if (!n || n.nextMonth < r.nextMonth || !same({ ...n, nextMonth: '' }, { ...r, nextMonth: '' })) for (let i = 0, m = '2026-01'; i < 40; i++, m = addMonths(m, 1)) about(`${r.id}:${m}`).fuzzy = true
    }
  }

  interface Device { shelf: { data: string | null; link?: Link }; online: boolean; busy: boolean; tabs: Tab[] }
  interface Tab { who: number; home: Device; state: Data; undo: null | [Shared, Shared]; disk: ReturnType<typeof openDisk<Data>>; dead: boolean }
  let calm = false
  let count = 0
  const parse = (text: string | null) => JSON.parse(text!).state as Data
  const clean = (t: Tab) => same(t.state, parse(t.home.shelf.data))
  const flying = new Set<Promise<unknown>>()
  const flush = (t: Tab) => { const p = t.disk.flush().catch(() => {}).finally(() => flying.delete(p)); flying.add(p); return p }
  function openTab(home: Device): Tab {
    const t: Tab = {
      who: count++, home, state: parse(home.shelf.data), undo: null, dead: false,
      // Même code que l'app, face à un disque simulé.
      disk: openDisk<Data>({
        state: () => t.state,
        apply: (d) => { t.state = { ...t.state, ...d } },
        told: () => { for (const other of home.tabs) if (other !== t) { const p = ticks(int(40)).then(() => { if (!other.dead) return flush(other) }).finally(() => flying.delete(p)); flying.add(p) } },
        transact: async (_, job) => {
          await ticks(int(12))
          if (t.dead) throw new Crash()
          if (!calm && rnd() < .06) throw new Error('stockage plein')
          const puts = job(home.shelf.data, home.shelf.link)
          for (const [, link] of puts?.entries ?? []) home.shelf.link = structuredClone(link) as Link
          if (puts?.data !== undefined) home.shelf.data = puts.data
          await ticks(int(12))
        },
      }),
    }
    t.disk.loaded(home.shelf.data)
    return t
  }
  const all: Device[] = []
  const tabs = () => all.flatMap((d) => d.tabs)

  function change(d: Tab, f: (s: Shared) => Shared, auto = false) {
    const before = d.state
    d.state = { ...before, ...f(before) }
    witness(d.who, before, d.state, auto)
    if (!auto) d.undo = [before, d.state]
    void flush(d)
  }
  const post = (d: Tab) => change(d, (s) => { const p = postRecurring(s.recurring, today(), s.txs); return { ...s, recurring: p.recurring, txs: [...s.txs, ...p.created] } }, true)
  const swap = <T extends { id: string }>(l: T[], id: string, f: (x: T) => T) => l.map((x) => (x.id === id ? f(x) : x))

  function act(d: Tab) {
    const s = d.state!
    const [t, c, r, g] = [one(s.txs), one(s.categories.filter((x) => x.id !== 'autre')), one(s.recurring), one(s.goals.filter((x) => !x.done))]
    const newTx = () => change(d, (s) => ({ ...s, txs: [...s.txs, tx(uid(), { amount: 1 + int(9999), categoryId: one(s.categories).id, date: today(), note: uid() })] }))
    const lo = one(s.loans ?? [])
    switch (int(24)) {
      case 0: case 1: case 2: return newTx()
      case 3: case 4: return t ? change(d, (s) => ({ ...s, txs: swap(s.txs, t.id, (x) => ({ ...x, ...one([{ amount: int(9999) }, { note: uid() }, { date: dayInMonth(month, 1 + int(28)) }]) })) })) : newTx()
      case 5: case 6: return t && change(d, (s) => ({ ...s, txs: s.txs.filter((x) => x.id !== t.id) }))
      case 7: return change(d, (s) => ({ ...s, categories: [...s.categories, cat(uid(), int(900))] }))
      case 8: return c && change(d, (s) => { const move = <T extends { categoryId: string }>(x: T) => (x.categoryId === c.id ? { ...x, categoryId: 'autre' } : x); return { ...s, categories: s.categories.filter((x) => x.id !== c.id), txs: s.txs.map(move), recurring: s.recurring.map(move) } })
      case 9: return c && change(d, (s) => ({ ...s, categories: swap(s.categories, c.id, (x) => ({ ...x, budget: int(900) })) }))
      case 10: return change(d, (s) => ({ ...s, recurring: [...s.recurring, rec({ id: uid(), amount: 1 + int(999), categoryId: one(s.categories).id, day: 1 + int(31), nextMonth: month })] }))
      case 11: return r && change(d, (s) => ({ ...s, recurring: rnd() < .5 ? s.recurring.filter((x) => x.id !== r.id) : swap(s.recurring, r.id, (x) => ({ ...x, amount: 1 + int(999) })) }))
      // « Déjà payé »
      case 12: return r && r.nextMonth <= month && change(d, (s) => ({ ...s, txs: [...s.txs, { ...autoTx(r, r.nextMonth), date: today() }], recurring: swap(s.recurring, r.id, (x) => ({ ...x, nextMonth: addMonths(x.nextMonth, 1) })) }))
      case 13: return change(d, (s) => ({ ...s, goals: [...s.goals, goal({ id: uid() })] }))
      case 14: return g && change(d, (s) => ({ ...s, goals: swap(s.goals, g.id, (x) => ({ ...x, deposits: [...x.deposits, { id: uid(), amount: 1 + int(500), date: today() }] })) }))
      case 15: return g && change(d, (s) => ({ ...s, goals: rnd() < .4 ? archiveGoal(s.goals, g.id, rnd() < .5, today()) : swap(s.goals, g.id, (x) => ({ ...x, name: uid() })) }))
      case 17: return change(d, (s) => ({ ...s, loans: [...(s.loans ?? []), { id: uid(), name: uid(), way: one(['owe', 'lent'] as const), total: 5000, start: today(), payments: [] }] }))
      case 18: case 19: return lo && change(d, (s) => ({ ...s, loans: swap(s.loans!, lo.id, (x) => ({ ...x, payments: [...x.payments, { id: uid(), amount: 1 + int(500), date: today() }] })) }))
      case 20: return lo?.payments.length && change(d, (s) => ({ ...s, loans: swap(s.loans!, lo.id, (x) => ({ ...x, payments: x.payments.slice(1) })) }))
      case 21: return lo && change(d, (s) => ({ ...s, loans: rnd() < .5 ? archiveLoan(s.loans!, lo.id, rnd() < .5) : swap(s.loans!, lo.id, (x) => ({ ...x, monthly: 1 + int(900) })) }))
      case 22: return change(d, (s) => ({ ...s, fixes: correct(s, int(9999), today()) }))
      case 23: return s.fixes?.length && change(d, (s) => ({ ...s, fixes: s.fixes!.slice(1) }))
      case 16: { const u = d.undo; if (u) { change(d, (s) => revert(u[0], u[1], s)); d.undo = null } return }
    }
  }

  const cut = (): never => { throw new SyncError('offline') }
  class Crash extends Error {}
  /** Pendant une attente réseau, tout peut arriver : une saisie ici, un passage complet sur un autre appareil. */
  async function meanwhile(d: Tab) {
    if (calm) return
    await ticks(int(20))
    if (rnd() < .15) act(d)
    if (rnd() < .15) act(one(d.home.tabs))
    if (rnd() < .2) await sync(one(one(all).tabs))
    if (late.length && rnd() < .5) late.shift()!()
    if (rnd() < .03 && clean(d)) throw new Crash()
  }
  const ports = (d: Tab): Ports => ({
    remote: {
      async read(_, since) {
        await meanwhile(d)
        if (!d.home.online || (!calm && rnd() < .08)) cut()
        const answer = { etat: 'ok' as const, heure: time, version: server.version, ...(server.version > since && { data: server.data }) }
        await meanwhile(d)
        return answer
      },
      async write(_, version, text) {
        await meanwhile(d)
        if (!d.home.online) cut()
        if (trouble === 'refus') throw new SyncError('toobig', true)
        const luck = calm ? 1 : trouble === 'silence' ? rnd() * .16 : rnd()
        if (luck < .08) cut()
        if (luck < .16) { late.push(() => write(version, text)); cut() }
        const answer = write(version, text)
        if (luck < .28) { await meanwhile(d); cut() }
        await meanwhile(d)
        return answer
      },
    },
    seal: real ? seal : async (k, version, p) => JSON.stringify({ id: k.id, version, p }),
    open: real ? open : async (k, version, text) => { const x = JSON.parse(text); if (x.id !== k.id || x.version !== version) throw new SyncError('corrupt'); return x.p },
    load: async () => d.home.shelf.link,
    local: () => pickShared(d.state),
    canApply: () => calm || rnd() < .9,
    commit: async (link, next) => {
      const fatal = !calm && rnd() < .04 && clean(d)
      if (fatal && rnd() < .5) throw new Crash()
      const result = await d.disk.commit('lien', link, (now?: Link) => now?.link === link.link, next)
      if (fatal && clean(d)) throw new Crash()
      if (result !== 'stale') return result
      await flush(d)
      return 'retry'
    },
    mark: uid,
    now: () => { throw new Error('l’heure du service suffit') },
  })
  async function sync(d: Tab) {
    if (d.home.busy || d.dead) return 'busy'
    d.home.busy = true
    try { return await syncOnce(ports(d)) }
    catch (e) {
      // Onglet tué : seul le disque reste.
      if (e instanceof Crash) { d.dead = true; d.home.tabs = d.home.tabs.map((t) => (t === d ? openTab(d.home) : t)); return 'crash' }
      if (e instanceof SyncError ? ['offline', 'toobig'].includes(e.code) : (e as Error).message === 'stockage plein') return 'offline'
      throw e
    } finally { d.home.busy = false }
  }
  const settle = async () => { while (flying.size) await Promise.all(flying) }

  return {
    async play(steps: number) {
      const keys = real?.keys ?? { id: 'coffre', key: null as unknown as CryptoKey }
      const start = data({ txs: [tx('vieux-1'), tx('vieux-2', { recurringId: 'r0' })], recurring: [rec({ id: 'r0', nextMonth: '2026-02' })], goals: [goal({ id: 'g0', deposits: [{ id: 'd0', amount: 100, date: '2026-01-01' }] })] })
      for (const id of ['vieux-1', 'vieux-2', 'd0']) about(id).born = true
      server.version = 1
      server.data = await (real ? seal : async (k: { id: string }, version: number, p: Payload) => JSON.stringify({ id: k.id, version, p }))(keys, 1, { data: start, seen: {} })
      for (let i = 0; i < devices; i++) {
        const d: Device = { shelf: { data: toText({ ready: true, theme: 'auto', ...start }), link: { ...keys, secret: new Uint8Array(32), link: 'l', device: `app${i}`, version: 1, base: start, seen: {} } }, online: true, busy: false, tabs: [] }
        for (let n = 1 + int(3); n; n--) d.tabs.push(openTab(d))
        all.push(d)
      }
      for (let i = 0; i < steps; i++) {
        const d = one(all), t = one(d.tabs), x = rnd()
        time += 20_000
        if (x < .55) act(t)
        else if (x < .85) await sync(t)
        else if (x < .88) d.online = !d.online
        else if (x < .92) trouble = one(['non', 'non', 'refus', 'silence'])
        // Une demande abandonnée n'arrive plus des jours après.
        else if (x < .96) { while (late.length) late.shift()!(); time += 9 * 86_400_000; day += 9; if (day > 28) { day = 1; month = addMonths(month, 1) } }
        else post(t)
        await ticks(int(30))
      }
      // Tout le monde revient en ligne.
      calm = true
      trouble = 'non'
      while (late.length) late.shift()!()
      for (const d of all) d.online = true
      for (const t of tabs()) await flush(t)
      await settle()
      for (let i = 0; i < 2; i++) for (const d of all) { expect(await sync(one(d.tabs))).toBe('done'); await settle() }
      expect(await sync(all[0].tabs[0])).toBe('done')
      await settle()
      const quiet = server.version
      for (const t of tabs()) await sync(t)
      expect(server.version, 'plus rien à envoyer').toBe(quiet)
    },
    check() {
      const end = pickShared(all[0].tabs[0].state)
      for (const t of tabs()) { expect(same(pickShared(t.state), end), 'onglets et appareils identiques').toBe(true); expect(same(pickShared(parse(t.home.shelf.data)), end), 'disque à jour').toBe(true) }
      expect(isValid(end)).toBe(true)
      const every = [...ids(end.txs), ...end.goals.flatMap((g) => ids(g.deposits)), ...(end.loans ?? []).flatMap((l) => ids(l.payments))]
      expect(new Set(every).size, 'aucun doublon').toBe(every.length)
      const now = items(end)
      let checked = 0
      for (const [id, f] of fact) {
        const x = now.get(id)
        if (!f.born) continue
        // Montant calculé, présent seulement tant que l'envie est retirée : vérifié plus bas.
        if (id.endsWith(':rendu')) continue
        if (!f.removed) { expect(x, `perdue : ${id}`).toBeDefined(); checked++ }
        else if (!f.edits.size && !f.restored && !f.fuzzy) { expect(x, `revenue : ${id}`).toBeUndefined(); checked++ }
        // Champ touché par un seul appareil : sa dernière valeur est la bonne.
        if (x && !f.removed && !f.fuzzy) for (const [k, e] of f.edits) if (e.by.size === 1) expect(x[k], `${id}.${k}`).toEqual(e.value)
      }
      for (const g of end.goals) if (g.deposits.some((x) => x.id.endsWith(':rendu'))) { expect(g.done).toBe(true); expect(g.deposits.reduce((n, x) => n + x.amount, 0)).toBe(0) }
      return checked
    },
  }
}

describe('histoires au hasard', () => {
  const RUNS = Number(import.meta.env.VITE_RUNS ?? 400), SEED = Number(import.meta.env.VITE_SEED ?? 1)
  it.each([2, 3])(`${RUNS} suites sur %i appareils convergent sans perte ni doublon`, async (n) => {
    let checked = 0
    for (let i = 0; i < RUNS; i++) {
      const w = world(SEED + i, n)
      try { await w.play(20 + ((SEED + i) % 60)); checked += w.check() } catch (e) { throw new Error(`graine ${SEED + i}, ${n} appareils : ${(e as Error).message}`, { cause: e }) }
    }
    expect(checked).toBeGreaterThan(RUNS * 10)
  }, 300_000)
  it('pareil avec le vrai chiffrement', async () => {
    const keys = await deriveKeys(newSecret())
    for (let i = 0; i < 40; i++) { const w = world(9000 + i, 2 + (i % 2), { keys }); await w.play(40); w.check() }
  }, 120_000)
})

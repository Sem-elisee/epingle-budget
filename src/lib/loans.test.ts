import { describe, expect, it } from 'vitest'
import { archiveLoan, carried, history, installment, loanTxs, owing, parseBackup, payment, summary, toCsv } from './budget'
import { hasNew, isValid, merge, pickShared, revert, same, type Shared } from './merge'
import { toText } from './disk'
import { deriveKeys, open, seal } from './vault'
import type { Category, Data, Loan, Recurring, Tx } from './types'

const cat: Category = { id: 'a', name: 'a', scene: 'autre', tint: 'ciel', type: 'expense', budget: 0 }
const tx = (date: string, amount: number, p: Partial<Tx> = {}): Tx => ({ id: `${date}${amount}`, type: amount > 0 ? 'income' : 'expense', amount: Math.abs(amount), categoryId: 'a', date, note: '', ...p })
const rec = (p: Partial<Recurring> = {}): Recurring => ({ id: 'r', type: 'expense', amount: 300, categoryId: 'a', note: 'Loyer', day: 25, nextMonth: '2026-03', ...p })
const loan = (p: Partial<Loan> = {}): Loan => ({ id: 'l', name: 'Banque', way: 'owe', total: 1000, start: '2026-01-01', payments: [], ...p })
const pay = (id: string, amount: number, date = '2026-03-02') => ({ id, amount, date })
const data = (p: Partial<Shared> = {}): Shared => ({ name: '', currency: 'XOF', categories: [cat], txs: [], recurring: [], goals: [], ...p })
const T = '2026-03-10'
const left = (d: Shared, m = '2026-03', t = T) => summary(d, m, t).left

describe('report du mois', () => {
  const txs = [tx('2026-01-05', 1000), tx('2026-01-20', -400), tx('2026-02-05', 1000), tx('2026-02-07', -1900), tx('2026-03-01', 1000)]
  it('passe de mois en mois, dépassement compris', () => {
    const d = data({ txs })
    expect(['2025-12', '2026-01', '2026-02', '2026-03'].map((m) => summary(d, m, T).carry)).toEqual([0, 0, 600, -300])
    expect(['2026-01', '2026-02', '2026-03'].map((m) => left(d, m))).toEqual([600, -300, 700])
  })
  it('le reste d’un mois est toujours le report du suivant, envies et crédits compris', () => {
    const d = data({ txs, goals: [{ id: 'g', name: '', target: 9, scene: 'voyage', tint: 'ciel', deposits: [pay('d', 50, '2026-02-09')] }], loans: [loan({ payments: [pay('p', 70, '2026-01-09')], moved: 500, start: '2026-02-01' })] })
    for (const [a, b] of [['2026-01', '2026-02'], ['2026-02', '2026-03']]) expect(summary(d, b, T).carry).toBe(left(d, a))
    expect(summary(d, '2026-03', T).carry).toBe(-300 - 50 - 70 + 500)
  })
  it('corriger un mois passé corrige les suivants', () => expect(left(data({ txs: [...txs, tx('2026-01-02', -100)] }))).toBe(600))
  it('coupé : chaque mois repart de zéro', () => { const s = summary(data({ txs, carry: false }), '2026-03', T); expect([s.carry, s.left]).toEqual([0, 1000]) })
  it('ne compte pas comme un revenu', () => { const d = data({ txs }); expect(summary(d, '2026-02', T).income).toBe(1000); expect(history(d.txs, '2026-02', 1)[0].income).toBe(1000) })
  it('mois en cours : les factures à venir ne sont comptées qu’une fois, puis passent au suivant', () => {
    const d = data({ txs, recurring: [rec()], loans: [loan({ monthly: 100, day: 28 })] })
    const s = summary(d, '2026-03', T)
    expect([s.carry, s.bills, s.left]).toEqual([-300, 400, 300])
    expect(carried(d, '2026-04', T)).toBe(300)
    expect(summary(d, '2026-02', T).bills).toBe(0)
  })
  it('reste rapide avec 3 500 opérations', () => {
    const d = data({ txs: Array.from({ length: 3500 }, (_, i) => tx(`2025-${String(1 + (i % 12)).padStart(2, '0')}-10`, -1 - i, { id: `${i}` })) })
    const from = performance.now()
    for (let i = 0; i < 20; i++) summary(d, '2026-03', T)
    expect((performance.now() - from) / 20).toBeLessThan(20)
  })
})

describe('crédits', () => {
  it('rembourser sort l’argent si je dois, le fait entrer si on me doit', () => {
    expect(left(data({ loans: [loan({ payments: [pay('p', 200)] })] }))).toBe(-200)
    expect(left(data({ loans: [loan({ way: 'lent', payments: [pay('p', 200)] })] }))).toBe(200)
  })
  it('l’argent emprunté ou prêté ne compte que si on le demande', () => {
    expect(left(data({ loans: [loan({ start: T })] }))).toBe(0)
    expect(left(data({ loans: [loan({ start: T, moved: 900 })] }))).toBe(900)
    expect(left(data({ loans: [loan({ start: T, moved: 900, way: 'lent' })] }))).toBe(-900)
  })
  it('une mensualité n’est jamais comptée deux fois', () => {
    const at = (payments: Loan['payments']) => { const s = summary(data({ loans: [loan({ monthly: 300, day: 20, payments })] }), '2026-03', T); return [s.bills, s.left] }
    expect(at([])).toEqual([300, -300])
    expect(at([pay('1', 100)])).toEqual([200, -300])
    expect(at([pay('1', 100), pay('2', 200)])).toEqual([0, -300])
    expect(at([pay('1', 500)])).toEqual([0, -500])
    expect(at([pay('1', 300, '2026-02-02')])[0]).toBe(300)
  })
  it('la dernière mensualité ne dépasse pas ce qui reste', () => {
    expect(installment(loan({ monthly: 300, payments: [pay('1', 900, '2026-02-02')] }), '2026-03')).toBe(100)
    expect(installment(loan({ monthly: 300, payments: [pay('1', 1000, '2026-02-02')] }), '2026-03')).toBe(0)
  })
  it('n’attend rien avant le début, ni une fois retiré, ni quand on me doit', () => {
    expect(installment(loan({ monthly: 300, day: 5, start: '2026-03-06' }), '2026-03')).toBe(0)
    expect(installment(loan({ monthly: 300, day: 5, start: '2026-03-06' }), '2026-04')).toBe(300)
    expect(installment(loan({ monthly: 300, done: true }), '2026-03')).toBe(0)
    const s = summary(data({ loans: [loan({ monthly: 300, way: 'lent' })] }), '2026-03', T)
    expect([s.bills, s.left]).toEqual([0, 0])
  })
  it('trop remboursé par deux appareils : il reste zéro', () => expect(owing(loan({ payments: [pay('1', 800), pay('2', 800)] }))).toBe(0))
  it('retirer garde les mois passés, tout effacer les change', () => {
    const l = loan({ payments: [pay('p', 200, '2026-02-02')] })
    expect(left(data({ loans: archiveLoan([l], 'l', false) }), '2026-02')).toBe(-200)
    expect(archiveLoan([l], 'l', true)).toEqual([])
    expect(archiveLoan([loan()], 'l', false)).toEqual([])
  })
  it('se lit comme des opérations, sans toucher aux dépenses', () => {
    const d = data({ loans: [loan({ moved: 900, payments: [pay('p', 200)] })] })
    expect(loanTxs(d.loans).map((t) => [t.type, t.amount])).toEqual([['income', 900], ['expense', 200]])
    expect(summary(d, '2026-03', T).spent).toBe(0)
    expect(toCsv({ ...d, ready: true, theme: 'auto' })).toContain('2026-03-02;Dépense;"Remboursement";"Banque";-2,00')
  })
})

describe('fusion des crédits', () => {
  const base = data({ loans: [loan({ payments: [pay('1', 100)] })] })
  const more = (...p: Loan['payments']) => data({ loans: [loan({ payments: [pay('1', 100), ...p] })] })
  const ids = (d: Shared) => d.loans?.[0]?.payments.map((p) => p.id)
  it('un par un, des deux côtés', () => {
    expect(ids(merge(base, more(pay('2', 5)), more(pay('3', 5))))).toEqual(['1', '2', '3'])
    expect(ids(merge(base, data({ loans: [loan()] }), more(pay('3', 5))))).toEqual(['3'])
  })
  it('la même mensualité réglée sur deux appareils compte une fois', () => {
    const l = base.loans![0], one = () => more(payment(l, 300, T, '2026-03'))
    expect(ids(merge(base, one(), one()))).toEqual(['1', 'l:2026-03'])
    expect(payment(one().loans![0], 300, T, '2026-03').id).not.toBe('l:2026-03')
  })
  it('un appareil qui n’a encore aucun crédit les reçoit ; le dernier supprimé disparaît partout', () => {
    expect(merge(data(), data(), base).loans).toEqual(base.loans)
    expect(merge(data(), base, data()).loans).toEqual(base.loans)
    const gone = merge(base, data(), base)
    expect(gone).toHaveProperty('loans', undefined)
    expect(hasNew(gone)).toBe(false)
  })
  it('suit le choix du report, dans les deux sens', () => {
    const off = data({ carry: false })
    expect(merge(data(), off, data()).carry).toBe(false)
    expect(merge(data(), data(), off).carry).toBe(false)
    expect(merge(off, data(), off).carry).toBeUndefined()
  })
  it('annuler ne défait que sa propre action', () => {
    expect(ids(revert(base, more(pay('moi', 5)), more(pay('moi', 5), pay('ailleurs', 5))))).toEqual(['1', 'ailleurs'])
    expect(revert(base, data(), data({ txs: [tx(T, -5)] }))).toMatchObject({ loans: base.loans, txs: [{ amount: 5 }] })
  })
})

describe('anciennes versions', async () => {
  const keys = await deriveKeys(new Uint8Array(32))
  const old = data({ txs: [tx(T, -5)] })
  // Écrit par la version 1.13 : ni crédits ni report dans le contenu.
  const text = JSON.stringify({ app: 'epingle', version: 1, name: '', currency: 'XOF', theme: 'auto', categories: [cat], txs: old.txs, recurring: [], goals: [] })
  it('une ancienne sauvegarde s’ouvre, une nouvelle garde tout', () => {
    expect(parseBackup(text)).toMatchObject({ txs: old.txs, loans: undefined, carry: undefined })
    const full = data({ loans: [loan({ monthly: 5, day: 31, deadline: '2027-01-01', moved: 3, done: true, payments: [pay('p', 1)] })], carry: false })
    expect(same(pickShared(parseBackup(JSON.stringify({ app: 'epingle', ...full })) as Shared), full)).toBe(true)
  })
  it('refuse un crédit abîmé', () => {
    for (const bad of [{ way: 'x' }, { total: -1 }, { day: 32 }, { payments: undefined }, { payments: [{ id: 'p', amount: 1.5, date: T }] }, { start: 'hier' }]) expect(isValid(data({ loans: [loan(bad as any)] })), JSON.stringify(bad)).toBe(false)
    expect(isValid(data({ loans: {} as any }))).toBe(false)
  })
  it('sans rien de nouveau, ce qui est enregistré est identique à avant', () => {
    expect(toText({ ready: true, theme: 'auto', ...old } as Data)).toBe(JSON.stringify({ state: { ready: true, theme: 'auto', name: '', currency: 'XOF', categories: [cat], txs: old.txs, recurring: [], goals: [] }, version: 1 }))
  })
  it('le format ne change que si le contenu l’exige, et le format 1 se lit toujours', async () => {
    const one = await seal(keys, 1, { data: old, seen: {} })
    expect(one.slice(0, 2)).toBe('1.')
    expect(same((await open(keys, 1, one)).data, old)).toBe(true)
    // Même enveloppe que la 1.13, refaite ici à la main.
    const iv = new Uint8Array(12), plain = await new Response(new Blob([JSON.stringify({ data: old, seen: { x: 'y' } })]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
    const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(`epingle|1|${keys.id}|7`) }, keys.key, plain))
    expect((await open(keys, 7, '1.' + btoa(String.fromCharCode(...iv, ...box)))).seen).toEqual({ x: 'y' })
    for (const d of [data({ loans: [loan()] }), data({ carry: false })]) {
      const two = await seal(keys, 1, { data: d, seen: {} })
      expect(two.slice(0, 2)).toBe('2.')
      expect(same((await open(keys, 1, two)).data, d)).toBe(true)
      await expect(open(keys, 1, '1' + two.slice(1))).rejects.toMatchObject({ code: 'corrupt' })
    }
  })
})

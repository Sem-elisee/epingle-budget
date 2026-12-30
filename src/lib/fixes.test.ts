import { expect, it } from 'vitest'
import { correct, inHand, parseBackup, recap, reminders, summary } from './budget'
import { hasNew, merge, pickShared, revert, type Shared } from './merge'
import type { Recurring, Tx } from './types'

const T = '2026-03-10'
const tx = (date: string, type: Tx['type'], amount: number): Tx => ({ id: date + type, type, amount, categoryId: 'autre', date, note: '' })
const bill = (day: number, p: Partial<Recurring> = {}): Recurring => ({ id: `r${day}`, type: 'expense', amount: 30, categoryId: 'autre', note: 'Loyer', day, nextMonth: '2026-03', ...p })
const data = (p: Partial<Shared> = {}): Shared => ({ name: '', avatar: undefined, currency: 'XOF', recurring: [], goals: [], loans: undefined, fixes: undefined, carry: undefined,
  categories: [{ id: 'autre', name: 'Divers', scene: 'autre', tint: 'ciel', type: 'expense', budget: 0 }], txs: [tx('2026-02-01', 'income', 500), tx('2026-02-05', 'expense', 160), tx('2026-03-01', 'income', 500)], ...p })

it('corriger aligne le calcul sur l’argent réel, factures à payer gardées', () => {
  const d = data({ recurring: [bill(25)] })
  expect(inHand(d, T)).toBe(840)
  const fixed = { ...d, fixes: correct(d, 800, T) }
  expect([fixed.fixes![0].amount, inHand(fixed, T), summary(fixed, '2026-03', T).left]).toEqual([-40, 800, 770])
  expect(summary(fixed, '2026-03', T)).toMatchObject({ income: 500, spent: 0, carry: 340, fix: -40 })
  const r = recap(fixed, '2026-03', T)
  expect(r.had - r.spent + r.other).toBe(r.left)
  expect(summary({ ...fixed, recurring: [] }, '2026-04', '2026-04-02').carry).toBe(800)
})
it('deux corrections le même jour n’en font qu’une ; revenir au calcul l’enlève', () => {
  const a = data({ fixes: correct(data(), 800, T) }), b = { ...a, fixes: correct(a, 900, T) }
  expect(b.fixes).toEqual([{ id: `correction:${T}`, amount: 60, date: T }])
  expect(correct(b, 840, T)).toEqual([])
})
it('une opération datée plus tard n’est pas encore de l’argent sorti ; repartir de zéro ignore les mois passés', () => {
  expect(inHand(data({ txs: [...data().txs, tx('2026-03-20', 'expense', 99)] }), T)).toBe(840)
  expect(inHand(data({ carry: false }), T)).toBe(500)
})
it('synchronisation : corrigé sur deux appareils le même jour, compté une fois', () => {
  const base = data(), [a, b] = [800, 800].map((n) => data({ fixes: correct(base, n, T) }))
  expect(inHand(merge(base, a, b), T)).toBe(800)
  expect(merge(base, base, a).fixes).toEqual(a.fixes)
  expect(merge(a, base, a).fixes ?? []).toEqual([])
  expect([hasNew(base), hasNew(a)]).toEqual([false, true])
  expect(pickShared({ ...base, fixes: [] }).fixes).toBeUndefined()
})
it('annuler une correction garde ce qui est arrivé depuis', () => {
  const before = data(), after = data({ fixes: correct(before, 800, T) }), now = { ...after, txs: [...after.txs, tx('2026-03-09', 'expense', 5)] }
  const back = revert(before, after, now)
  expect([back.fixes ?? [], back.txs.length]).toEqual([[], 4])
})
it('sauvegarde : gardée, et refusée si abîmée', () => {
  const file = (fixes: unknown) => JSON.stringify({ app: 'epingle', ...data(), fixes })
  const fixes = correct(data(), 800, T)
  expect(parseBackup(file(fixes)).fixes).toEqual(fixes)
  expect(parseBackup(file(undefined)).fixes).toBeUndefined()
  for (const bad of [{}, [{ id: 'x', amount: 1.5, date: T }], [{ id: 'x', amount: 1, date: 'hier' }]]) expect(() => parseBackup(file(bad))).toThrow()
})
it('rappels : la veille, même au changement de mois, et les mensualités en retard', () => {
  const loan = { id: 'l', name: 'Banque', way: 'owe' as const, total: 100, monthly: 20, day: 5, start: '2026-01-01', payments: [] }
  const names = (d: Shared, a: string, b: string) => reminders(d, a, b).map((x) => [x.name, x.date])
  const d = data({ recurring: [bill(11), bill(12, { note: 'Net' }), bill(1, { note: 'Eau', nextMonth: '2026-04' }), bill(11, { id: 'i', type: 'income' })] })
  expect(names(d, T, '2026-03-11')).toEqual([['Loyer', '2026-03-11']])
  expect(names(d, '2026-03-31', '2026-04-01')).toEqual([['Eau', '2026-04-01']])
  expect(names(data({ loans: [loan] }), T, '2026-03-11')).toEqual([['Banque', '2026-03-05']])
  expect(names(data({ loans: [{ ...loan, way: 'lent' }] }), T, '2026-03-11')).toEqual([])
  expect(names(data({ loans: [{ ...loan, payments: [{ id: 'p', amount: 20, date: '2026-03-02' }] }] }), T, '2026-03-11')).toEqual([])
})

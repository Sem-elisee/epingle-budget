import { expect, it } from 'vitest'
import { monthsWithData, recap } from './budget'
import type { Tx } from './types'

const T = '2026-03-10'
const tx = (date: string, type: Tx['type'], amount: number): Tx => ({ id: date + type, type, amount, categoryId: 'a', date, note: '' })
const base = { recurring: [], goals: [], loans: [], carry: undefined }

it('salaire et reste s’ajoutent, mois après mois', () => {
  const d = { ...base, txs: [tx('2026-01-01', 'income', 500), tx('2026-01-09', 'expense', 160), tx('2026-02-01', 'income', 500), tx('2026-02-09', 'expense', 900), tx('2026-03-01', 'income', 500)] }
  expect(monthsWithData(d, T).map((m) => { const r = recap(d, m, T); return [m, r.had, r.spent, r.left] })).toEqual([['2026-03', 440, 0, 440], ['2026-02', 840, 900, -60], ['2026-01', 500, 160, 340]])
})
it('les trois montants tombent toujours juste, envies, crédits et factures compris', () => {
  const d = { ...base, txs: [tx('2026-02-01', 'income', 1000), tx('2026-03-02', 'expense', 70)],
    recurring: [{ id: 'r', type: 'expense' as const, amount: 30, categoryId: 'a', note: '', day: 20, nextMonth: '2026-03' }],
    goals: [{ id: 'g', name: 'g', target: 900, scene: 'voyage' as const, tint: 'ciel' as const, deposits: [{ id: 'd', amount: 50, date: '2026-02-03' }] }],
    loans: [{ id: 'l', name: 'l', way: 'owe' as const, total: 100, start: '2026-01-01', payments: [{ id: 'p', amount: 20, date: '2026-03-03' }] }] }
  for (const m of monthsWithData(d, T)) { const r = recap(d, m, T); expect(r.had - r.spent + r.other).toBe(r.left) }
  expect(recap(d, '2026-03', T)).toMatchObject({ had: 950, spent: 70, other: -50, left: 830 })
})
it('un mois vide au milieu garde le reste ; sans donnée, aucun mois', () => {
  const d = { ...base, txs: [tx('2026-01-01', 'income', 500)] }
  expect(monthsWithData(d, T)).toEqual(['2026-03', '2026-02', '2026-01'])
  expect(recap(d, '2026-02', T)).toMatchObject({ had: 500, spent: 0, left: 500 })
  expect(monthsWithData({ ...base, txs: [] }, T)).toEqual([])
})

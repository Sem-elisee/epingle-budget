import { expect, it } from 'vitest'
import { balance, parseBackup, removeInto, room, summary } from './budget'
import { merge, revert, type Shared } from './merge'
import type { Category, Goal, Tx } from './types'

const T = '2026-03-10', M = '2026-03'
const cat = (id: string, budget: number): Category => ({ id, name: id, scene: 'autre', tint: 'ciel', type: 'expense', budget })
const goal = (id: string, target: number, have: number): Goal => ({ id, name: id, target, scene: 'voyage', tint: 'ciel', deposits: have ? [{ id: id + 'd', amount: have, date: '2026-02-03' }] : [] })
const tx = (id: string, categoryId: string, amount: number, date = '2026-03-02'): Tx => ({ id, type: 'expense', amount, categoryId, date, note: '' })
const data = (p: Partial<Shared> = {}): Shared => ({ name: '', avatar: undefined, currency: 'XOF', loans: undefined, fixes: undefined, carry: undefined, recurring: [],
  categories: [cat('autre', 0), cat('sport', 100), cat('repas', 50)], goals: [goal('velo', 80, 60), goal('voyage', 500, 0)], txs: [tx('1', 'sport', 30), tx('2', 'repas', 10), tx('3', 'sport', 500, '2026-02-01')], ...p })
const into = (d: Shared, what: 'category' | 'goal', id: string, to: { kind: 'category' | 'goal'; id: string; amount?: number } | null): Shared => ({ ...d, ...removeInto(d, what, id, to ? [{ amount: 1e9, ...to }] : [], T) })
const left = (d: Shared, m = M) => summary(d, m, T).left
const have = (d: Shared, id: string) => balance(d, 'goal', id, M)

it('solde : ce qui n’est pas dépensé ce mois-ci, jamais négatif, nul sans plafond', () => {
  const d = data()
  expect([balance(d, 'category', 'sport', M), balance(d, 'goal', 'velo', M), balance(d, 'category', 'autre', M)]).toEqual([70, 60, 0])
  expect(balance({ ...d, txs: [tx('x', 'sport', 101)] }, 'category', 'sport', M)).toBe(0)
})
it('budget vers budget : rempli jusqu’à son plafond, jamais au-delà, l’argent du mois ne bouge pas', () => {
  const d = data(), r = into(d, 'category', 'sport', { kind: 'category', id: 'repas' })
  const repas = r.categories.find((c) => c.id === 'repas')!
  expect([repas.budget, balance(d, 'category', 'repas', M), balance(r, 'category', 'repas', M), balance(r, 'category', 'repas', '2026-04')]).toEqual([50, 40, 50, 50])
  expect(r.txs.map((t) => t.categoryId)).toEqual(['autre', 'repas', 'autre'])
  expect(left(r)).toBe(left(d))
})
it('budget vers envie : mis de côté, sans dépasser ce qui manque', () => {
  const d = data(), r = into(d, 'category', 'sport', { kind: 'goal', id: 'velo' })
  expect([room(d, 'goal', 'velo', M), have(r, 'velo'), left(d) - left(r)]).toEqual([20, 80, 20])
})
it('envie vers envie, vers budget, ou dans le mois', () => {
  const d = data()
  const a = into(d, 'goal', 'velo', { kind: 'goal', id: 'voyage' }), b = into(d, 'goal', 'velo', { kind: 'category', id: 'repas' }), c = into(d, 'goal', 'velo', null)
  expect([a, b, c].map((x) => [x.goals.find((g) => g.id === 'velo')?.done, have(x, 'voyage'), left(x) - left(d), left(x, '2026-02') - left(d, '2026-02')])).toEqual([[true, 60, 0, 0], [true, 0, 60, 0], [true, 0, 60, 0]])
  expect(balance(b, 'category', 'repas', M)).toBe(50)
  expect(into(d, 'goal', 'voyage', null).goals.map((g) => g.id)).toEqual(['velo'])
})
it('annuler remet tout ; deux appareils ne transfèrent qu’une fois ; la sauvegarde garde le transfert', () => {
  const d = data()
  for (const [what, id, to] of [['goal', 'velo', { kind: 'goal', id: 'voyage' }], ['category', 'sport', { kind: 'category', id: 'repas' }], ['category', 'sport', { kind: 'goal', id: 'voyage' }]] as const) {
    const r = into(d, what, id, to), later = { ...r, txs: [...r.txs, tx('n', 'autre', 1)] }
    const back = revert(d, r, later)
    expect([left(back), have(back, 'velo'), have(back, 'voyage'), back.categories.length]).toEqual([left(d) - 1, 60, 0, 3])
    expect(left(merge(d, r, into(d, what, id, to)))).toBe(left(r))
    expect(have(merge(d, r, into(d, what, id, to)), 'voyage')).toBe(have(r, 'voyage'))
    expect(parseBackup(JSON.stringify({ app: 'epingle', ...r })).categories).toEqual(r.categories)
  }
})
it('partage : une part au budget, une part à l’envie, le reste dans le mois', () => {
  const d = data()
  const r: Shared = { ...d, ...removeInto(d, 'category', 'sport', [{ kind: 'category', id: 'repas', amount: 10 }, { kind: 'goal', id: 'velo', amount: 15 }, { kind: 'goal', id: 'voyage', amount: 25 }], T) }
  expect([balance(r, 'category', 'repas', M), have(r, 'velo'), have(r, 'voyage'), left(d) - left(r)]).toEqual([50, 75, 25, 40])
  // Jamais plus que le solde, même si la demande est fausse.
  const big: Shared = { ...d, ...removeInto(d, 'category', 'sport', [{ kind: 'goal', id: 'voyage', amount: 60 }, { kind: 'goal', id: 'velo', amount: 20 }], T) }
  expect([have(big, 'voyage'), have(big, 'velo')]).toEqual([60, 70])
})
it('place libre : budget plein, dépassé, déjà rempli, sans plafond', () => {
  const d = data()
  expect([room(d, 'category', 'repas', M), room({ ...d, txs: [] }, 'category', 'repas', M), room({ ...d, txs: [tx('x', 'repas', 70)] }, 'category', 'repas', M), room(d, 'category', 'autre', M)]).toEqual([10, 0, 70, 0])
  const filled = into(d, 'category', 'sport', { kind: 'category', id: 'repas' })
  expect([room(filled, 'category', 'repas', M), room(filled, 'goal', 'velo', M)]).toEqual([0, 20])
})

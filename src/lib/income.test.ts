import { describe, expect, it } from 'vitest'
import { budgetMonth, history, inHand, monthsWithData, parseBackup, postRecurring, recap, summary, toCsv, waitingMonths } from './budget'
import { hasShifted, merge, same, type Shared } from './merge'
import type { Recurring, Tx } from './types'
import { deriveKeys, newSecret, open, seal } from './vault'

const [DEC, JAN] = ['2026-12', '2027-01']
const tx = (date: string, amount: number, p: Partial<Tx> = {}): Tx => ({ id: `${date}${amount}`, type: 'income', amount, categoryId: 'autre', date, note: '', ...p })
const pay: Recurring = { id: 'r', type: 'income', amount: 500, categoryId: 'autre', note: 'Salaire', day: 31, nextMonth: DEC, wait: true }
const data = (p: Partial<Shared> = {}): Shared => ({ name: '', avatar: undefined, currency: 'XOF', recurring: [], goals: [], loans: undefined, fixes: undefined, carry: undefined, txs: [],
  categories: [{ id: 'autre', name: 'Divers', scene: 'autre', tint: 'ciel', type: 'expense', budget: 0 }], ...p })
const got = (d: Shared, date: string): Shared => ({ ...d, recurring: [{ ...pay, nextMonth: JAN }], txs: [...d.txs, tx(date, 500, { id: `r:${DEC}`, recurringId: 'r', month: date.startsWith(DEC) ? undefined : DEC })] })

describe('salaire de décembre reçu le 15 janvier', () => {
  const d = data({ txs: [tx('2027-01-15', 500, { month: DEC }), tx('2027-01-20', 40, { type: 'expense' })] })
  it('compte en décembre, pas en janvier', () => {
    expect(summary(d, DEC, '2027-01-20')).toMatchObject({ income: 500, left: 500 })
    expect(summary(d, JAN, '2027-01-20')).toMatchObject({ income: 0, carry: 500, left: 460 })
    expect(history(d.txs, JAN, 2).map((x) => x.income)).toEqual([500, 0])
    expect(monthsWithData(d, '2027-01-20')).toEqual([JAN, DEC])
  })
  it('n’est de l’argent en main qu’à sa vraie date', () => expect([inHand(d, '2027-01-14'), inHand(d, '2027-01-15')]).toEqual([0, 500]))
  it('sans report, l’argent d’un autre mois reste dans son mois', () => expect(summary({ ...d, carry: false }, JAN, '2027-01-20').left).toBe(-40))
  it('reçu en avance, compte le mois suivant', () => {
    const e = data({ txs: [tx('2026-12-28', 500, { month: JAN })] })
    expect([summary(e, DEC, '2026-12-30').income, summary(e, JAN, '2027-01-02').income, summary(e, JAN, '2027-01-02').carry]).toEqual([0, 500, 0])
  })
})

describe('revenu à confirmer', () => {
  const d = data({ recurring: [pay] })
  it('ne s’enregistre jamais seul, et garde chaque mois en attente', () => {
    expect(postRecurring([pay], '2027-01-20')).toEqual({ recurring: [pay], created: [] })
    expect([waitingMonths(pay, JAN), waitingMonths({ ...pay, wait: undefined }, JAN), waitingMonths(pay, '2026-11')]).toEqual([[DEC, JAN], [], []])
  })
  it('en retard, reste attendu dans son mois ; le reste d’un mois est toujours le report du suivant', () => {
    const now = '2027-01-10'
    expect(summary(d, DEC, now)).toMatchObject({ income: 0, expected: 500, left: 500 })
    expect(summary(d, JAN, now)).toMatchObject({ income: 0, expected: 500, carry: 500, left: 1000 })
    expect(summary(d, '2027-02', now).carry).toBe(1000)
    expect(inHand(d, now)).toBe(0)
    expect(recap(d, DEC, now)).toMatchObject({ had: 500, left: 500 })
  })
  it('le recevoir en décembre ou en janvier donne les mêmes mois', () => {
    for (const day of ['2026-12-24', '2026-12-31', '2027-01-02', '2027-01-15']) {
      const e = got(d, day), now = '2027-01-15'
      expect(summary(e, DEC, now)).toMatchObject({ income: 500, expected: 0, left: 500 })
      expect(summary(e, JAN, now)).toMatchObject({ income: 0, expected: 500, carry: 500, left: 1000 })
    }
  })
  it('confirmé sur deux appareils, compté une fois ; supprimé, il ne revient pas', () => {
    const both = merge(d, got(d, '2027-01-15'), got(d, '2027-01-15'))
    expect([both.txs.length, both.recurring[0].nextMonth, budgetMonth(both.txs[0])]).toEqual([1, JAN, DEC])
    const one = merge(d, d, got(d, '2027-01-15'))
    expect(same(one, got(d, '2027-01-15'))).toBe(true)
    expect(merge(one, { ...one, txs: [] }, one).txs).toEqual([])
  })
})

it('sauvegarde, export et format en ligne', async () => {
  const d = got(data({ recurring: [pay] }), '2027-01-15')
  const file = (x: unknown) => JSON.stringify({ app: 'epingle', ...(x as object) })
  expect(parseBackup(file(d))).toMatchObject({ txs: d.txs, recurring: d.recurring })
  expect(() => parseBackup(file({ ...d, txs: [{ ...d.txs[0], month: 'hier' }] }))).toThrow()
  expect(() => parseBackup(file({ ...d, recurring: [{ ...pay, wait: 1 }] }))).toThrow()
  expect(toCsv({ ...d, ready: true, theme: 'auto' })).toContain('2027-01-15;Revenu;"Divers";"";5,00;2026-12')
  expect([hasShifted(data()), hasShifted(data({ recurring: [pay] })), hasShifted(data({ txs: d.txs }))]).toEqual([false, true, true])
  const keys = await deriveKeys(newSecret()), box = await seal(keys, 1, { data: d, seen: {} })
  expect(box.slice(0, 2)).toBe('3.')
  expect(same((await open(keys, 1, box)).data, d)).toBe(true)
})

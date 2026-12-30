import { describe, expect, it } from 'vitest'
import { archiveGoal, habits, history, parseBackup, postRecurring, spentByCategory, summary, toCsv } from './budget'
import { addMonths, dayInMonth, validDate } from './dates'
import { money, parseMoney, toInput } from './format'
import { backupName, idFromFile } from './backup'
import { penalty } from './lock'
import type { Data, Recurring, Tx } from './types'

const tx = (p: Partial<Tx>): Tx => ({ id: 'x', type: 'expense', amount: 1000, categoryId: 'a', date: '2026-02-10', note: '', ...p })
const rec = (p: Partial<Recurring>): Recurring => ({ id: 'r', type: 'expense', amount: 5000, categoryId: 'a', note: 'Loyer', day: 5, nextMonth: '2026-02', ...p })

describe('dates', () => {
  it('refuse les années mal saisies', () => { expect(validDate('0026-12-27')).toBe(false); expect(validDate('12026-12-27')).toBe(false); expect(validDate('2026-12-27')).toBe(true) })
  it('change d’année', () => { expect(addMonths('2026-12', 1)).toBe('2027-01'); expect(addMonths('2026-01', -1)).toBe('2025-12') })
  it('ramène le 31 au dernier jour', () => { expect(dayInMonth('2026-02', 31)).toBe('2026-02-28'); expect(dayInMonth('2028-02', 31)).toBe('2028-02-29') })
})

describe('montants', () => {
  it('lit les saisies françaises', () => {
    expect(parseMoney('12,50')).toBe(1250); expect(parseMoney('1 200')).toBe(120000); expect(parseMoney('0,1')).toBe(10)
    expect(parseMoney('150.000', 'XOF')).toBe(15000000); expect(parseMoney('1.250.000', 'XOF')).toBe(125000000); expect(parseMoney('150.000')).toBeNull()
    for (const bad of ['', 'abc', '-5', '1,2,3', '.']) expect(parseMoney(bad)).toBeNull()
  })
  it('aller-retour avec le champ', () => { for (const c of [1250, 120000, 5, 1999]) expect(parseMoney(toInput(c))).toBe(c) })
  it('affiche la devise', () => {
    expect(money(1250, 'EUR')).toMatch(/12,50\s€/); expect(money(150000, 'XOF')).toMatch(/1\s500\sFCFA/)
  })
})

describe('récurrentes', () => {
  it('attend l’échéance', () => expect(postRecurring([rec({})], '2026-02-04').created).toHaveLength(0))
  it('rattrape les mois manqués, une seule fois', () => {
    const a = postRecurring([rec({ day: 31 })], '2026-04-30')
    expect(a.created.map((t) => t.date)).toEqual(['2026-02-28', '2026-03-31', '2026-04-30'])
    expect(postRecurring(a.recurring, '2026-04-30').created).toHaveLength(0)
  })
})

describe('synthèse', () => {
  const goals = [{ id: 'g', name: '', target: 1, scene: 'voyage' as const, tint: 'ciel' as const, deposits: [{ id: 'd', amount: 2000, date: '2026-02-03' }] }]
  it('retire factures à venir et épargne', () => {
    const s = summary({ txs: [tx({}), tx({ type: 'income', amount: 100000 })], recurring: [rec({ day: 20 })], goals }, '2026-02', '2026-02-19')
    expect(s.left).toBe(100000 - 1000 - 2000 - 5000); expect(s.daysLeft).toBe(10); expect(s.perDay).toBe(9200)
  })
  it('retire une envie sans réécrire le passé', () => {
    const at = (g: typeof goals, m: string) => summary({ txs: [], recurring: [], goals: g, carry: false }, m, '2026-03-10').left
    const refunded = archiveGoal(goals, 'g', true, '2026-03-10') as typeof goals
    expect([at(refunded, '2026-02'), at(refunded, '2026-03')]).toEqual([-2000, 2000])
    const bought = archiveGoal(goals, 'g', false, '2026-03-10') as typeof goals
    expect([at(bought, '2026-02'), at(bought, '2026-03')]).toEqual([-2000, 0])
  })
  it('ignore les récurrentes pour un mois passé', () => expect(summary({ txs: [], recurring: [rec({})], goals: [] }, '2026-01', '2026-02-01').bills).toBe(0))
  it('répartit par catégorie et par mois', () => {
    const txs = [tx({}), tx({ amount: 500 }), tx({ date: '2026-01-31' }), tx({ type: 'income' })]
    expect(spentByCategory(txs, '2026-02')).toEqual({ a: 1500 })
    expect(history(txs, '2026-02', 2)).toEqual([{ month: '2026-01', income: 0, expense: 1000 }, { month: '2026-02', income: 1000, expense: 1500 }])
  })
})

describe('code', () => {
  it('ralentit les essais répétés', () => expect([1, 4, 5, 6, 30].map(penalty)).toEqual([0, 0, 30_000, 60_000, 900_000]))
})

describe('nom des sauvegardes', () => {
  const d = new Date(2026, 11, 28, 0, 34)
  it('suit le modèle demandé', () => {
    expect(backupName('Sem', d)).toEqual({ id: 'SEM-save-28/12/2026 00:34', file: 'SEM-save-28-12-2026_00h34.json' })
    expect(idFromFile('SEM-save-28-12-2026_00h34.json')).toBe('SEM-save-28/12/2026 00:34')
    expect(idFromFile('SEM-save-28-12-2026_00h34-2.json')).toBe('SEM-save-28/12/2026 00:34 (2)')
  })
  it('reste valable avec un nom difficile', () => {
    expect(backupName('  Élisée / O\'Neil ..\\', d).file).toBe('ELISEE-O-NEIL-save-28-12-2026_00h34.json')
    expect(backupName('明', d).file).toBe('BUDGET-save-28-12-2026_00h34.json')
  })
})

describe('habitudes', () => {
  it('propose les opérations répétées avec leur dernier montant', () => {
    const txs = [tx({ note: 'Marché', amount: 100 }), tx({ note: 'marché', amount: 300, date: '2026-02-20' }), tx({ note: 'Unique' }), tx({ note: 'Loyer', recurringId: 'r' }), tx({ note: 'Loyer', recurringId: 'r' })]
    expect(habits(txs, '2026-01-01').map((t) => t.amount)).toEqual([300])
    expect(habits(txs, '2026-02-15')).toEqual([])
  })
})

describe('sauvegarde', () => {
  const data: Data = {
    ready: true, name: '', currency: 'EUR', theme: 'auto', recurring: [], goals: [],
    categories: [{ id: 'a', name: 'Courses', scene: 'courses', tint: 'rose', type: 'expense', budget: 0 }], txs: [tx({ note: '=1+1;"x"' })],
  }
  it('aller-retour', () => expect(parseBackup(JSON.stringify({ app: 'epingle', ...data })).txs).toEqual(data.txs))
  it('garde la photo de profil, refuse une adresse externe', () => {
    const avatar = 'data:image/jpeg;base64,AAAA'
    expect(parseBackup(JSON.stringify({ app: 'epingle', ...data, avatar })).avatar).toBe(avatar)
    expect(() => parseBackup(JSON.stringify({ app: 'epingle', ...data, avatar: 'https://exemple.fr/x.png' }))).toThrow()
  })
  it('refuse un fichier abîmé', () => {
    expect(() => parseBackup('{}')).toThrow()
    expect(() => parseBackup(JSON.stringify({ app: 'epingle', ...data, txs: [tx({ categoryId: 'zzz' })] }))).toThrow()
    expect(() => parseBackup(JSON.stringify({ app: 'epingle', ...data, txs: [tx({ date: 'hier' })] }))).toThrow()
  })
  it('neutralise les formules du CSV', () => expect(toCsv(data)).toContain(`"'=1+1;""x"""`))
})

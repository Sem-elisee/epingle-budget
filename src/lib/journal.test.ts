import { expect, it } from 'vitest'
import { searchTxs, useJournal } from './journal'
import { useLock } from './lock'
import type { Tx } from './types'

const tx = (id: string, note: string, amount: number, categoryId: string, date: string): Tx => ({ id, type: 'expense', note, amount, categoryId, date })
const names: Record<string, string> = { maison: 'Logement', courses: 'Courses', etudes: 'Études' }
const txs = [
  tx('loyer-nov', 'Loyer', 74500, 'maison', '2026-11-03'), tx('loyer-dec', 'Loyer', 74500, 'maison', '2026-12-03'),
  tx('marche', 'Marché', 3990, 'courses', '2026-12-24'), tx('gros', 'Taxi 45', 1250000, 'etudes', '2025-03-02'), tx('petit', 'Pain', 390, 'courses', '2026-12-05'),
]
const find = (q: string) => searchTxs(txs, q, (id) => names[id]).map((t) => t.id)

it('cherche les mots dans le désordre, sans accents', () => {
  expect(find('courses marche')).toEqual(['marche'])
  expect(find('etudes')).toEqual(['gros'])
})
it('cherche un montant, écrit de plusieurs façons', () => {
  for (const q of ['39,90', '39.9', '-39,90 €', '39', '39,90€']) expect(find(q), q).toEqual(['marche'])
  for (const q of ['12500', '12 500', '12.500', '12\u202f500 FCFA', '12\u00a0500']) expect(find(q), q).toEqual(['gros'])
  expect(find('74')).toEqual(['loyer-nov', 'loyer-dec'])
  expect(find('45')).toEqual(['gros'])
})
it('cherche un mois ou une année', () => {
  expect(find('loyer novembre')).toEqual(['loyer-nov'])
  expect(find('mars 2025')).toEqual(['gros'])
  expect(find('mar')).toEqual(['marche'])
})
it('ne trouve rien pour un simple symbole', () => expect(find('€')).toEqual([]))
it('oublie la recherche au verrouillage', () => {
  useJournal.setState({ query: 'loyer', kind: 'expense' })
  useLock.setState({ status: 'locked' })
  expect(useJournal.getState()).toMatchObject({ query: '', kind: 'all' })
})

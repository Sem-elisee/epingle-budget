import { create } from 'zustand'
import { monthName } from './dates'
import { useLock } from './lock'
import { useStore } from './store'
import type { Tx } from './types'

/** Réglages de la liste des opérations : gardés d'un onglet à l'autre, jamais enregistrés. `day` : jour à montrer en arrivant. */
interface Journal { query: string; kind: 'all' | Tx['type']; by: 'date' | 'amount'; up: boolean; day: string | null }
const START: Journal = { query: '', kind: 'all', by: 'date', up: false, day: null }
export const useJournal = create<Journal>()(() => START)

// Rien ne réapparaît après un verrouillage ni après une remise à zéro.
useLock.subscribe((s) => { if (s.status !== 'open') useJournal.setState(START) })
useStore.subscribe((s, before) => { if (before.ready && !s.ready) useJournal.setState(START) })

/** Passe d'un graphique aux opérations concernées. */
export function showOperations(p: Partial<Journal> = {}) {
  useJournal.setState({ ...START, ...p })
  location.hash = 'operations'
}

export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const MONTHS = Array.from({ length: 12 }, (_, i) => fold(monthName(`2026-${String(i + 1).padStart(2, '0')}`)))

/**
 * Cherche chaque mot, dans n'importe quel ordre : note, catégorie, montant (« 39,90 », « 12 500 »), mois ou année (« loyer novembre »).
 * Un montant entier cherche d'abord la somme exacte, puis celles qui commencent pareil.
 */
export function searchTxs(txs: Tx[], query: string, nameOf: (id: string) => string) {
  const words = fold(query).replace(/(\d)\s+(?=\d{3}(?!\d))/g, '$1').split(/\s+/).filter((w) => w && !/^(€|\$|£|f?cfa|f|eur)$/.test(w))
    .map((text) => {
      const n = text.replace(/^[+\-−]/, '').replace(/(€|\$|£|f?cfa|eur)$/, '').replace(/[.,](?=\d{3}$)/, '').replace('.', ',')
      return { text, month: MONTHS.indexOf(text) + 1, amount: /^\d+(,\d{0,2})?$/.test(n) ? n : '' }
    })
  if (!words.length) return []
  const texts = new Map<string, string>()
  const find = (loose: boolean) => txs.filter((t) => {
    const key = `${t.note} ${nameOf(t.categoryId)}`
    let text = texts.get(key)
    if (text === undefined) texts.set(key, text = fold(key))
    const [whole, cents] = [String(Math.floor(t.amount / 100)), String(t.amount % 100).padStart(2, '0')]
    return words.every((w) => text.includes(w.text) || (w.month && Number(t.date.slice(5, 7)) === w.month) || (w.amount && (
      t.date.slice(0, 4) === w.amount || (w.amount.includes(',') || loose ? `${whole},${cents}`.startsWith(w.amount) : whole === w.amount))))
  })
  const exact = find(false)
  return exact.length || !words.some((w) => w.amount) ? exact : find(true)
}

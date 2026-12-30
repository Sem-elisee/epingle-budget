import { createStore, del, get } from 'idb-keyval'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { archiveGoal, archiveLoan, payment, postRecurring, removeInto, uid, type Share } from './budget'
import { addMonths, dayInMonth, monthOf, today } from './dates'
import { openDisk, type Committed } from './disk'
import type { Category, Data, Goal, Loan, Recurring, Scene, Tint, Tx } from './types'

const cat = (id: string, name: string, scene: Scene, tint: Tint, budget = 0, type: Category['type'] = 'expense'): Category =>
  ({ id, name, scene, tint, budget, type })

/** Part du revenu proposée au départ pour chaque enveloppe. */
export const STARTERS = [
  { ...cat('maison', 'Logement', 'maison', 'lilas'), share: 0.3 },
  { ...cat('courses', 'Courses', 'courses', 'pistache'), share: 0.15 },
  { ...cat('transport', 'Transport', 'transport', 'ciel'), share: 0.07 },
  { ...cat('resto', 'Restos et cafés', 'resto', 'orange'), share: 0.06 },
  { ...cat('loisirs', 'Sorties', 'loisirs', 'rose'), share: 0.05 },
  { ...cat('sante', 'Santé', 'sante', 'citron'), share: 0.04 },
  { ...cat('shopping', 'Shopping', 'shopping', 'rose'), share: 0.05 },
  { ...cat('abos', 'Abonnements', 'abos', 'ciel'), share: 0.03 },
  { ...cat('epargne', 'Épargne', 'epargne', 'citron'), share: 0.1 },
  { ...cat('eglise', 'Église', 'eglise', 'lilas'), share: 0.03 },
  { ...cat('enfants', 'Enfants', 'enfants', 'orange'), share: 0.05 },
  { ...cat('telephone', 'Téléphone', 'telephone', 'pistache'), share: 0.02 },
]
const FALLBACK = [cat('autre', 'Divers', 'autre', 'citron'), cat('salaire', 'Salaire', 'salaire', 'pistache', 0, 'income'), cat('autres-revenus', 'Autres revenus', 'cadeau', 'orange', 0, 'income')]

const empty: Data = { ready: false, name: '', avatar: undefined, currency: 'EUR', theme: 'auto', categories: [], txs: [], recurring: [], goals: [], loans: undefined, fixes: undefined, carry: undefined }

/** Arrondit une proposition à un nombre lisible (deux chiffres significatifs). */
const nice = (cents: number) => {
  const units = cents / 100
  if (units < 10) return Math.round(units) * 100
  const step = 10 ** Math.floor(Math.log10(units) - 1)
  return Math.round(units / step) * step * 100
}

/** État du stockage, affiché par l'app quand une lecture ou une écriture échoue. */
export const useDisk = create<{ saveFailed: boolean; loadFailed: boolean }>()(() => ({ saveFailed: false, loadFailed: false }))

const tabs = 'BroadcastChannel' in globalThis ? new BroadcastChannel('epingle') : null

/** Même base que celle d'idb-keyval par défaut, avec accès aux transactions. */
export const db = createStore('keyval-store', 'keyval')
const KEY = 'epingle'

/** Vrai pendant qu'une fusion est appliquée : ce n'est pas un changement fait par la personne. */
export const applying = { now: false }

const disk = openDisk<Store>({
  transact: (key, job) => db('readwrite', (s) => new Promise<void>((resolve, reject) => {
    s.transaction.oncomplete = () => resolve()
    s.transaction.onerror = s.transaction.onabort = () => reject(s.transaction.error)
    const entry = key === null ? null : s.get(key), data = s.get(KEY)
    data.onsuccess = () => {
      try {
        const puts = job(data.result ?? null, entry?.result)
        for (const [k, v] of puts?.entries ?? []) s.put(v, k)
        if (puts?.data !== undefined) s.put(puts.data, KEY)
      } catch (e) { reject(e); s.transaction.abort() }
    }
  })),
  state: () => useStore.getState(),
  apply: (d, merged) => {
    applying.now = merged
    try { useStore.setState(d) } finally { applying.now = false }
  },
  told: () => tabs?.postMessage('saved'),
})

/** Enregistre ce qui est à l'écran et reçoit ce qu'un autre onglet a écrit. Un échec se voit dans useDisk, et un nouvel essai part tout seul. */
let again: ReturnType<typeof setTimeout> | undefined
export async function save(): Promise<void> {
  // Pas encore chargé : l'écran vide n'est pas un changement.
  if (!useStore.persist.hasHydrated() && !useDisk.getState().loadFailed) return
  clearTimeout(again)
  try {
    await disk.flush().catch(() => disk.flush())
    useDisk.setState({ saveFailed: false })
  } catch {
    useDisk.setState({ saveFailed: true })
    clearTimeout(again)
    again = setTimeout(() => void save(), 15_000)
  }
}

/** Voir openDisk().commit. Lève une erreur si le stockage refuse : rien n'a alors changé. */
export async function commitShared(...args: Parameters<typeof disk.commit>): Promise<Committed> {
  const result = await disk.commit(...args)
  if (result === 'ok') useDisk.setState({ saveFailed: false })
  return result
}

interface Setup { name: string; currency: string; income: number; payday: number; picks: string[] }

interface Store extends Data {
  start: (s: Setup) => void
  startDemo: () => void
  sync: () => void
  saveTx: (t: Tx) => void
  removeTx: (id: string) => void
  addRecurring: (r: Omit<Recurring, 'id' | 'nextMonth'>, from: string) => void
  saveRecurring: (r: Recurring) => void
  removeRecurring: (id: string) => void
  saveCategory: (c: Category) => void
  /** Supprime un budget ou une envie ; `shares` répartit son solde. */
  removeInto: (what: 'category' | 'goal', id: string, shares: Share[]) => void
  saveGoal: (g: Goal) => void
  removeGoal: (id: string) => void
  deposit: (goalId: string, amount: number) => void
  saveLoan: (l: Loan) => void
  removeLoan: (id: string, erase: boolean) => void
  /** `month` : c'est la mensualité de ce mois. */
  payLoan: (id: string, amount: number, date: string, month?: string) => void
  removePayment: (id: string, paymentId: string) => void
  patch: (p: Partial<Data>) => void
  reset: () => void
}

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]

export const useStore = create<Store>()(
  persist(
    (setState, getState) => ({
      ...empty,
      start: ({ name, currency, income, payday, picks }) => {
        const categories = [
          ...STARTERS.filter((s) => picks.includes(s.id)).map(({ share, ...c }) => ({ ...c, budget: nice(income * share) })),
          ...FALLBACK,
        ]
        const recurring: Recurring[] = income
          ? [{ id: uid(), type: 'income', amount: income, categoryId: 'salaire', note: 'Revenu du mois', day: payday, nextMonth: monthOf(today()) }]
          : []
        setState({ ready: true, name, currency, categories, recurring, txs: [], goals: [] })
        getState().sync()
      },
      startDemo: () => { setState({ ...demo(), ready: true }); getState().sync() },
      sync: () => {
        const { recurring, created } = postRecurring(getState().recurring, today(), getState().txs)
        if (recurring.some((r, i) => r !== getState().recurring[i])) setState((s) => ({ recurring, txs: [...s.txs, ...created] }))
      },
      saveTx: (t) => setState((s) => {
        // « Déjà payé » : même identifiant que l'opération automatique de ce mois, pour que deux appareils ne la comptent pas deux fois.
        const r = t.date === today() && !s.txs.some((x) => x.id === t.id) && s.recurring.find((x) => x.id === t.recurringId && x.nextMonth <= monthOf(t.date))
        const id = r ? `${r.id}:${r.nextMonth}` : t.id
        return { txs: upsert(s.txs, s.txs.some((x) => x.id === id) ? t : { ...t, id }) }
      }),
      removeTx: (id) => setState((s) => ({ txs: s.txs.filter((t) => t.id !== id) })),
      addRecurring: (r, from) => {
        setState((s) => ({ recurring: [...s.recurring, { ...r, id: uid(), nextMonth: from }] }))
        getState().sync()
      },
      // Un formulaire ouvert avant une synchronisation ne ramène pas en arrière ce qui est arrivé entre-temps.
      saveRecurring: (r) => {
        setState((s) => {
          const now = s.recurring.find((x) => x.id === r.id)
          return { recurring: upsert(s.recurring, now && now.nextMonth > r.nextMonth ? { ...r, nextMonth: now.nextMonth } : r) }
        })
        getState().sync()
      },
      removeRecurring: (id) => setState((s) => ({ recurring: s.recurring.filter((r) => r.id !== id) })),
      saveCategory: (c) => setState((s) => ({ categories: upsert(s.categories, c) })),
      removeInto: (what, id, shares) => setState((s) => removeInto(s, what, id, shares, today())),
      saveGoal: (g) => setState((s) => ({ goals: upsert(s.goals, { ...g, deposits: s.goals.find((x) => x.id === g.id)?.deposits ?? g.deposits }) })),
      removeGoal: (id) => setState((s) => ({ goals: archiveGoal(s.goals, id, false, today()) })),
      deposit: (goalId, amount) => setState((s) => ({
        goals: s.goals.map((g) => g.id === goalId ? { ...g, deposits: [...g.deposits, { id: uid(), amount, date: today() }] } : g),
      })),
      // Un formulaire ouvert avant une synchronisation n'efface pas les remboursements arrivés entre-temps.
      saveLoan: (l) => setState((s) => ({ loans: upsert(s.loans ?? [], { ...l, payments: s.loans?.find((x) => x.id === l.id)?.payments ?? l.payments }) })),
      removeLoan: (id, erase) => setState((s) => ({ loans: archiveLoan(s.loans ?? [], id, erase) })),
      payLoan: (id, amount, date, month) => setState((s) => ({ loans: s.loans?.map((l) => (l.id === id ? { ...l, payments: [...l.payments, payment(l, amount, date, month)] } : l)) })),
      removePayment: (id, paymentId) => setState((s) => ({ loans: s.loans?.map((l) => (l.id === id ? { ...l, payments: l.payments.filter((p) => p.id !== paymentId) } : l)) })),
      patch: (p) => setState(p),
      reset: () => setState({ ...empty }),
    }),
    {
      name: KEY,
      version: 1,
      onRehydrateStorage: () => (_, error) => { if (error) useDisk.setState({ loadFailed: true }) },
      // Une photo retirée dans un autre onglet est absente du disque : elle doit l'être ici aussi.
      merge: (saved, current) => (saved ? { ...current, avatar: undefined, loans: undefined, fixes: undefined, carry: undefined, ...saved } : current),
      storage: createJSONStorage(() => ({
        getItem: async (k) => { const text = (await get<string>(k, db)) ?? null; disk.loaded(text); return text },
        setItem: () => save(),
        removeItem: (k) => del(k, db),
      })),
    },
  ),
)

// Un autre onglet a enregistré : ses changements s'ajoutent à ceux d'ici. Reçu pendant le chargement, le message attend la fin.
tabs?.addEventListener('message', () => void save())
useStore.persist.onFinishHydration(() => void save())

function demo(): Omit<Data, 'ready'> {
  const now = monthOf(today())
  const budgets: Record<string, number> = { maison: 780, courses: 380, transport: 120, resto: 160, loisirs: 120, sante: 60, shopping: 150, abos: 45 }
  const txs: Tx[] = []
  const add = (month: string, day: number, categoryId: string, amount: number, note: string, type: Tx['type'] = 'expense') => {
    const date = dayInMonth(month, day)
    if (date <= today()) txs.push({ id: uid(), type, amount: Math.round(amount * 100), categoryId, date, note })
  }
  for (let i = 5; i >= 0; i--) {
    const m = addMonths(now, -i)
    const k = [1.05, 0.9, 1.12, 0.96, 1.2, 1][5 - i]
    if (i) {
      add(m, 1, 'salaire', 2350, 'Salaire', 'income'); add(m, 3, 'maison', 745, 'Loyer'); add(m, 8, 'abos', 13.99, 'Films en streaming')
      add(m, 28, 'abos', 19.99, 'Forfait mobile')
    }
    if (i === 3 || i === 1) add(m, 14, 'autres-revenus', 180, 'Vente vélo et livres', 'income')
    add(m, 2, 'courses', 62.4 * k, 'Marché du samedi'); add(m, 6, 'courses', 48.15 * k, 'Primeur et boulanger')
    add(m, 11, 'courses', 71.8 * k, 'Courses de la semaine'); add(m, 18, 'courses', 54.3 * k, 'Courses de la semaine'); add(m, 24, 'courses', 39.9 * k, 'Marché')
    add(m, 1, 'transport', 62, 'Pass du mois'); add(m, 13, 'transport', 24.6 * k, 'Train du week-end')
    add(m, 5, 'resto', 28.5 * k, 'Ramen avec Inès'); add(m, 12, 'resto', 42 * k, 'Anniversaire de Malik'); add(m, 19, 'resto', 36.8 * k, 'Brunch'); add(m, 23, 'resto', 44 * k, 'Dîner en ville')
    add(m, 9, 'loisirs', 24 * k, 'Cinéma'); add(m, 20, 'loisirs', 38 * k, 'Concert')
    add(m, 15, 'sante', 27.5, 'Pharmacie'); add(m, 16, 'shopping', 69 * k, 'Baskets'); add(m, 22, 'shopping', 41 * k, 'Lampe de bureau')
  }
  const r = (type: Tx['type'], amount: number, categoryId: string, note: string, day: number): Recurring => ({ id: uid(), type, amount, categoryId, note, day, nextMonth: now })
  const pay = (back: number, amount: number) => ({ id: uid(), amount, date: `${addMonths(now, -back)}-05` })
  const dep = (back: number, amount: number) => ({ id: uid(), amount, date: `${addMonths(now, -back)}-01` })
  return {
    name: '', currency: 'EUR', theme: 'auto', txs,
    categories: [...STARTERS.filter((c) => c.id in budgets).map(({ share: _, ...c }) => ({ ...c, budget: budgets[c.id] * 100 })), ...FALLBACK],
    recurring: [r('income', 235000, 'salaire', 'Salaire', 1), r('expense', 74500, 'maison', 'Loyer', 3), r('expense', 1399, 'abos', 'Films en streaming', 8), r('expense', 1999, 'abos', 'Forfait mobile', 28)],
    goals: [
      { id: uid(), name: 'Dix jours à Lisbonne', target: 140000, scene: 'voyage', tint: 'ciel', deadline: `${addMonths(now, 6)}-01`, deposits: [dep(4, 20000), dep(2, 25000), dep(1, 25000), dep(0, 15000)] },
      { id: uid(), name: 'Matelas de sécurité', target: 300000, scene: 'salaire', tint: 'pistache', deposits: [dep(5, 60000), dep(3, 40000), dep(0, 10000)] },
    ],
    loans: [
      { id: uid(), name: 'Crédit voiture', way: 'owe', total: 480000, start: `${addMonths(now, -4)}-01`, monthly: 20000, day: 27, payments: [pay(4, 20000), pay(3, 20000), pay(2, 20000), pay(1, 20000)] },
      { id: uid(), name: 'Prêt à Karim', way: 'lent', total: 15000, start: `${addMonths(now, -2)}-10`, payments: [pay(1, 5000)] },
    ],
  }
}

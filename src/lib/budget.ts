import { addMonths, dayInMonth, daysInMonth, monthOf } from './dates'
import type { Data, Goal, Recurring, Tx } from './types'

export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2)

const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((n, x) => n + f(x), 0)

/** Opération automatique d'un mois. Même identifiant sur tous les appareils : elle ne peut pas être doublée. */
export const autoTx = (r: Recurring, month: string): Tx => ({
  id: `${r.id}:${month}`, type: r.type, amount: r.amount, categoryId: r.categoryId,
  note: r.note, date: dayInMonth(month, r.day), recurringId: r.id,
})

/** Enregistre les opérations récurrentes échues, y compris celles des mois où l'app est restée fermée. */
export function postRecurring(recurring: Recurring[], today: string, txs: Tx[] = []): { recurring: Recurring[]; created: Tx[] } {
  const created: Tx[] = []
  const known = new Set(txs.map((t) => t.id))
  const next = recurring.map((r) => {
    let month = r.nextMonth
    while (dayInMonth(month, r.day) <= today) {
      const t = autoTx(r, month)
      if (!known.has(t.id)) created.push(t)
      month = addMonths(month, 1)
    }
    return month === r.nextMonth ? r : { ...r, nextMonth: month }
  })
  return { recurring: next, created }
}

/** Récurrentes encore attendues pendant ce mois. */
export const upcoming = (recurring: Recurring[], month: string) =>
  recurring.filter((r) => r.nextMonth <= month).sort((a, b) => a.day - b.day)

export const saved = (goal: Goal) => sum(goal.deposits, (d) => d.amount)

/** Un seul retour d'argent par envie, même demandé sur deux appareils. */
export const refundId = (goalId: string) => `${goalId}:rendu`

/** Retire une envie du tableau sans réécrire l'historique. `refund` rend l'argent au mois en cours. */
export function archiveGoal(goals: Goal[], id: string, refund: boolean, date: string): Goal[] {
  return goals.flatMap((g) => {
    if (g.id !== id) return [g]
    if (!g.deposits.length) return []
    const have = saved(g)
    const deposits = refund && have > 0 ? [...g.deposits, { id: refundId(g.id), amount: -have, date }] : g.deposits
    return [{ ...g, deposits, photo: undefined, done: true }]
  })
}

export function spentByCategory(txs: Tx[], month: string) {
  const map: Record<string, number> = {}
  for (const t of txs) {
    if (t.type === 'expense' && monthOf(t.date) === month) map[t.categoryId] = (map[t.categoryId] ?? 0) + t.amount
  }
  return map
}

export function summary(data: Pick<Data, 'txs' | 'recurring' | 'goals'>, month: string, today: string) {
  const list = data.txs.filter((t) => monthOf(t.date) === month)
  const income = sum(list.filter((t) => t.type === 'income'), (t) => t.amount)
  const spent = sum(list.filter((t) => t.type === 'expense'), (t) => t.amount)
  const putAside = sum(data.goals.flatMap((g) => g.deposits).filter((d) => monthOf(d.date) === month), (d) => d.amount)
  const current = month === monthOf(today)
  const due = current ? upcoming(data.recurring, month) : []
  const bills = sum(due.filter((r) => r.type === 'expense'), (r) => r.amount)
  const expected = sum(due.filter((r) => r.type === 'income'), (r) => r.amount)
  const left = income + expected - spent - putAside - bills
  const daysLeft = current ? daysInMonth(month) - Number(today.slice(8)) + 1 : 0
  return { income, spent, putAside, bills, expected, left, daysLeft, perDay: daysLeft ? Math.floor(left / daysLeft) : 0, current }
}

/** Opérations saisies au moins deux fois ces trois derniers mois, les plus fréquentes d'abord. */
export function habits(txs: Tx[], since: string, count = 4) {
  const map = new Map<string, { last: Tx; n: number }>()
  for (const t of txs) {
    if (!t.note || t.recurringId || t.date < since) continue
    const key = `${t.type}|${t.categoryId}|${t.note.toLowerCase()}`
    const h = map.get(key)
    map.set(key, { last: !h || t.date >= h.last.date ? t : h.last, n: (h?.n ?? 0) + 1 })
  }
  return [...map.values()].filter((h) => h.n > 1).sort((a, b) => b.n - a.n || b.last.date.localeCompare(a.last.date)).slice(0, count).map((h) => h.last)
}

export function history(txs: Tx[], lastMonth: string, count = 6) {
  return Array.from({ length: count }, (_, i) => {
    const month = addMonths(lastMonth, i - count + 1)
    const list = txs.filter((t) => monthOf(t.date) === month)
    return {
      month,
      income: sum(list.filter((t) => t.type === 'income'), (t) => t.amount),
      expense: sum(list.filter((t) => t.type === 'expense'), (t) => t.amount),
    }
  })
}

const isStr = (v: unknown): v is string => typeof v === 'string'
const isAmount = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0
const isDate = (v: unknown) => isStr(v) && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v)
const isType = (v: unknown) => v === 'expense' || v === 'income'

/** Contrôle une sauvegarde avant de remplacer les données. Lève une erreur si elle est abîmée. */
export function parseBackup(text: string): Omit<Data, 'ready'> {
  const d = JSON.parse(text)
  const lists = [d?.categories, d?.txs, d?.recurring, d?.goals]
  if (d?.app !== 'epingle' || !lists.every(Array.isArray)) throw new Error('format')
  const ids = new Set(d.categories.map((c: { id: unknown }) => c?.id))
  const ok =
    d.categories.every((c: any) => isStr(c?.id) && isStr(c.name) && isStr(c.scene) && isStr(c.tint) && isType(c.type) && isAmount(c.budget)) &&
    d.txs.every((t: any) => isStr(t?.id) && isType(t.type) && isAmount(t.amount) && ids.has(t.categoryId) && isDate(t.date) && isStr(t.note)) &&
    d.recurring.every((r: any) => isStr(r?.id) && isType(r.type) && isAmount(r.amount) && ids.has(r.categoryId) && isStr(r.note) &&
      Number.isInteger(r.day) && r.day >= 1 && r.day <= 31 && isDate(`${r.nextMonth}-01`) && r.nextMonth >= '2000-01') &&
    d.goals.every((g: any) => isStr(g?.id) && isStr(g.name) && isAmount(g.target) && isStr(g.scene) && isStr(g.tint) &&
      (g.photo === undefined || (isStr(g.photo) && g.photo.startsWith('data:image/'))) &&
      (g.deadline === undefined || isDate(g.deadline)) && (g.done === undefined || typeof g.done === 'boolean') &&
      Array.isArray(g.deposits) && g.deposits.every((x: any) => isStr(x?.id) && Number.isSafeInteger(x.amount) && isDate(x.date)))
  if (d.avatar !== undefined && !(isStr(d.avatar) && d.avatar.startsWith('data:image/'))) throw new Error('format')
  if (!ok || !/^[A-Z]{3}$/.test(d.currency)) throw new Error('format')
  return {
    name: isStr(d.name) ? d.name : '', avatar: d.avatar, currency: d.currency,
    theme: d.theme === 'light' || d.theme === 'dark' ? d.theme : 'auto',
    categories: d.categories, txs: d.txs, recurring: d.recurring, goals: d.goals,
  }
}

export function toCsv(data: Data) {
  const names = new Map(data.categories.map((c) => [c.id, c.name]))
  // L'apostrophe empêche un tableur d'exécuter une note qui commence comme une formule.
  const cell = (s: string) => `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`
  const rows = [...data.txs]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => [
      t.date, t.type === 'income' ? 'Revenu' : 'Dépense', cell(names.get(t.categoryId) ?? ''), cell(t.note),
      ((t.type === 'income' ? t.amount : -t.amount) / 100).toFixed(2).replace('.', ','),
    ].join(';'))
  return '\ufeff' + ['Date;Type;Catégorie;Note;Montant', ...rows].join('\r\n')
}

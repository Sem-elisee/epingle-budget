import { addMonths, dayInMonth, daysInMonth, monthOf } from './dates'
import type { Category, Data, Deposit, Goal, Loan, Recurring, Tx } from './types'

export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2)

const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((n, x) => n + f(x), 0)

/** Mois où une opération compte : celui choisi pour un revenu reçu en avance ou en retard, sinon celui de sa date. */
export const budgetMonth = (x: { date: string; month?: string }) => x.month ?? monthOf(x.date)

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
    if (r.wait) return r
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

/** Mois d'un revenu à confirmer, pas encore reçu, du plus ancien à `last` compris. */
export function waitingMonths(r: Recurring, last: string) {
  const list: string[] = []
  if (r.wait) for (let m = r.nextMonth; m <= last; m = addMonths(m, 1)) list.push(m)
  return list
}
/** Revenus attendus pour les mois d'avant `month`, et toujours pas reçus : chacun reste compté dans son mois. */
const late = (recurring: Recurring[], month: string) => sum(recurring, (r) => r.amount * waitingMonths(r, addMonths(month, -1)).length)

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

/** Argent transféré vers ce budget ce mois-ci. */
export const received = (c: Category, month: string) => (c.budget && c.extra?.month === month ? c.extra.amount : 0)
/** Reste d'un budget : son plafond, plus ce qu'il a reçu, moins ce qui est dépensé. Négatif : dépassé. */
export const leftIn = (c: Category, spent: number, month: string) => c.budget + received(c, month) - spent

/** Ce qui n'est pas encore dépensé dans un budget ce mois-ci, ou ce qui est de côté dans une envie. Jamais négatif. */
export function balance(data: Pick<Data, 'txs' | 'goals' | 'categories'>, what: 'category' | 'goal', id: string, month: string) {
  if (what === 'goal') return Math.max(0, saved(data.goals.find((g) => g.id === id) ?? { deposits: [] } as unknown as Goal))
  const c = data.categories.find((x) => x.id === id)
  return c?.budget ? Math.max(0, leftIn(c, spentByCategory(data.txs, month)[id] ?? 0, month)) : 0
}

/** Une part de l'argent de ce qu'on supprime. Ce qui n'est pas réparti reste dans le mois. */
export interface Share { kind: 'category' | 'goal'; id: string; amount: number }

/** Place libre : ce qui manque à une envie, ou de quoi remplir un budget jusqu'à son plafond, sans le dépasser. */
export function room(data: Pick<Data, 'txs' | 'goals' | 'categories'>, kind: Share['kind'], id: string, month: string) {
  if (kind === 'goal') { const g = data.goals.find((x) => x.id === id && !x.done); return g ? Math.max(0, g.target - saved(g)) : 0 }
  const c = data.categories.find((x) => x.id === id)
  return c?.budget ? Math.max(0, c.budget - leftIn(c, spentByCategory(data.txs, month)[id] ?? 0, month)) : 0
}

/** Supprime un budget ou une envie, et répartit son solde. Les mois passés ne changent pas. */
export function removeInto<T extends Pick<Data, 'txs' | 'goals' | 'categories' | 'recurring'>>(data: T, what: Share['kind'], id: string, shares: Share[], today: string) {
  const month = monthOf(today)
  // Dernière garde : ni plus que le solde, ni plus que la place libre.
  let rest = balance(data, what, id, month)
  const given = shares.filter((x) => x.id !== id).map((x) => { const amount = Math.max(0, Math.min(x.amount, rest, room(data, x.kind, x.id, month))); rest -= amount; return { ...x, amount } })
  const part = (kind: Share['kind'], to: string) => sum(given.filter((x) => x.kind === kind && x.id === to), (x) => x.amount)
  let { categories, goals, txs, recurring } = data
  if (what === 'goal') goals = archiveGoal(goals, id, true, today)
  else {
    // Les opérations sont conservées et rangées dans « Divers ».
    const move = <X extends { categoryId: string }>(x: X) => (x.categoryId === id ? { ...x, categoryId: 'autre' } : x)
    categories = categories.filter((c) => c.id !== id)
    txs = txs.map(move)
    recurring = recurring.map(move)
  }
  // Même identifiant sur deux appareils : le transfert ne compte qu'une fois.
  goals = goals.map((g) => { const amount = part('goal', g.id); return amount ? { ...g, deposits: [...g.deposits, { id: `${id}:transfert`, amount, date: today }] } : g })
  categories = categories.map((c) => { const amount = part('category', c.id); return amount ? { ...c, extra: { month, amount: amount + (c.extra?.month === month ? c.extra.amount : 0) } } : c })
  return { categories, goals, txs, recurring }
}

// ---- Crédits

export const paid = (l: Loan) => sum(l.payments, (p) => p.amount)
/** Ce qui reste à rembourser. Deux appareils peuvent avoir payé en même temps : jamais moins que zéro. */
export const owing = (l: Loan) => Math.max(0, l.total - paid(l))
export const loanDay = (l: Loan, month: string) => dayInMonth(month, l.day ?? 31)

/** Part de la mensualité pas encore réglée ce mois-ci. Ce qui a déjà été versé dans le mois, même en plusieurs fois, en est retiré. */
export function installment(l: Loan, month: string) {
  if (l.done || !l.monthly || loanDay(l, month) < l.start) return 0
  return Math.min(owing(l), Math.max(0, l.monthly - sum(l.payments.filter((p) => monthOf(p.date) === month), (p) => p.amount)))
}

/** Mensualité réglée d'un geste : même identifiant sur deux appareils, elle n'est comptée qu'une fois. */
export function payment(l: Loan, amount: number, date: string, month?: string): Deposit {
  const id = `${l.id}:${month}`
  return { id: month && !l.payments.some((p) => p.id === id) ? id : uid(), amount, date }
}

/** Retire un crédit du tableau. `erase` l'efface aussi des mois passés ; sinon ce qui a été payé y reste. */
export const archiveLoan = (loans: Loan[], id: string, erase: boolean): Loan[] =>
  loans.flatMap((l) => (l.id !== id ? [l] : erase || (!l.payments.length && !l.moved) ? [] : [{ ...l, done: true }]))

/** Entrées et sorties d'argent dues aux crédits, comme des opérations. Elles ne sont ni un revenu ni une dépense de budget. */
export interface LoanTx extends Tx { loanId: string }
export const LOAN = 'credit:'
export function loanTxs(loans: Loan[] = []): LoanTx[] {
  return loans.flatMap((l) => {
    const line = (id: string, out: boolean, amount: number, date: string, kind: string): LoanTx =>
      ({ id: `${LOAN}${l.id}:${id}`, type: out ? 'expense' : 'income', amount, categoryId: LOAN + kind, date, note: l.name, loanId: l.id })
    return [
      ...(l.moved ? [line('depart', l.way === 'lent', l.moved, l.start, l.way === 'lent' ? 'prete' : 'recu')] : []),
      ...l.payments.map((p) => line(p.id, l.way === 'owe', p.amount, p.date, 'rembourse')),
    ]
  })
}
/** Nom affiché à la place d'une catégorie. */
export const LOAN_NAMES: Record<string, string> = { [LOAN + 'rembourse']: 'Remboursement', [LOAN + 'recu']: 'Argent emprunté', [LOAN + 'prete']: 'Argent prêté' }
const net = (list: Tx[]) => sum(list, (t) => (t.type === 'income' ? t.amount : -t.amount))

export function spentByCategory(txs: Tx[], month: string) {
  const map: Record<string, number> = {}
  for (const t of txs) {
    if (t.type === 'expense' && monthOf(t.date) === month) map[t.categoryId] = (map[t.categoryId] ?? 0) + t.amount
  }
  return map
}

type Money = Pick<Data, 'txs' | 'recurring' | 'goals' | 'loans' | 'fixes' | 'carry'>

/** Argent qu'on devrait vraiment avoir aujourd'hui, hors envies : tout ce qui est entré moins tout ce qui est sorti. */
export function inHand(data: Money, today: string) {
  const from = data.carry === false ? monthOf(today) : ''
  const past = <T extends { date: string; month?: string }>(list: T[] = []) => list.filter((x) => x.date <= today && budgetMonth(x) >= from)
  const total = (list: Deposit[]) => sum(list, (d) => d.amount)
  return net(past(data.txs)) + net(past(loanTxs(data.loans))) - total(past(data.goals.flatMap((g) => g.deposits))) + total(past(data.fixes))
}

/** Aligne le calcul sur l'argent réel. Une correction par jour : deux appareils corrigés le même jour ne comptent pas double. */
export function correct(data: Money, real: number, today: string): Deposit[] {
  const id = `correction:${today}`
  const amount = (data.fixes?.find((f) => f.id === id)?.amount ?? 0) + real - inHand(data, today)
  return [...(data.fixes ?? []).filter((f) => f.id !== id), ...(amount ? [{ id, amount, date: today }] : [])]
}

export interface Bill { id: string; name: string; amount: number; date: string }
/** À rappeler : ce qui tombe aujourd'hui ou demain, même le mois prochain, et les mensualités en retard ce mois-ci. */
export function reminders(data: Money & Pick<Data, 'categories'>, today: string, tomorrow: string): Bill[] {
  const list: Bill[] = []
  for (const month of new Set([monthOf(today), monthOf(tomorrow)])) {
    for (const r of data.recurring) {
      const date = dayInMonth(month, r.day)
      if (r.type === 'expense' && r.nextMonth <= month && (date === today || date === tomorrow)) list.push({ id: r.id, name: r.note || data.categories.find((c) => c.id === r.categoryId)?.name || 'Facture', amount: r.amount, date })
    }
    for (const l of data.loans ?? []) {
      const date = loanDay(l, month), amount = l.way === 'owe' && date <= tomorrow ? installment(l, month) : 0
      if (amount) list.push({ id: l.id, name: l.name, amount, date })
    }
  }
  return list.sort((a, b) => a.date.localeCompare(b.date))
}

/** Mensualités à payer encore attendues. Celles qu'on me doit n'y sont pas : cet argent ne compte qu'une fois reçu. */
const loanBills = (data: Money, month: string) => sum((data.loans ?? []).filter((l) => l.way === 'owe'), (l) => installment(l, month))

/**
 * Ce qui restait à la fin du mois d'avant, report du mois précédent compris : c'est la somme de tout ce qui est entré et sorti avant ce mois.
 * Calculé, jamais enregistré : corriger un mois passé corrige aussi les suivants.
 */
export function carried(data: Money, month: string, today: string) {
  if (data.carry === false) return 0
  const before = <T extends { date: string; month?: string }>(list: T[]) => list.filter((x) => budgetMonth(x) < month)
  const real = net(before(data.txs)) + net(before(loanTxs(data.loans))) + sum(before(data.fixes ?? []), (d) => d.amount) - sum(before(data.goals.flatMap((g) => g.deposits)), (d) => d.amount)
  const now = monthOf(today)
  if (month <= now) return real + late(data.recurring, month)
  // Mois à venir : les échéances du mois en cours seront passées d'ici là.
  return real + late(data.recurring, now) + sum(upcoming(data.recurring, now), (r) => (r.type === 'income' ? r.amount : -r.amount)) - loanBills(data, now)
}

/** `left` = carry + fix + income + expected - spent - putAside - bills + loans. */
export function summary(data: Money, month: string, today: string) {
  const list = data.txs.filter((t) => budgetMonth(t) === month)
  const income = sum(list.filter((t) => t.type === 'income'), (t) => t.amount)
  const spent = sum(list.filter((t) => t.type === 'expense'), (t) => t.amount)
  const putAside = sum(data.goals.flatMap((g) => g.deposits).filter((d) => monthOf(d.date) === month), (d) => d.amount)
  const current = month === monthOf(today)
  // Un revenu en retard reste attendu dans son mois, même passé.
  const due = current ? upcoming(data.recurring, month) : month < monthOf(today) ? data.recurring.filter((r) => r.wait && r.nextMonth <= month) : []
  const bills = sum(due.filter((r) => r.type === 'expense'), (r) => r.amount) + (current ? loanBills(data, month) : 0)
  const expected = sum(due.filter((r) => r.type === 'income'), (r) => r.amount)
  const loans = net(loanTxs(data.loans).filter((t) => monthOf(t.date) === month))
  const carry = carried(data, month, today)
  const fix = sum((data.fixes ?? []).filter((d) => monthOf(d.date) === month), (d) => d.amount)
  const left = carry + fix + income + expected - spent - putAside - bills + loans
  const daysLeft = current ? daysInMonth(month) - Number(today.slice(8)) + 1 : 0
  return { income, spent, putAside, bills, expected, loans, carry, fix, left, daysLeft, perDay: daysLeft ? Math.floor(left / daysLeft) : 0, current }
}

/** Mois à résumer, du plus récent au premier qui contient quelque chose. */
export function monthsWithData(data: Money, today: string) {
  const now = monthOf(today)
  const dates = [...data.txs, ...data.goals.flatMap((g) => g.deposits), ...loanTxs(data.loans), ...(data.fixes ?? [])].map(budgetMonth)
  const first = dates.reduce((a, b) => (b < a ? b : a), now)
  const list = dates.length ? [now] : []
  while (list.length && list[list.length - 1] > first) list.push(addMonths(list[list.length - 1], -1))
  return list
}

/** Un mois en trois montants : `had` - `spent` + `other` = `left`. `other` : envies, crédits et factures à payer. */
export function recap(data: Money, month: string, today: string) {
  const s = summary(data, month, today)
  return { ...s, month, income: s.income + s.expected, had: s.carry + s.fix + s.income + s.expected, other: s.loans - s.putAside - s.bills }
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
    const list = txs.filter((t) => budgetMonth(t) === month)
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
    d.categories.every((c: any) => isStr(c?.id) && isStr(c.name) && isStr(c.scene) && isStr(c.tint) && isType(c.type) && isAmount(c.budget) &&
      (c.extra === undefined || (isAmount(c.extra?.amount) && isDate(`${c.extra.month}-01`)))) &&
    d.txs.every((t: any) => isStr(t?.id) && isType(t.type) && isAmount(t.amount) && ids.has(t.categoryId) && isDate(t.date) && isStr(t.note) && (t.month === undefined || isDate(`${t.month}-01`))) &&
    d.recurring.every((r: any) => isStr(r?.id) && isType(r.type) && isAmount(r.amount) && ids.has(r.categoryId) && isStr(r.note) &&
      Number.isInteger(r.day) && r.day >= 1 && r.day <= 31 && isDate(`${r.nextMonth}-01`) && r.nextMonth >= '2000-01' && (r.wait === undefined || r.wait === true)) &&
    d.goals.every((g: any) => isStr(g?.id) && isStr(g.name) && isAmount(g.target) && isStr(g.scene) && isStr(g.tint) &&
      (g.photo === undefined || (isStr(g.photo) && g.photo.startsWith('data:image/'))) &&
      (g.deadline === undefined || isDate(g.deadline)) && (g.done === undefined || typeof g.done === 'boolean') &&
      Array.isArray(g.deposits) && g.deposits.every((x: any) => isStr(x?.id) && Number.isSafeInteger(x.amount) && isDate(x.date)))
  const loansOk = d.loans === undefined || (Array.isArray(d.loans) && d.loans.every((l: any) => isStr(l?.id) && isStr(l.name) && (l.way === 'owe' || l.way === 'lent') &&
    isAmount(l.total) && isDate(l.start) && (l.deadline === undefined || isDate(l.deadline)) && (l.monthly === undefined || isAmount(l.monthly)) &&
    (l.moved === undefined || isAmount(l.moved)) && (l.day === undefined || (Number.isInteger(l.day) && l.day >= 1 && l.day <= 31)) &&
    (l.done === undefined || typeof l.done === 'boolean') &&
    Array.isArray(l.payments) && l.payments.every((x: any) => isStr(x?.id) && isAmount(x.amount) && isDate(x.date))))
  if (!loansOk || (d.carry !== undefined && typeof d.carry !== 'boolean')) throw new Error('format')
  if (d.fixes !== undefined && !(Array.isArray(d.fixes) && d.fixes.every((x: any) => isStr(x?.id) && Number.isSafeInteger(x.amount) && isDate(x.date)))) throw new Error('format')
  if (d.avatar !== undefined && !(isStr(d.avatar) && d.avatar.startsWith('data:image/'))) throw new Error('format')
  if (!ok || !/^[A-Z]{3}$/.test(d.currency)) throw new Error('format')
  return {
    name: isStr(d.name) ? d.name : '', avatar: d.avatar, currency: d.currency,
    theme: d.theme === 'light' || d.theme === 'dark' ? d.theme : 'auto',
    categories: d.categories, txs: d.txs, recurring: d.recurring, goals: d.goals,
    loans: d.loans?.length ? d.loans : undefined, fixes: d.fixes?.length ? d.fixes : undefined, carry: d.carry === false ? false : undefined,
  }
}

export function toCsv(data: Data) {
  const names = new Map([...data.categories.map((c) => [c.id, c.name] as const), ...Object.entries(LOAN_NAMES), ['correction', 'Correction']])
  // L'apostrophe empêche un tableur d'exécuter une note qui commence comme une formule.
  const cell = (s: string) => `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`
  const fixes = (data.fixes ?? []).map((f): Tx => ({ id: f.id, type: f.amount > 0 ? 'income' : 'expense', amount: Math.abs(f.amount), categoryId: 'correction', date: f.date, note: 'Correction du reste' }))
  const rows = [...data.txs, ...loanTxs(data.loans), ...fixes]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => [
      t.date, t.type === 'income' ? 'Revenu' : 'Dépense', cell(names.get(t.categoryId) ?? ''), cell(t.note),
      ((t.type === 'income' ? t.amount : -t.amount) / 100).toFixed(2).replace('.', ','), budgetMonth(t),
    ].join(';'))
  return '\ufeff' + ['Date;Type;Catégorie;Note;Montant;Compte pour', ...rows].join('\r\n')
}

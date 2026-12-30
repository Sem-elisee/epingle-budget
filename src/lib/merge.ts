import { autoTx, parseBackup, refundId } from './budget'
import { addMonths } from './dates'
import type { Category, Data, Goal, Loan, Recurring, Tx } from './types'

/** Ce qui est commun à tous les appareils reliés. Le thème reste propre à chacun. */
export type Shared = Omit<Data, 'ready' | 'theme'>

/** Tous les champs sont écrits, même absents : sans cela, l'écran garderait l'ancienne valeur. */
export const pickShared = ({ name, avatar, currency, categories, txs, recurring, goals, loans, fixes, carry }: Shared): Shared =>
  ({ name, avatar, currency, categories, txs, recurring, goals, loans: loans?.length ? loans : undefined, fixes: fixes?.length ? fixes : undefined, carry: carry === false ? false : undefined })

/** Contenu qu'une version d'avant 1.14 effacerait sans le savoir. */
export const hasNew = (d: Shared) => !!d.loans?.length || !!d.fixes?.length || d.carry === false

/** Contenu qu'une version d'avant 1.15 compterait dans le mauvais mois, ou enregistrerait avant qu'il soit reçu. */
export const hasShifted = (d: Shared) => d.txs.some((t) => t.month) || d.recurring.some((r) => r.wait)

type Item = { id: string }
type Obj = Record<string, unknown>

/** Égalité de contenu : l'ordre des champs ne compte pas, un champ absent vaut undefined. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) return a.length === (b as unknown[]).length && a.every((x, i) => same(x, (b as unknown[])[i]))
  for (const k in a) if (!same((a as Obj)[k], (b as Obj)[k])) return false
  for (const k in b) if ((a as Obj)[k] === undefined && (b as Obj)[k] !== undefined) return false
  return true
}

/** Changé d'un seul côté : ce côté gagne. Des deux côtés : l'appareil qui fusionne gagne. */
const pick = <T,>(base: T | undefined, local: T, remote: T): T => (same(local, base) || same(local, remote) ? remote : local)

/** Fusion champ par champ. Le type et la catégorie vont ensemble : séparés, ils pourraient se contredire. */
function mergeFields<T extends Item>(base: T | undefined, local: T, remote: T): T {
  const [b, l, r] = [base, local, remote] as unknown as (Obj | undefined)[]
  const out: Obj = {}
  for (const k of new Set([...Object.keys(r!), ...Object.keys(l!)])) {
    const v = pick(b?.[k], l![k], r![k])
    if (v !== undefined) out[k] = v
  }
  if ('categoryId' in l! && 'type' in l!) {
    const kind = (x?: Obj) => x && [x.type, x.categoryId]
    ;[out.type, out.categoryId] = pick(kind(b), kind(l)!, kind(r)!)!
  }
  return out as unknown as T
}

const byId = <T extends Item>(list: T[]) => new Map(list.map((x) => [x.id, x]))

/** Modifié d'un côté et supprimé de l'autre : on garde. `touched` dit ce qui compte comme une modification. */
function mergeList<T extends Item>(base: T[], local: T[], remote: T[], join = mergeFields<T>, touched = (now: T, before: T) => !same(now, before)): T[] {
  const [inBase, inLocal, inRemote] = [byId(base), byId(local), byId(remote)]
  const kept = (x: T) => { const before = inBase.get(x.id); return !before || touched(x, before) }
  // L'ordre de la copie en ligne fait foi ; un ajout local garde sa place après son voisin.
  const after = new Map<string | undefined, T[]>()
  let near: string | undefined
  for (const x of local) {
    if (inRemote.has(x.id)) near = x.id
    else if (kept(x)) after.set(near, [...(after.get(near) ?? []), x])
  }
  const out = after.get(undefined) ?? []
  for (const r of remote) {
    const l = inLocal.get(r.id)
    if (l) out.push(join(inBase.get(r.id), l, r))
    else if (kept(r)) out.push(r)
    const more = after.get(r.id)
    if (more) out.push(...more)
  }
  return out
}

const mergeGoal = (b: Goal | undefined, l: Goal, r: Goal): Goal =>
  ({ ...mergeFields(b, l, r), deposits: mergeList(b?.deposits ?? [], l.deposits, r.deposits) })

const mergeLoan = (b: Loan | undefined, l: Loan, r: Loan): Loan =>
  ({ ...mergeFields(b, l, r), payments: mergeList(b?.payments ?? [], l.payments, r.payments) })

function mergeRecurring(b: Recurring | undefined, l: Recurring, r: Recurring): Recurring {
  const both = b && l.nextMonth !== b.nextMonth && r.nextMonth !== b.nextMonth
  return { ...mergeFields(b, l, r), ...((both || !b) && { nextMonth: l.nextMonth > r.nextMonth ? l.nextMonth : r.nextMonth }) }
}
/**
 * Ce qui compte comme une modification face à une suppression faite ailleurs.
 * Entrer dans « autre », ou en sortir vers un budget absent de l'état commun, suit la suppression ou le retour d'un budget : pas un choix.
 * Avancer au mois suivant non plus : une répétition arrêtée ailleurs reste arrêtée.
 */
function touchedSince(base: Shared) {
  const cats = byId(base.categories)
  return <T extends { categoryId: string }>(now: T, before: T) => {
    const moved = now.categoryId === 'autre' || (before.categoryId === 'autre' && !cats.has(now.categoryId))
    return !same({ ...now, nextMonth: '', ...(moved && { categoryId: '' }) }, { ...before, nextMonth: '', ...(moved && { categoryId: '' }) })
  }
}

/**
 * Mois traités des deux côtés depuis le dernier état commun : l'opération automatique est ajoutée à cet état.
 * Supprimée d'un côté, elle ne revient donc pas par l'autre ; corrigée d'un côté, la correction gagne.
 */
function posted(base: Shared, local: Shared, remote: Shared): Tx[] {
  const [l, r] = [byId(local.recurring), byId(remote.recurring)]
  const known = byId(base.txs)
  const out: Tx[] = []
  for (const b of base.recurring) {
    const [x, y] = [l.get(b.id)?.nextMonth, r.get(b.id)?.nextMonth]
    if (!x || !y) continue
    const end = x < y ? x : y
    for (let m = b.nextMonth, n = 0; m < end && n < 1200; m = addMonths(m, 1), n++) {
      const t = autoTx(b, m)
      if (!known.has(t.id)) out.push(t)
    }
  }
  return out
}

const OTHER: Category = { id: 'autre', name: 'Divers', scene: 'autre', tint: 'citron', type: 'expense', budget: 0 }

/** Catégorie supprimée d'un côté : ses opérations y sont passées dans « autre ». Ce n'est pas un choix fait opération par opération. */
function unfile(side: Shared, base: Shared): Shared {
  const cats = byId(side.categories)
  const gone = base.categories.filter((c) => !cats.has(c.id))
  if (!gone.length) return side
  const lost = byId(gone)
  const back = <T extends Item & { categoryId: string }>(list: T[], before: T[]) => {
    const was = byId(before)
    return list.map((x) => {
      const id = was.get(x.id)?.categoryId
      return x.categoryId === 'autre' && id && lost.has(id) ? { ...x, categoryId: id } : x
    })
  }
  return { ...side, txs: back(side.txs, base.txs), recurring: back(side.recurring, base.recurring) }
}

/** Deux éléments différents sous le même identifiant (ancienne sauvegarde retouchée) : aucun n'est perdu. */
function unique<T extends Item>(list: T[]): T[] {
  const ids = new Set(list.map((x) => x.id))
  if (ids.size === list.length) return list
  const seen = new Set<string>()
  return list.map((x) => {
    let { id } = x
    for (let n = 2; seen.has(id) || (id !== x.id && ids.has(id)); n++) id = `${x.id}~${n}`
    seen.add(id)
    return id === x.id ? x : { ...x, id }
  })
}

/** Remet d'aplomb sans rien perdre : identifiants uniques, catégories existantes, argent d'une envie retirée entièrement rendu. */
export function tidy(d: Shared): Shared {
  let categories = unique(d.categories)
  const ids = new Set(categories.map((c) => c.id))
  let orphans = false
  const file = <T extends { categoryId: string }>(x: T): T => {
    if (ids.has(x.categoryId)) return x
    orphans = true
    return { ...x, categoryId: 'autre' }
  }
  const [txs, recurring] = [unique(d.txs).map(file), unique(d.recurring).map(file)]
  if (orphans && !ids.has('autre')) categories = [...categories, OTHER]
  const goals = unique(d.goals).map((g) => {
    // Retrait annulé : l'argent rendu revient dans l'envie, même si son montant avait été ajusté entre-temps.
    const deposits = unique(!g.done && g.deposits.some((x) => x.id === refundId(g.id)) ? g.deposits.filter((x) => x.id !== refundId(g.id)) : g.deposits)
    const refund = g.done && deposits.find((x) => x.id === refundId(g.id))
    if (!refund) return deposits === g.deposits ? g : { ...g, deposits }
    const amount = -deposits.reduce((n, x) => (x === refund ? n : n + x.amount), 0)
    return refund.amount === amount && deposits === g.deposits ? g : { ...g, deposits: deposits.map((x) => (x === refund ? { ...x, amount } : x)) }
  })
  const loans = d.loans?.length ? unique(d.loans).map((l) => { const payments = unique(l.payments); return payments === l.payments ? l : { ...l, payments } }) : undefined
  return { ...d, categories, txs, recurring, goals, loans, fixes: d.fixes?.length ? unique(d.fixes) : undefined }
}

/** Fusion à trois : `common` est le dernier état commun, `local` cet appareil, `remote` la copie en ligne. */
export function merge(common: Shared, local: Shared, remote: Shared): Shared {
  const base = { ...common, txs: [...common.txs, ...posted(common, local, remote)] }
  const l = unfile(tidy(local), base)
  const r = unfile(remote, base)
  const touched = touchedSince(base)
  return tidy({
    name: pick(base.name, l.name, r.name),
    avatar: pick(base.avatar, l.avatar, r.avatar),
    currency: pick(base.currency, l.currency, r.currency),
    categories: mergeList(base.categories, l.categories, r.categories),
    txs: mergeList(base.txs, l.txs, r.txs, mergeFields, touched),
    recurring: mergeList(base.recurring, l.recurring, r.recurring, mergeRecurring, touched),
    goals: mergeList(base.goals, l.goals, r.goals, mergeGoal),
    loans: mergeList(base.loans ?? [], l.loans ?? [], r.loans ?? [], mergeLoan),
    fixes: mergeList(base.fixes ?? [], l.fixes ?? [], r.fixes ?? []),
    carry: pick(base.carry, l.carry, r.carry),
  })
}

/** Annule ce qui a changé entre `before` et `after`, et garde tout ce qui est arrivé depuis. */
export function revert(before: Shared, after: Shared, now: Shared): Shared {
  // Supprimé ailleurs depuis : annuler une autre action ne le ramène pas.
  const alive = <T extends Item>(was: T[], then: T[], today: T[]) => {
    const [t, n] = [byId(then), byId(today)]
    return was.filter((x) => !t.has(x.id) || n.has(x.id))
  }
  const [then, today] = [byId(after.goals), byId(now.goals)]
  const [thenL, todayL] = [byId(after.loans ?? []), byId(now.loans ?? [])]
  return merge(after, {
    ...before,
    categories: alive(before.categories, after.categories, now.categories),
    txs: alive(before.txs, after.txs, now.txs),
    recurring: alive(before.recurring, after.recurring, now.recurring),
    goals: alive(before.goals, after.goals, now.goals).map((g) => ({ ...g, deposits: alive(g.deposits, then.get(g.id)?.deposits ?? [], today.get(g.id)?.deposits ?? []) })),
    loans: alive(before.loans ?? [], after.loans ?? [], now.loans ?? []).map((l) => ({ ...l, payments: alive(l.payments, thenL.get(l.id)?.payments ?? [], todayL.get(l.id)?.payments ?? []) })),
    fixes: alive(before.fixes ?? [], after.fixes ?? [], now.fixes ?? []),
  }, now)
}

/** Mêmes contrôles qu'une sauvegarde. Un jeu sans aucune catégorie n'est pas un budget : c'est une perte. */
export function isValid(d: Shared): boolean {
  try { return parseBackup(JSON.stringify({ app: 'epingle', ...d })).categories.length > 0 } catch { return false }
}

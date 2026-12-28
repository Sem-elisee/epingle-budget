import { merge, pickShared, same, type Shared } from './merge'
import type { Data } from './types'

/**
 * Un onglet face au disque partagé avec les autres. L'onglet retient ce qu'il a lu ou écrit en dernier : ce qui diffère
 * à l'écran est son propre changement, ce qui diffère sur le disque est celui d'un autre onglet. Rien n'est jamais écrasé à l'aveugle.
 */
export interface DiskPorts<S extends Data> {
  /** Une seule transaction : `job` reçoit les données et l'entrée `key` du disque, et rend ce qu'il faut écrire. Tout passe, ou rien. */
  transact: (key: string | null, job: (disk: string | null, entry: unknown) => Puts | null) => Promise<void>
  /** Ce qui est à l'écran maintenant. Un changement donne toujours un autre objet. */
  state: () => S
  /** Affiche des données venues d'ailleurs. `merged` : elles viennent d'une synchronisation. */
  apply: (d: Partial<Data>, merged: boolean) => void
  /** Le disque a changé : les autres onglets doivent le relire. */
  told: () => void
}
export interface Puts { data?: string; entries?: [key: string, value: unknown][] }
export type Committed = 'ok' | 'gone' | 'stale'

const EMPTY: Shared = { name: '', avatar: undefined, currency: 'EUR', categories: [], txs: [], recurring: [], goals: [] }

const pickData = (d: Data): Data => ({ ready: d.ready, theme: d.theme, ...pickShared(d) })
export const toText = (d: Data) => JSON.stringify({ state: pickData(d), version: 1 })
function fromText(text: string | null): Data | null {
  try { return text ? pickData({ ready: false, theme: 'auto', ...EMPTY, ...JSON.parse(text).state }) : null } catch { return null }
}

/** Fusion entre onglets. « Repartir de zéro » dans l'un vaut pour tous. */
function reconcile(base: Data | null, screen: Data, disk: Data | null): Data {
  if (!disk) return screen
  const now = pickData(screen)
  if (base && same(now, base)) return disk
  if (!now.ready) return base?.ready ? now : disk
  if (!disk.ready) return base?.ready ? disk : now
  return { ready: true, theme: now.theme === base?.theme ? disk.theme : now.theme, ...merge(base?.ready ? pickShared(base) : EMPTY, pickShared(now), pickShared(disk)) }
}

export function openDisk<S extends Data>(p: DiskPorts<S>) {
  /** Dernier contenu du disque connu de cet onglet et compris dans l'écran. */
  let known: string | null = null
  /** Compte ce qui a été reçu d'un autre onglet. */
  let received = 0
  let line: Promise<unknown> = Promise.resolve()
  const inLine = <T,>(job: () => Promise<T>): Promise<T> => {
    const run = line.then(job)
    line = run.catch(() => {})
    return run
  }

  /** L'écran suit le disque, sans perdre ce qui a été saisi pendant la transaction. */
  function settle(before: S, target: Data, merged: boolean) {
    const now = p.state()
    if (target !== before) p.apply(now === before ? target : reconcile(pickData(before), now, target), merged)
  }

  async function once() {
    let now!: S, target!: Data, value: string | null = null, wrote = false
    await p.transact(null, (disk) => {
      now = target = p.state()
      wrote = false
      value = disk
      if (disk !== known) target = reconcile(fromText(known), now, fromText(disk))
      // Un écran vide ne remplace que des données lisibles, effacées exprès ici. Jamais un disque vide ou abîmé.
      if (!target.ready && !fromText(known)?.ready) return null
      const text = toText(target)
      if (text === disk || (disk !== known && same(fromText(disk), pickData(target)))) return null
      value = text
      wrote = true
      return { data: text }
    })
    if (target !== now) received++
    known = value
    settle(now, target, false)
    if (wrote) p.told()
  }

  let next: Promise<void> | null = null
  return {
    /** À appeler quand l'écran vient d'être rempli depuis ce texte. */
    loaded: (text: string | null) => { known = text },
    /** Enregistre les changements de cet onglet et reçoit ceux des autres. */
    flush: (): Promise<void> => next ??= inLine(() => { next = null; return once() }),
    /**
     * Enregistre ensemble l'état de la synchronisation et les données : une coupure ne peut pas laisser l'un sans l'autre,
     * ce qui ferait passer des opérations reçues pour des suppressions. `next` remplace les données affichées au moment de l'appel.
     * 'gone' : `guard` a refusé (appareil délié), ou tout vient d'être effacé. 'stale' : un autre onglet a écrit, il faut flush() puis recommencer.
     */
    commit(key: string, entry: unknown, guard: (current: any) => boolean, next?: Shared, more: Puts['entries'] = []): Promise<Committed> {
      const before = p.state()
      const then = received
      return inLine(async () => {
        let result: Committed = 'ok', now!: S, target!: Data, value: string | null = null, wrote = false
        await p.transact(key, (disk, current) => {
          now = target = p.state()
          wrote = false
          if (!guard(current) || (before.ready && !now.ready)) { result = 'gone'; return null }
          // Reçu pendant l'attente : `entry` a été calculée sans, elle le ferait passer pour un changement d'ici.
          if (disk !== known || received !== then) { result = 'stale'; return null }
          result = 'ok'
          if (next) target = { ...pickData(now), ready: true, ...(now === before || !before.ready ? next : merge(pickShared(before), pickShared(now), next)) }
          value = toText(target)
          wrote = value !== disk
          return { entries: [[key, entry], ...more], ...(wrote && { data: value }) }
        })
        if (result !== 'ok') return result
        known = value
        settle(now, target, true)
        if (wrote) p.told()
        return result
      })
    },
  }
}

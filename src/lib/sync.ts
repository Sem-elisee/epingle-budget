import { del, get, set } from 'idb-keyval'
import { create } from 'zustand'
import { SYNC_KEY, SYNC_URL } from '../sync-config'
import { CODE, syncOnce, type Link, type Ports } from './engine'
import { isValid, pickShared, same, tidy, type Shared } from './merge'
import { applying, commitShared, db, save, useDisk, useStore } from './store'
import { detachCode, shareCode, useLock } from './lock'
import { hideToast } from './toast'
import type { Tx } from './types'
import { cancelBox, checkCode, giveCode, takeCode, type Slot } from './pairing'
import { connect, deriveKeys, newSecret, open, seal, SyncError, type SyncErrorCode } from './vault'

export { checkCode } from './pairing'
export { SyncError, type SyncErrorCode } from './vault'

/** État affiché dans Réglages. `off` : appareil non relié. */
export type SyncStatus = 'off' | 'idle' | 'busy' | 'offline' | 'paused' | 'stopped' | 'update' | 'error'
/** `reason` : cause, quand status est error, paused, stopped ou update. */
export interface SyncState { linked: boolean; status: SyncStatus; reason: SyncErrorCode | null; lastSync: number | null }
export const useSync = create<SyncState>()(() => ({ linked: false, status: 'off', reason: null, lastSync: null }))

const env = import.meta.env
const url: string = env.VITE_SYNC_URL || SYNC_URL
const key: string = env.VITE_SYNC_KEY || SYNC_KEY
/** Faux tant que l'espace en ligne n'est pas configuré : l'interface n'affiche alors rien. */
export const syncAvailable = !!url && !!key

const LINK = 'epingle-lien'
const DEVICE = 'epingle-appareil'
const BOX = 'epingle-code-en-cours'
const COPIES = 'epingle-avant-liaison'
const LAST = 'epingle-derniere-synchro'

let halt = new AbortController()
const remote = connect(url, key, () => halt.signal)
const mark = () => crypto.randomUUID()

// ---- État partagé entre les onglets

const tabs = 'BroadcastChannel' in globalThis ? new BroadcastChannel('epingle-synchro') : null
function show(s: Partial<SyncState>) {
  const before = useSync.getState()
  useSync.setState({ reason: null, ...s })
  if (!same(before, useSync.getState())) tabs?.postMessage(useSync.getState())
}
tabs?.addEventListener('message', (e) => useSync.setState(e.data))

/** Un seul onglet à la fois touche à la liaison. */
let queue: Promise<unknown> = Promise.resolve()
function exclusive<T>(job: () => Promise<T>, name = 'epingle-synchro'): Promise<T> {
  if (navigator.locks) return navigator.locks.request(name, job) as Promise<T>
  const next = queue.then(job, job)
  queue = next.catch(() => {})
  return next
}

// ---- Accès aux données

/** Données lisibles et non vides, sinon null : on n'envoie jamais un budget perdu ou pas encore chargé. */
function local(): Shared | null {
  const s = useStore.getState()
  return s.ready && useStore.persist.hasHydrated() && !useDisk.getState().loadFailed ? pickShared(s) : null
}

/** Une erreur de lecture ou d'écriture ici n'est pas une panne du service. */
const stored = <T,>(job: Promise<T>): Promise<T> => job.catch(() => { throw new SyncError('storage') })

/** Création commencée : même secret au nouvel essai, pour ne pas laisser en ligne une copie que personne ne connaît. */
interface Draft { draft: Uint8Array<ArrayBuffer> }
const readLink = () => stored(get<Link | Draft>(LINK, db))
const load = async () => { const l = await readLink(); return l && 'link' in l ? l : undefined }

const ports: Ports = {
  remote, seal, open, local, mark, load, now: Date.now,
  code: (shared) => { const mine = halt; return stored(shareCode(shared, () => mine === halt && !mine.signal.aborted)) },
  canApply: () => manual || !document.querySelector('dialog[open]'),
  commit: async (link, next) => {
    const result = await stored(commitShared(LINK, link, (now?: Link) => now?.link === link.link, next))
    if (result !== 'stale') return result
    await save()
    return 'retry'
  },
}

/** Seulement pour l'affichage : un stockage plein ne doit pas faire passer une synchronisation réussie pour un échec. */
const noteTime = (t: number) => { try { localStorage.setItem(LAST, String(t)) } catch { /* affiché quand même jusqu'à la fermeture */ } }

async function device() {
  const known = await stored(get<string>(DEVICE, db))
  if (known) return known
  const id = crypto.randomUUID()
  await stored(set(DEVICE, id, db))
  return id
}

// ---- Rythme

let manual = false
let dirty = false
/** Du nouveau est arrivé pendant une saisie : inutile de le télécharger encore tant qu'elle est ouverte. */
let held = false
let running: Promise<void> | null = null
let wanted = false
let fails = 0
/** Avant ce moment, seuls un geste de la personne ou le retour du réseau relancent un essai. Compté sans la date de l'appareil, qui peut changer. */
let notBefore = 0
let timer: ReturnType<typeof setTimeout> | undefined
const later = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => void run(), ms) }

const DAY = 86_400_000
function failed(e: unknown) {
  const code = e instanceof SyncError ? e.code : 'server'
  const { lastSync } = useSync.getState()
  // Un projet gratuit s'endort après une semaine sans visite. Endormi, il peut aussi ne plus répondre du tout.
  const asleep = code === 'paused' || (code === 'offline' && navigator.onLine && !!lastSync && Date.now() - lastSync > 6.5 * DAY)
  if (code === 'offline' && !asleep) show({ status: 'offline' })
  else show({ status: asleep ? 'paused' : code === 'update' ? 'update' : 'error', reason: asleep ? 'paused' : code })
  // 5 s, 15 s, 45 s… cinq minutes au plus. Ce qu'un nouvel essai ne répare pas attend dix minutes.
  const wait = code === 'offline' || code === 'paused' ? Math.min(300_000, 5000 * 3 ** fails++) : code === 'storage' || code === 'clock' ? 60_000 : 600_000
  notBefore = performance.now() + wait
  later(wait)
}

async function pass() {
  if (!useSync.getState().linked) return
  if (!manual && useSync.getState().status === 'stopped') return
  // Une saisie est ouverte : inutile de télécharger pour ne pas l'afficher.
  if (!manual && (held || !dirty) && document.querySelector('dialog[open]')) return later(2000)
  const before = useSync.getState()
  const busy = setTimeout(() => show({ status: 'busy' }), manual ? 0 : 600)
  dirty = held = false
  try {
    const outcome = await exclusive(() => syncOnce(ports))
    clearTimeout(busy)
    fails = 0
    notBefore = 0
    if (outcome === 'done') {
      const lastSync = Date.now()
      noteTime(lastSync)
      show({ status: 'idle', lastSync })
    } else if (outcome === 'stopped') show({ status: 'stopped', reason: 'notfound' })
    else {
      if (outcome === 'gone' && !(await load())) show({ linked: false, status: 'off', lastSync: null })
      // Délié pendant le passage : rien à afficher. Sinon on revient dès que possible.
      if (useSync.getState().linked) show(before.status === 'busy' ? { status: 'idle' } : { status: before.status, reason: before.reason })
      if (outcome === 'later') { dirty = held = true; later(2000) }
    }
  } catch (e) {
    clearTimeout(busy)
    dirty = true
    if (useSync.getState().linked) failed(e)
  }
}

/** Un seul passage à la fois ; une demande arrivée entre-temps en déclenche un autre à la suite. */
function run(): Promise<void> {
  wanted = true
  return running ??= (async () => {
    try { while (wanted) { wanted = false; await pass() } } finally { running = null; manual = false }
  })()
}

let started = false
/** À appeler une fois au démarrage. Sans espace en ligne configuré, ne fait rien. */
export function startSync() {
  if (!syncAvailable || started) return
  started = true
  // Lu avant les données : l'écran de verrouillage a besoin de savoir si l'appareil est relié.
  const link = load().then((l) => {
    if (l) useSync.setState({ linked: true, status: l.stopped ? 'stopped' : 'idle', reason: l.stopped ? 'notfound' : null, lastSync: Number(localStorage.getItem(LAST)) || null })
  // Illisible ne veut pas dire délié : on le dit, et le passage suivant relit.
  }, () => useSync.setState({ linked: true, status: 'error', reason: 'storage' }))
  const wake = () => { fails = 0; if (notBefore < performance.now() + 300_001) notBefore = 0; auto() }
  const auto = () => { if (performance.now() >= notBefore) void run() }

  let begun = false
  const begin = async () => {
    if (begun) return
    begun = true
    await link
    // Relié mais sans données : elles ont été effacées ou perdues ici. On délie, la copie en ligne reste intacte.
    if (useSync.getState().linked && !useStore.getState().ready) await unlink().catch(() => {})
    useStore.subscribe((now, before) => {
      // « Repartir de zéro » : délié avant que les données effacées ne soient enregistrées.
      if (before.ready && !now.ready) { if (useSync.getState().linked) void unlink().catch(() => {}); return }
      if (applying.now || !useSync.getState().linked || same(Object.values(pickShared(now)), Object.values(pickShared(before)))) return
      dirty = true
      // Ce changement est peut-être ce qui manquait : une photo retirée, une date corrigée.
      if (['toobig', 'invalid'].includes(useSync.getState().reason!)) notBefore = 0
      if (document.visibilityState === 'visible' && notBefore <= performance.now() + 300_001) later(2000)
    })
    // Code d'accès créé, changé ou retiré ici : les autres appareils le suivent.
    useLock.subscribe((now, before) => {
      if (now.changes === before.changes || !useSync.getState().linked) return
      dirty = true
      if (notBefore <= performance.now() + 300_001) later(500)
    })
    // La place est revenue sur l'appareil : on repart sans attendre.
    useDisk.subscribe((now, before) => {
      if (before.saveFailed && !now.saveFailed && useSync.getState().linked) { notBefore = 0; later(500) }
    })
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) wake()
      else if (dirty) auto()
    })
    addEventListener('online', wake)
    setInterval(() => { if (!document.hidden) auto() }, 60_000)
    auto()
  }
  if (useStore.persist.hasHydrated()) void begin()
  else useStore.persist.onFinishHydration(() => void begin())
}

// ---- Actions de la personne

/** Résumé d'un jeu de données, pour comparer avant de remplacer. */
export interface Extent { count: number; last: string }
const extent = (txs: Tx[]): Extent => ({ count: txs.length, last: txs.reduce((d, t) => (t.date > d ? t.date : d), '') })

/** Une création restée sans réponse a pu laisser en ligne une copie dont plus personne n'aurait l'accès. */
async function dropDraft(l: Link | Draft | undefined) {
  if (l && 'draft' in l) await remote.erase((await deriveKeys(l.draft)).id).catch(() => {})
}

/** `next` remplace les données d'ici ; elles sont gardées de côté dans la même transaction, donc seulement si la liaison réussit. */
async function attach(secret: Uint8Array<ArrayBuffer>, version: number, base: Shared, seen: Record<string, string>, next?: Shared) {
  const link: Link = { ...(await deriveKeys(secret)), secret, link: mark(), device: await device(), version, base, seen }
  const before = next && (await stored(previousCopies()))
  await stored(detachCode())
  for (let turn = 0; ; turn++) {
    const now = before && local()
    const result = await stored(commitShared(LINK, link, () => true, next, now ? [[COPIES, keepCopy(now, before)]] : []))
    if (result === 'ok') break
    if (result === 'gone' || turn > 4) throw new SyncError('server')
    await save()
  }
  halt = new AbortController()
  fails = 0
  notBefore = 0
  noteTime(Date.now())
  show({ linked: true, status: 'idle', lastSync: Date.now() })
}

/** Crée la copie en ligne avec les données de cet appareil, et le relie. Peut être relancé après un échec. Déjà relié : ne crée rien. */
export async function createVault(): Promise<void> {
  await exclusive(async () => {
    const started = await readLink()
    if (started && 'link' in started) {
      show({ linked: true, status: started.stopped ? 'stopped' : 'idle', reason: started.stopped ? 'notfound' : null })
      if (started.stopped) throw new SyncError('notfound')
      return
    }
    const data = local()
    if (!data) throw new SyncError('server')
    const base = tidy(data)
    // Refusées à la relecture, elles rendraient la copie inutilisable pour tous les appareils.
    if (!isValid(base)) throw new SyncError('invalid')
    const me = await device()
    let secret = started && 'draft' in started ? started.draft : newSecret()
    for (let turn = 0; ; turn++) {
      const keys = await deriveKeys(secret)
      await stored(set(LINK, { draft: secret } satisfies Draft, db))
      const found = await remote.read(keys.id, 0)
      if (found.etat === 'ok') {
        // Un essai précédent avait abouti sans que la réponse arrive.
        const { data, seen } = await open(keys, found.version, found.data!)
        return attach(secret, found.version, data, seen)
      }
      if (found.etat === 'efface') { secret = newSecret(); continue }
      // Le code d'accès part tout de suite : l'autre appareil peut être relié avant la prochaine synchronisation.
      const code = await stored(shareCode(undefined, () => true))
      const seen = { ...(code && { [CODE]: code }), [me]: mark() }
      try {
        const written = await remote.write(keys.id, 0, await seal(keys, 1, { data: base, seen }))
        if (written.etat === 'ok') return attach(secret, written.version, base, seen)
        if (written.etat === 'plein') throw new SyncError('full')
        if (written.etat === 'gros') throw new SyncError('toobig')
        if (written.etat !== 'conflit' || turn > 1) throw new SyncError('server')
      } catch (e) {
        // Réponse perdue : on relit une fois pour savoir.
        if (turn || !(e instanceof SyncError) || e.code !== 'offline') throw e
      }
    }
  })
  void run()
}

// ---- Code de liaison

const slot: Slot = { get: () => stored(get<string>(BOX, db)), set: (id) => stored(id ? set(BOX, id, db) : del(BOX, db)) }
const oneCode = <T,>(job: () => Promise<T>) => exclusive(job, 'epingle-code')

/**
 * Code à saisir sur l'autre appareil, sans espace. `expires` : heure de cet appareil, en ms. Un nouveau code annule le précédent.
 * Erreurs propres : 'locked' (trop d'essais faux récents, attendre dix minutes), 'full' (trois codes déjà en cours).
 */
export const newCode = (): Promise<{ code: string; expires: number }> => oneCode(async () => {
  const link = await load()
  if (!link?.secret) throw new SyncError('server')
  return giveCode(remote, slot, link.secret)
})

/** Annule le code en cours, s'il y en a un. Hors ligne, lève 'offline' : le code s'éteint alors seul à son heure. */
export const cancelCode = (): Promise<void> => oneCode(() => cancelBox(remote, slot))

/** Le code ne sert qu'une fois. Si la suite échoue, recommencer avec le même code marche tant que l'app reste ouverte. */
let taken: { code: string; secret: Uint8Array<ArrayBuffer> } | null = null

/** Échange le code contre l'accès à la copie en ligne. Rien ne change avant join(). */
export async function findVault(text: string): Promise<{ online: Extent; here: Extent | null; join: () => Promise<void> }> {
  const { code } = checkCode(text)
  if (taken?.code !== code) taken = { code, secret: await takeCode(remote, text) }
  const { secret } = taken!
  const keys = await deriveKeys(secret)
  const fetchAll = async () => {
    const found = await remote.read(keys.id, 0)
    if (found.etat !== 'ok') throw new SyncError('notfound')
    return { version: found.version, ...(await open(keys, found.version, found.data!)) }
  }
  const { data } = await fetchAll()
  const here = local()
  return {
    online: extent(data.txs),
    here: here && extent(here.txs),
    join: async () => {
      await exclusive(async () => {
        // Relue maintenant : l'autre appareil a pu continuer pendant la comparaison.
        const { version, data, seen } = await fetchAll()
        const before = await readLink()
        await attach(secret, version, data, seen, data)
        void dropDraft(before)
      })
      taken = null
      hideToast()
      void run()
    },
  }
}

/** Synchronise tout de suite. Ne lève pas d'erreur : le résultat est dans useSync. */
export async function syncNow(): Promise<void> {
  if (!syncAvailable) return
  manual = true
  notBefore = 0
  fails = 0
  await run()
}

/** Délie cet appareil. Ses données et la copie en ligne ne changent pas. */
export async function unlink(): Promise<void> {
  halt.abort()
  clearTimeout(timer)
  const before = await readLink()
  await del(LINK, db)
  await detachCode().catch(() => {})
  halt = new AbortController()
  localStorage.removeItem(LAST)
  dirty = false
  show({ linked: false, status: 'off', lastSync: null })
  void cancelCode().catch(() => {})
  void dropDraft(before)
}

/** Efface la copie en ligne, puis délie. Les autres appareils gardent leurs données et s'arrêtent. */
export async function deleteVault(): Promise<void> {
  const link = await load()
  if (link) await remote.erase(link.id)
  await unlink()
}

// ---- Données remplacées par join()

/** `json` est au format d'une sauvegarde : lisible par parseBackup, ou à exporter tel quel. */
export interface PreviousCopy { at: number; extent: Extent; json: string }

/** Trois copies au plus. La même deux fois n'en chasse pas une ancienne. */
function keepCopy(d: Shared, before: PreviousCopy[]): PreviousCopy[] {
  const { theme } = useStore.getState()
  const copy: PreviousCopy = { at: Date.now(), extent: extent(d.txs), json: JSON.stringify({ app: 'epingle', version: 1, ...d, theme }) }
  return [copy, ...before.filter((c) => c.json !== copy.json)].slice(0, 3)
}

/** Les trois dernières versions remplacées sur cet appareil, la plus récente d'abord. */
export const previousCopies = async (): Promise<PreviousCopy[]> => (await get<PreviousCopy[]>(COPIES, db)) ?? []

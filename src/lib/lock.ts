import { get, update } from 'idb-keyval'
import { create } from 'zustand'
import { useDisk } from './store'
import { hideToast, useToast } from './toast'

/**
 * Le code n'est jamais enregistré : on garde une empreinte salée. Reliés, les appareils partagent cette empreinte dans la copie chiffrée.
 * `rev` : numéro du changement, une fois partagé. Absent : code propre à cet appareil. `other` : reçu d'ailleurs, pas encore saisi ici.
 */
interface Pin { salt: Uint8Array<ArrayBuffer>; hash: Uint8Array<ArrayBuffer>; fails: number; until: number; rev?: number; other?: boolean }
/** Code retiré ici, à dire aux autres appareils. */
interface Off { off: true; rev: number }
type Saved = Pin | Off | undefined

const KEY = 'epingle-code'
const FREE_TRIES = 5
const pinOf = (s: Saved) => (s && 'hash' in s ? s : undefined)

/** `changes` augmente quand la personne crée, change ou retire son code ici. */
export const useLock = create<{ status: 'loading' | 'open' | 'locked'; enabled: boolean; other: boolean; changes: number }>()(() => ({ status: 'loading', enabled: false, other: false, changes: 0 }))

async function digest(pin: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 300_000 }, key, 256))
}

/** Attente après plusieurs erreurs : 30 s, puis le double à chaque fois, 15 min au plus. */
export const penalty = (fails: number) => (fails < FREE_TRIES ? 0 : Math.min(900, 30 * 2 ** (fails - FREE_TRIES)) * 1000)

/** L'écran suit ce qui est enregistré, sans verrouiller quelqu'un en pleine utilisation. */
async function follow() {
  const pin = pinOf(await get<Saved>(KEY))
  useLock.setState({ enabled: !!pin, other: !!pin?.other, ...(!pin && { status: 'open' as const }) })
}
const tabs = 'BroadcastChannel' in globalThis ? new BroadcastChannel('epingle-verrou') : null
tabs?.addEventListener('message', () => { if (useLock.getState().status !== 'loading') void follow().catch(() => {}) })
async function changed() {
  await follow()
  tabs?.postMessage(0)
}
const byHand = () => useLock.setState((s) => ({ changes: s.changes + 1 }))

export async function loadLock() {
  try {
    const pin = pinOf(await get<Saved>(KEY))
    useLock.setState({ enabled: !!pin, other: !!pin?.other, status: pin ? 'locked' : 'open' })
  } catch { useDisk.setState({ loadFailed: true }) }
}

export async function setPin(pin: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await digest(pin, salt)
  await update<Saved>(KEY, (now) => ({ salt, hash, fails: 0, until: 0, rev: now?.rev && now.rev + 1 }))
  await changed()
  byHand()
}

export async function clearPin() {
  await update<Saved>(KEY, (now) => (now?.rev ? { off: true, rev: now.rev + 1 } : undefined))
  await changed()
  byHand()
}

/** Millisecondes d'attente restantes avant un nouvel essai. */
export const waiting = async () => Math.max(0, (pinOf(await get<Saved>(KEY))?.until ?? 0) - Date.now())

export async function checkPin(pin: string): Promise<boolean> {
  const saved = pinOf(await get<Saved>(KEY))
  if (!saved) return true
  if (saved.until > Date.now()) return false
  // Un code reçu pendant la vérification n'est jamais remplacé par l'ancien.
  const note = (p: Partial<Pin>) => update<Saved>(KEY, (now) => { const x = pinOf(now); return x && equal(x.hash, saved.hash) ? { ...x, ...p } : now })
  // L'essai est compté avant la vérification : fermer l'app ne remet pas le compteur à zéro.
  const fails = saved.fails + 1
  await note({ fails, until: Date.now() + penalty(fails) })
  if (!equal(await digest(pin, saved.salt), saved.hash)) return false
  await note({ fails: 0, until: 0, other: undefined })
  useLock.setState({ other: false })
  return true
}

export const lockNow = () => {
  if (!useLock.getState().enabled) return
  hideToast()
  useLock.setState({ status: 'locked' })
}
export const unlock = () => useLock.setState({ status: 'open' })

// ---- Même code sur les appareils reliés

const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i])
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
const bytes = (s: string) => Uint8Array.from(s.match(/../g)!, (x) => parseInt(x, 16))

const write = (s: Pin | Off) => ('off' in s ? `${s.rev}.off` : `${s.rev}.${hex(s.salt)}.${hex(s.hash)}`)
function read(text: unknown): { rev: number; pin?: Pick<Pin, 'salt' | 'hash'> } | undefined {
  const m = typeof text === 'string' && /^([1-9]\d{0,8})\.(?:off|([0-9a-f]{32})\.([0-9a-f]{64}))$/.exec(text)
  return m ? { rev: Number(m[1]), ...(m[2] && { pin: { salt: bytes(m[2]), hash: bytes(m[3]) } }) } : undefined
}

/**
 * Compare le code d'ici à celui que partagent les appareils. Rend ce qu'il faut garder ici, et partager.
 * Le changement le plus récent gagne. Un code propre à cet appareil cède au code partagé, mais un retrait ailleurs ne l'enlève pas.
 */
export function settle(now: Saved, shared?: string): { keep: Saved; share?: string } {
  const theirs = read(shared)
  const publish = (s: Pin | Off) => ({ keep: s, share: write(s) })
  const adopt = (): { keep: Saved; share?: string } => {
    const mine = pinOf(now)
    if (!theirs?.pin) return { keep: undefined, share: shared }
    const known = !!mine && equal(mine.hash, theirs.pin.hash)
    // Les essais ratés restent comptés : recevoir un code ne lève pas une attente.
    return { keep: { ...theirs.pin, fails: mine?.fails ?? 0, until: mine?.until ?? 0, rev: theirs.rev, other: known ? mine.other : true }, share: shared }
  }
  if (!now) return theirs ? adopt() : { keep: now }
  if (!theirs) return publish({ ...now, rev: now.rev ?? 1 })
  if (!now.rev) return theirs.pin ? adopt() : publish({ ...now, rev: theirs.rev + 1 })
  const mine = write(now)
  if (mine === shared) return { keep: now, share: shared }
  return now.rev > theirs.rev || (now.rev === theirs.rev && mine > shared!) ? publish(now) : adopt()
}

/** Appelé à chaque synchronisation avec le code partagé ; rend celui à partager. `alive` : faux dès que l'appareil est délié. */
export async function shareCode(shared: string | undefined, alive: () => boolean): Promise<string | undefined> {
  const before = await get<Saved>(KEY)
  const first = settle(before, shared)
  if (!alive()) return shared
  if (first.keep === before) return first.share
  let result = first, was: Saved
  await update<Saved>(KEY, (now) => { was = now; result = settle(now, shared); return result.keep })
  const [old, pin] = [pinOf(was), pinOf(result.keep)]
  if (pin ? !old || !equal(old.hash, pin.hash) : old) {
    await changed()
    if (useLock.getState().status === 'open') useToast.setState({ toast: { id: Date.now(), text: !pin ? 'Le code d’accès a été retiré depuis un autre appareil.' : 'Le code d’accès de tes autres appareils sert maintenant ici aussi.' } })
  }
  return result.share
}

/** Appareil délié : le code reste ici, mais ne suit plus les autres et ne les change plus. */
export const detachCode = () => update<Saved>(KEY, (now) => { const pin = pinOf(now); return pin && { ...pin, rev: undefined } })

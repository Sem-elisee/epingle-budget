import { del, get, set } from 'idb-keyval'
import { create } from 'zustand'
import { useDisk } from './store'
import { hideToast } from './toast'

/** Le code n'est jamais enregistré : on garde une empreinte salée, propre à cet appareil. */
interface Saved { salt: Uint8Array<ArrayBuffer>; hash: Uint8Array<ArrayBuffer>; fails: number; until: number }

const KEY = 'epingle-code'
const FREE_TRIES = 5

export const useLock = create<{ status: 'loading' | 'open' | 'locked'; enabled: boolean }>()(() => ({ status: 'loading', enabled: false }))

async function digest(pin: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 300_000 }, key, 256))
}

/** Attente après plusieurs erreurs : 30 s, puis le double à chaque fois, 15 min au plus. */
export const penalty = (fails: number) => (fails < FREE_TRIES ? 0 : Math.min(900, 30 * 2 ** (fails - FREE_TRIES)) * 1000)

export async function loadLock() {
  try {
    const enabled = !!(await get<Saved>(KEY))
    useLock.setState({ enabled, status: enabled ? 'locked' : 'open' })
  } catch { useDisk.setState({ loadFailed: true }) }
}

export async function setPin(pin: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  await set(KEY, { salt, hash: await digest(pin, salt), fails: 0, until: 0 } satisfies Saved)
  useLock.setState({ enabled: true })
}

export async function clearPin() {
  await del(KEY)
  useLock.setState({ enabled: false, status: 'open' })
}

/** Millisecondes d'attente restantes avant un nouvel essai. */
export const waiting = async () => Math.max(0, ((await get<Saved>(KEY))?.until ?? 0) - Date.now())

export async function checkPin(pin: string): Promise<boolean> {
  const saved = await get<Saved>(KEY)
  if (!saved) return true
  if (saved.until > Date.now()) return false
  // L'essai est compté avant la vérification : fermer l'app ne remet pas le compteur à zéro.
  const fails = saved.fails + 1
  await set(KEY, { ...saved, fails, until: Date.now() + penalty(fails) })
  const hash = await digest(pin, saved.salt)
  if (!hash.every((b, i) => b === saved.hash[i])) return false
  await set(KEY, { ...saved, fails: 0, until: 0 })
  return true
}

export const lockNow = () => {
  if (!useLock.getState().enabled) return
  hideToast()
  useLock.setState({ status: 'locked' })
}
export const unlock = () => useLock.setState({ status: 'open' })

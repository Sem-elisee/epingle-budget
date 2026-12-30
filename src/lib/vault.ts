import { hasNew, hasShifted, isValid, pickShared, type Shared } from './merge'

export type SyncErrorCode = 'offline' | 'paused' | 'notfound' | 'full' | 'toobig' | 'update' | 'corrupt' | 'server'
  /** Code faux, expiré ou déjà utilisé ; trop d'essais faux ces dix dernières minutes. */
  | 'badcode' | 'locked'
  /** Ici : date de l'appareil fausse ; stockage plein ou en panne ; données qui ne passeraient pas les contrôles d'une sauvegarde. */
  | 'clock' | 'storage' | 'invalid'
/** `refused` : la demande n'a pas été exécutée et ne le sera pas. Sinon, elle a pu l'être. */
export class SyncError extends Error { constructor(public code: SyncErrorCode, public refused = false) { super(code) } }

// ---- Clés

export interface Keys { id: string; key: CryptoKey }
const bytes = (s: string) => new TextEncoder().encode(s)
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((n) => n.toString(16).padStart(2, '0')).join('')

/** Un identifiant et une clé tirés du même secret, sans que l'un permette de retrouver l'autre. */
async function split(secret: BufferSource, name: string): Promise<Keys> {
  const root = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits', 'deriveKey'])
  const use = (info: string) => ({ name: 'HKDF', hash: 'SHA-256', salt: bytes(name), info: bytes(info) })
  return {
    id: hex(await crypto.subtle.deriveBits(use('identifiant'), root, 256)),
    key: await crypto.subtle.deriveKey(use('chiffrement'), root, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
  }
}

/** Secret de la copie en ligne : 256 bits au hasard. Il ne voyage que chiffré par un code de liaison. */
export const newSecret = () => crypto.getRandomValues(new Uint8Array(32))
export const deriveKeys = (secret: Uint8Array<ArrayBuffer>) => split(secret, 'epingle/coffre/1')

/**
 * Le calcul lent rend chaque essai coûteux. Limite connue : six caractères font 30 bits. Qui garderait une copie du dépôt,
 * côté hébergeur par exemple, retrouverait le code en quelques heures de calcul, puis pourrait lire la copie en ligne.
 */
export async function deriveBox(code: string): Promise<Keys> {
  const raw = await crypto.subtle.importKey('raw', bytes(code), 'PBKDF2', false, ['deriveBits'])
  return split(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes('epingle/code/1'), iterations: 600_000 }, raw, 256), 'epingle/depot/1')
}

// ---- Contenu chiffré

/** `seen` : dernière écriture de chaque appareil contenue dans cette copie. Sert à reconnaître une écriture dont la réponse s'est perdue. */
export interface Payload { data: Shared; seen: Record<string, string> }

/** À augmenter dès qu'une ancienne version de l'app ne saurait pas relire ou garder tout le contenu. */
const FORMAT = 3
/** 3 : revenus comptés dans un autre mois, ou à confirmer. 2 : crédits, ou report du mois coupé. Sans eux, on écrit au format 1, que les anciennes versions savent encore lire. */
const formatFor = (d: Shared) => (hasShifted(d) ? 3 : hasNew(d) ? 2 : 1)
const aad = (format: number, id: string, version: number) => bytes(`epingle|${format}|${id}|${version}`)

const through = async (data: BlobPart, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer())

function toBase64(b: Uint8Array) {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}

const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function encrypt(key: CryptoKey, plain: BufferSource, additionalData: BufferSource) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, plain))
  const all = new Uint8Array(12 + box.length)
  all.set(iv)
  all.set(box, 12)
  return toBase64(all)
}
function decrypt(key: CryptoKey, text: string, additionalData: BufferSource) {
  const all = fromBase64(text)
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12), additionalData }, key, all.subarray(12))
}

const formatOf = (text: string) => Number(/^(\d+)\./.exec(text)?.[1])
const content = (text: string) => text.slice(text.indexOf('.') + 1)

/** Les dépôts des codes de liaison n'ont pas changé. */
const BOX_FORMAT = 1
const boxAad = (id: string) => bytes(`epingle-depot|${BOX_FORMAT}|${id}`)
export const sealSecret = async ({ id, key }: Keys, secret: Uint8Array<ArrayBufferLike>) => `${BOX_FORMAT}.${await encrypt(key, new Uint8Array(secret), boxAad(id))}`
export async function openSecret({ id, key }: Keys, text: string): Promise<Uint8Array<ArrayBuffer>> {
  if (formatOf(text) > BOX_FORMAT) throw new SyncError('update')
  try {
    const secret = new Uint8Array(await decrypt(key, content(text), boxAad(id)))
    if (secret.length === 32) return secret
  } catch { /* dépôt abîmé */ }
  throw new SyncError('badcode')
}

export async function seal({ id, key }: Keys, version: number, payload: Payload): Promise<string> {
  const plain = await through(JSON.stringify(payload), new CompressionStream('gzip'))
  const format = formatFor(payload.data)
  return `${format}.${await encrypt(key, plain, aad(format, id, version))}`
}

export async function open({ id, key }: Keys, version: number, text: string): Promise<Payload> {
  const format = formatOf(text)
  if (format > FORMAT) throw new SyncError('update')
  try {
    const plain = await decrypt(key, content(text), aad(format, id, version))
    const { data, seen } = JSON.parse(new TextDecoder().decode(await through(plain, new DecompressionStream('gzip'))))
    if (!isValid(data) || typeof seen !== 'object' || !seen) throw new Error('contenu')
    return { data: pickShared(data), seen }
  } catch { throw new SyncError('corrupt') }
}

// ---- Service en ligne (supabase/coffre.sql)

/** Même limite que coffre.sql. Le service laisse peu de temps à chaque demande : plus lourd, l'envoi serait coupé. */
export const MAX_SIZE = 5_000_000
/** Au-delà, la date de l'appareil est fausse : les répétitions seraient enregistrées des mois trop tôt. */
const MAX_DRIFT = 36 * 3_600_000

/** `heure` : celle du service, en millisecondes. */
export interface Remote {
  read: (id: string, since: number) => Promise<{ etat: 'ok'; version: number; data?: string; heure?: number } | { etat: 'absent' | 'efface' }>
  write: (id: string, version: number, data: string) => Promise<{ etat: 'ok' | 'conflit'; version: number } | { etat: 'absent' | 'efface' | 'plein' | 'gros' | 'invalide' }>
  erase: (id: string) => Promise<{ etat: 'efface' | 'absent' }>
  deposit: (id: string, data: string) => Promise<{ etat: 'ok'; duree: number } | { etat: 'plein' | 'bloque' | 'invalide' }>
  take: (id: string) => Promise<{ etat: 'ok'; data: string } | { etat: 'faux' | 'bloque' }>
  withdraw: (id: string) => Promise<{ etat: 'ok' }>
}

/** Identifiant et données ne vont que dans le corps de la demande, jamais dans l'adresse. `stop` : interrompt tout (appareil délié). */
export function connect(url: string, key: string, stop: () => AbortSignal): Remote {
  const base = url ? new URL(url).origin : ''
  async function call(name: string, args: Record<string, unknown>) {
    const body = JSON.stringify(args)
    let res: Response
    let text: string
    const cut = new AbortController()
    const end = () => cut.abort()
    // L'envoi n'annonce pas sa progression : on compte large, dix secondes par tranche de 100 Ko.
    // Ensuite, seul un silence de 30 s arrête la réception, même si elle est longue.
    let timer = setTimeout(end, 30_000 + body.length / 10)
    const alive = () => { clearTimeout(timer); timer = setTimeout(end, 30_000) }
    const outer = stop()
    outer.addEventListener('abort', end)
    try {
      res = await fetch(`${base}/rest/v1/rpc/${name}`, {
        method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body, signal: cut.signal,
        cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
      })
      text = ''
      const reader = res.body?.getReader(), decoder = new TextDecoder()
      for (alive(); reader; alive()) {
        const { done, value } = await reader.read()
        text += decoder.decode(value, { stream: !done })
        if (done) break
      }
    } catch { throw new SyncError('offline') } finally { clearTimeout(timer); outer.removeEventListener('abort', end) }
    if (res.status === 540) throw new SyncError('paused')
    // 57014 : la base a coupé la demande, trop longue, et a tout défait.
    if (res.status >= 500 || res.status === 408) throw new SyncError('offline', text.includes('"57014"'))
    if (res.status === 429) throw new SyncError('offline', true)
    if (res.status === 413) throw new SyncError('toobig', true)
    if (!res.ok) throw new SyncError('server', res.status >= 400)
    try {
      const answer = JSON.parse(text)
      if (typeof answer?.etat === 'string') return answer
    } catch { /* réponse d'un portail Wi-Fi */ }
    throw new SyncError('server')
  }
  return {
    // Toute écriture est précédée d'une lecture : avec une date fausse, rien n'est donc envoyé ni fusionné.
    read: async (id, since) => {
      const answer = await call('lire', { p_id: id, p_depuis: since })
      if (typeof answer.heure === 'number' && Math.abs(Date.now() - answer.heure) > MAX_DRIFT) throw new SyncError('clock')
      return answer
    },
    write: async (id, version, data) => (data.length > MAX_SIZE ? { etat: 'gros' } : call('ecrire', { p_id: id, p_version: version, p_data: data })),
    erase: (id) => call('effacer', { p_id: id }),
    deposit: (id, data) => call('deposer', { p_id: id, p_data: data }),
    take: (id) => call('prendre', { p_id: id }),
    withdraw: (id) => call('retirer', { p_id: id }),
  }
}

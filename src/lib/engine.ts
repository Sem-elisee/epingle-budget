import { isValid, merge, same, type Shared } from './merge'
import { SyncError, type Keys, type Payload, type Remote } from './vault'

/** `at` : heure du dernier envoi, celle du service si elle est connue. */
export interface Sent { mark: string; data: Shared; at: number }

/** Une demande abandonnée finit de s'exécuter en quelques minutes au plus. Au-delà d'une heure, elle n'arrivera plus. */
const LIFE = 3_600_000
/** Chaque envoi en attente garde une copie des données : pas plus de quatre. */
const MOST = 4
/**
 * Place du code d'accès partagé, à côté des marques d'appareils (des identifiants, jamais ce mot).
 * Une version plus ancienne de l'app recopie `seen` telle quelle : elle ne peut pas l'effacer.
 */
export const CODE = 'code'

/** Enregistré sur l'appareil relié, toujours en même temps que les données. */
export interface Link extends Keys {
  /** Gardé pour pouvoir relier un autre appareil. Il n'ajoute aucun risque : les données sont déjà lisibles ici. */
  secret: Uint8Array<ArrayBuffer>
  /** Change à chaque liaison : une synchronisation commencée avant un déliage ne peut plus rien enregistrer. */
  link: string
  device: string
  /** Dernière version vue en ligne, et son contenu : le dernier état commun. */
  version: number
  base: Shared
  seen: Record<string, string>
  /** Envois sans réponse sûre : chacun a pu arriver, ou peut encore arriver. Le premier vu en ligne devient l'état commun. */
  pending?: Sent[]
  /** La copie en ligne a été effacée : on ne la recrée jamais. */
  stopped?: boolean
}

export interface Ports {
  remote: Pick<Remote, 'read' | 'write'>
  seal: (k: Keys, version: number, p: Payload) => Promise<string>
  open: (k: Keys, version: number, text: string) => Promise<Payload>
  load: () => Promise<Link | undefined>
  /** Données affichées, ou null si elles ne sont pas chargées ou ont disparu : rien n'est alors envoyé. */
  local: () => Shared | null
  /** Faux pendant une saisie : on attend qu'elle soit finie pour changer l'écran. */
  canApply: () => boolean
  /** Enregistre d'un bloc la liaison et les données (`next` les remplace). 'retry' : un autre onglet a écrit entre-temps. */
  commit: (link: Link, next?: Shared) => Promise<'ok' | 'retry' | 'gone'>
  mark: () => string
  /** Met d'accord le code d'accès d'ici et celui des autres appareils ; rend celui à partager. */
  code?: (shared: string | undefined) => Promise<string | undefined>
  /** Heure de l'appareil, si le service ne donne pas la sienne. */
  now: () => number
}

export type Outcome = 'done' | 'later' | 'gone' | 'stopped'

/**
 * Un passage complet : lire, fusionner, enregistrer ici, envoyer. Peut être coupé à n'importe quelle ligne :
 * le passage suivant reprend sans perte ni doublon.
 */
export async function syncOnce(p: Ports): Promise<Outcome> {
  for (let turn = 0; turn < 12; turn++) {
    const link = await p.load()
    if (!link) return 'gone'
    const stop = async (): Promise<Outcome> => ((await p.commit({ ...link, stopped: true })) === 'gone' ? 'gone' : 'stopped')

    const answer = await p.remote.read(link.id, link.version)
    if (answer.etat !== 'ok') return stop()
    // Copie remontée dans le temps (restauration du service, ou tricherie) : on ne la suit pas.
    if (answer.version < link.version) throw new SyncError('corrupt')
    const news = answer.version > link.version
    if (news && !answer.data) throw new SyncError('server')
    const remote: Payload = news ? await p.open(link, answer.version, answer.data!) : { data: link.base, seen: link.seen }
    const time = answer.heure ?? p.now()
    // Un envoi sans réponse était bien arrivé : c'est lui, le dernier état commun.
    const arrived = news && link.pending?.find((x) => x.mark === remote.seen[link.device])
    const base = arrived ? arrived.data : link.base

    const shared = remote.seen[CODE]
    const code = (await p.code?.(shared)) ?? shared

    // D'ici à commit(), aucune attente : l'écran ne peut pas changer entre la lecture et l'enregistrement.
    const local = p.local()
    if (!local) return 'gone'
    const merged = merge(base, local, remote.data)
    const change = !same(merged, local)
    const send = !same(merged, remote.data) || code !== shared
    if ((change || send) && !isValid(merged)) throw new SyncError('invalid')
    if (change && !p.canApply()) return 'later'

    // Une version plus récente en ligne rend impossible l'arrivée tardive des anciens envois.
    const waiting = news ? [] : (link.pending ?? []).filter((x) => time - x.at < LIFE)
    const next: Link = { ...link, version: answer.version, base: remote.data, seen: remote.seen, pending: waiting, stopped: undefined }
    // Des données changées depuis partent sous une nouvelle marque : un envoi refusé sans fin ne bloque pas les suivants.
    const known = waiting.find((x) => same(x.data, merged)) ?? (waiting.length < MOST ? undefined : waiting[waiting.length - 1])
    const sent: Sent = { mark: known?.mark ?? p.mark(), data: known?.data ?? merged, at: time }
    if (send) next.pending = [...waiting.filter((x) => x !== known), sent]
    if (news || change || send || link.stopped) {
      const saved = await p.commit(next, change ? merged : undefined)
      if (saved === 'gone') return 'gone'
      if (saved === 'retry') continue
    }
    if (!send) return 'done'

    const { mark, data } = sent
    const seen = { ...next.seen, ...(code && { [CODE]: code }), [link.device]: mark }
    // Refus certain : cet envoi n'arrivera jamais. Un envoi précédent du même contenu, lui, a pu passer.
    const refused = async () => { if (!known) await p.commit({ ...next, pending: waiting }) }
    let written: Awaited<ReturnType<Remote['write']>>
    try { written = await p.remote.write(link.id, next.version, await p.seal(link, next.version + 1, { data, seen })) }
    catch (e) { if (e instanceof SyncError && e.refused) await refused(); throw e }
    if (written.etat === 'conflit') continue
    if (written.etat === 'absent' || written.etat === 'efface') return stop()
    if (written.etat !== 'ok') {
      await refused()
      throw new SyncError(written.etat === 'gros' ? 'toobig' : 'server')
    }
    const saved = await p.commit({ ...next, version: written.version, base: data, seen, pending: [] })
    if (saved === 'gone') return 'gone'
    if (saved === 'ok' && same(p.local(), data)) return 'done'
  }
  return 'later'
}

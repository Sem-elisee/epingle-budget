import { Check, Copy, RefreshCw, Smartphone } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { shortDate } from '../lib/dates'
import { allowErase } from '../lib/erase'
import { useStore } from '../lib/store'
import { cancelCode, checkCode, createVault, deleteVault, findVault, newCode, syncAvailable, SyncError, syncNow, unlink, useSync, type Extent, type SyncErrorCode, type SyncStatus } from '../lib/sync'
import { useToast } from '../lib/toast'
import type { Tx } from '../lib/types'
import { DangerButton, Sheet } from './ui'

/** « 143 opérations, jusqu’au 3 déc. 2026 » */
export const extent = ({ count, last }: Extent) => `${count} opération${count > 1 ? 's' : ''}${last ? `, jusqu’au ${shortDate(last)} ${last.slice(0, 4)}` : ''}`
export const extentOf = (txs: Tx[]): Extent => ({ count: txs.length, last: txs.reduce((d, t) => (t.date > d ? t.date : d), '') })

const WHY: Record<SyncErrorCode, string> = {
  offline: 'Tu es hors ligne. Vérifie ta connexion, puis réessaie.',
  paused: 'Le service en ligne ne répond pas. Réessaie plus tard. Si ça dure plus d’un jour, il faut le réactiver.',
  badcode: 'Ce code n’est pas le bon, ou il ne marche plus. Vérifie-le, ou demande un nouveau code sur l’autre appareil.',
  locked: 'Trop d’essais. Attends 10 minutes, puis demande un nouveau code sur l’autre appareil.',
  notfound: 'La copie en ligne n’existe plus. Sur l’autre appareil, touche « Relier un autre appareil » pour recommencer.',
  full: 'Il n’y a plus de place en ligne. Efface une ancienne copie depuis un appareil relié, puis réessaie.',
  toobig: 'Tes données sont trop lourdes. Retire quelques photos de tes envies, puis réessaie.',
  update: 'Ton autre appareil a une version plus récente de Budget. Ferme puis rouvre l’app ici, ou installe la dernière version.',
  clock: 'Vérifie la date de cet appareil. Tant qu’elle est fausse, rien n’est envoyé ni reçu.',
  storage: 'Cet appareil n’arrive plus à enregistrer. Libère de l’espace : ça reprendra tout seul.',
  invalid: 'Une donnée de cet appareil est abîmée, alors rien n’a été envoyé. La copie en ligne est intacte : ne l’efface pas. Vérifie les dates et les montants de tes dernières opérations.',
  corrupt: 'La copie en ligne est illisible. Efface-la depuis l’appareil qui a les bonnes données, puis recommence.',
  server: 'Le service en ligne a un problème. Réessaie dans quelques minutes.',
}
const why = (e: unknown) => (e instanceof SyncError ? WHY[e.code] : 'Ça n’a pas marché. Rien n’a été modifié, réessaie.')
const say = (text: string) => useToast.setState({ toast: { id: Date.now(), text } })

/** Efface cet appareil. Il est délié d'abord : l'effacement ne part jamais vers l'autre. Faux si rien n'a été fait. */
export async function wipe() {
  try { if (syncAvailable) await unlink() } catch { say('Impossible d’effacer pour l’instant. Réessaie.'); return false }
  useStore.getState().reset()
  allowErase(false)
  allowErase(false, 'budgets')
  return true
}

/** L'utilisateur doit agir : seul cas signalé hors de Réglages. */
export const useSyncAlert = () => {
  const status = useSync((s) => s.status)
  return syncAvailable && (status === 'stopped' || status === 'update') ? status : null
}

function useAgo(time: number | null) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 20_000); return () => clearInterval(t) }, [time])
  if (!time) return ''
  const min = Math.floor((now - time) / 60_000)
  if (min < 1) return 'à l’instant'
  if (min < 60) return `il y a ${min} min`
  if (min < 1440) return `il y a ${Math.floor(min / 60)} h`
  const days = Math.floor(min / 1440)
  return `il y a ${days} jour${days > 1 ? 's' : ''}`
}

/** Ligne d'état, sous le titre de la partie. */
export function SyncState() {
  const { linked, status, lastSync } = useSync()
  const ago = useAgo(lastSync)
  const since = ago && `, dernière mise à jour ${ago}`
  const [dot, text] = status === 'stopped' ? ['bg-alert', 'Arrêtée']
    : !linked ? ['border-2 border-soft', 'Pas encore relié']
    : status === 'update' ? ['bg-alert', 'Mise à jour de Budget nécessaire']
    : status === 'busy' ? ['bg-brand', 'Mise à jour en cours']
    : status === 'offline' ? ['border-2 border-soft', `Hors ligne${since}`]
    : status === 'paused' ? ['border-2 border-soft', `En attente${since}`]
    : status === 'error' ? ['bg-alert', `Pas à jour${since}`]
    : ['bg-in', ago ? `À jour, ${ago}` : 'Relié']
  return <><span aria-hidden="true" className={`mr-1.5 inline-block size-2.5 rounded-full ${dot}`} />{text}</>
}

/** Ce qu'il y a à faire, ou à savoir, quand tout n'est pas à jour. */
function todo(status: SyncStatus, reason: SyncErrorCode | null) {
  if (status === 'offline') return 'Continue normalement. Tes changements partiront dès que la connexion revient.'
  if (status === 'paused') return 'Le service en ligne ne répond pas. Tes changements sont gardés ici et partiront plus tard. Si ça dure plus d’un jour, il faut le réactiver.'
  if (status === 'update') return 'Ton autre appareil a une version plus récente. Ferme puis rouvre Budget ici, ou installe la dernière version. En attendant, rien n’est envoyé.'
  if (status === 'error' && reason === 'storage') return WHY.storage
  if (status === 'error') return `Tes données sont intactes ici. ${WHY[reason ?? 'server']}`
  return 'Ce que tu fais ici arrive sur tes autres appareils, et inversement.'
}

/** Amené à l'écran : sur petit téléphone, le clavier ou le bouton peut le couvrir. */
function Problem({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => { void ref.current?.scrollIntoView({ block: 'nearest' }) }, [children])
  return <p ref={ref} role="alert" className="mt-4 scroll-mb-32 font-medium text-alert">{children}</p>
}

/** Désactivé en apparence seulement : un vrai `disabled` ferait perdre la place au clavier. */
const wait = (busy: boolean) => ({ 'aria-disabled': busy || undefined, style: busy ? { opacity: .45 } : undefined })

/** Le code à recopier sur l'autre appareil. Relie d'abord celui-ci si besoin. */
export function CodeSheet({ onClose }: { onClose: () => void }) {
  const [given, setGiven] = useState<{ code: string; expires: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [now, setNow] = useState(Date.now)
  const started = useRef(false)

  const ask = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    setCopied(false)
    try {
      const { linked, status } = useSync.getState()
      // Une liaison arrêtée est d'abord défaite, puis on repart de zéro.
      if (linked && status === 'stopped') await unlink()
      if (!useSync.getState().linked) await createVault()
      setGiven(await newCode())
      setNow(Date.now())
    } catch (e) {
      setGiven(null)
      // Déjà relié : ce n'est pas la copie qui manque de place, mais les codes en attente.
      const code = e instanceof SyncError ? e.code : null
      setError(code === 'full' && useSync.getState().linked ? 'Trop de codes sont en attente. Réessaie dans 10 minutes.'
        : code === 'locked' ? 'Trop d’essais faux ont eu lieu. Réessaie dans 10 minutes.' : why(e))
    }
    setBusy(false)
  }
  useEffect(() => { if (!started.current) { started.current = true; void ask() } }, [])
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])

  const left = given ? Math.max(0, Math.ceil((given.expires - now) / 1000)) : 0
  const live = !!given && left > 0
  const close = () => {
    if (busy) return
    if (given) void cancelCode().catch(() => {})
    onClose()
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(given!.code); setCopied(true) } catch { setError('Copie impossible ici. Recopie le code à la main.') }
  }

  return (
    <Sheet title="Relier un autre appareil" onClose={close}>
      <div className="grid min-h-32 place-items-center rounded-2xl bg-field px-3 py-4 text-center">
        {live ? (
          <div>
            <p className="font-display text-[clamp(2.75rem,14vw,4rem)] leading-none font-extrabold tracking-wider whitespace-nowrap select-all" aria-label={`Code : ${[...given.code].join(', ')}`} role="img">{given.code.slice(0, 3)} {given.code.slice(3)}</p>
            <p role="timer" className="tnum mt-3 text-sm font-medium text-soft">Valable encore {Math.floor(left / 60)} min {String(left % 60).padStart(2, '0')} s</p>
          </div>
        ) : <p role="status" className="font-semibold">{busy ? 'Préparation du code…' : given ? 'Ce code a expiré.' : 'Pas encore de code.'}</p>}
      </div>
      {error && <Problem>{error}</Problem>}
      <ol className="mt-4 list-decimal space-y-1.5 pl-5 marker:font-bold">
        <li>Ouvre Budget sur l’autre appareil. Sur iPhone, prends l’app de l’écran d’accueil.</li>
        <li>Touche « J’ai déjà Budget sur un autre appareil », ou « J’ai un code » dans Réglages.</li>
        <li>Colle le code, ou tape-le. Garde cette fenêtre ouverte jusque-là : la fermer annule le code.</li>
      </ol>
      <p className="mt-3 text-sm text-soft">Ce code donne accès à tes comptes : garde-le pour toi.</p>
      <div className="sheet-actions mt-2 flex flex-wrap gap-2">
        {/* Un seul bouton : le clavier garde sa place quand le code arrive ou expire. */}
        <button type="button" data-autofocus className="btn btn-main grow max-sm:px-4" {...wait(busy)} onClick={() => void (live ? copy() : ask())}>
          {live && (copied ? <Check size={18} /> : <Copy size={18} />)}<span aria-live="polite">{live ? (copied ? 'Code copié' : 'Copier le code') : given || busy ? 'Nouveau code' : 'Réessayer'}</span>
        </button>
        <button type="button" className="btn btn-quiet max-sm:px-4" {...wait(busy)} onClick={close}>Terminé</button>
      </div>
    </Sheet>
  )
}

export function JoinSheet({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('')
  const [found, setFound] = useState<Awaited<ReturnType<typeof findVault>> | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // Fermer pendant l'échange laisserait croire que rien n'est relié.
  const leave = () => { if (!busy) onClose() }
  const { code, complete, invalid } = checkCode(text)

  const search = async (value: string) => {
    const typed = checkCode(value)
    if (busy) return
    if (!typed.complete) { setError(typed.code.length < 6 ? 'Le code a 6 caractères.' : ''); return }
    setBusy(true)
    setError('')
    try { setFound(await findVault(typed.code)) } catch (x) { setError(why(x)) }
    setBusy(false)
  }
  const join = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    // Sur l'accueil, cette feuille disparaît dès que les données arrivent : le message, lui, reste.
    try { await found!.join(); say('Appareil relié. Tes données sont là.'); onClose() } catch (x) { setError(why(x)); setBusy(false) }
  }

  if (found) {
    const { online, here } = found
    return (
      <Sheet key="compare" title={here ? 'Remplacer ce qui est ici ?' : 'Tes données sont là'} onClose={leave}>
        <dl className="space-y-3">
          <Side label="En ligne" value={online} />
          {here && <Side label="Sur cet appareil" value={here} />}
        </dl>
        <p className="mt-4">
          {here && here.last > online.last && <strong className="text-alert">Cet appareil a des opérations plus récentes. </strong>}
          {here ? 'Tout ce qui est sur cet appareil sera remplacé par ce qui est en ligne. Tu pourras retrouver l’ancienne version dans Réglages, « Sauvegarde ».' : 'Elles vont s’installer ici. Ensuite, tes appareils avanceront ensemble.'}{' '}Le code d’accès à 4 chiffres devient aussi le même partout.
        </p>
        {error && <Problem>{error}</Problem>}
        <div className="sheet-actions mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn btn-main grow" {...wait(busy)} onClick={join}>{busy ? 'Un instant…' : here ? 'Remplacer et relier' : 'Relier cet appareil'}</button>
          <button type="button" data-autofocus className="btn btn-quiet" {...wait(busy)} onClick={leave}>Annuler</button>
        </div>
      </Sheet>
    )
  }
  return (
    <Sheet key="code" title="Saisis le code" onClose={leave}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); void search(text) }}>
        <label htmlFor="code" className="mb-3 block text-soft">Sur l’appareil qui a tes données : Réglages, « Relier mes appareils », puis « Relier un autre appareil ».</label>
        {/* Majuscules à l'écran seulement : réécrire la valeur ferait sauter le curseur. */}
        <input id="code" data-autofocus autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="go" placeholder="K7P 4XM" aria-describedby="code-help" readOnly={busy}
          className="field py-3! text-center font-display text-4xl! font-extrabold tracking-wider uppercase placeholder:font-bold placeholder:opacity-40" value={text}
          onChange={(e) => { const v = e.target.value; setText(v); setError(''); if (checkCode(v).complete) void search(v) }} />
        {error ? <Problem>{error}</Problem> : (
          <p id="code-help" role="status" className={`mt-2 min-h-10 text-sm font-medium ${invalid.length || code.length > 6 ? 'text-alert' : 'text-soft'}`}>
            {busy ? 'Vérification…'
              : invalid.length ? `Pas de « ${invalid[0].toUpperCase()} » dans un code : ni O, ni I, ni L, ni 0, ni 1.`
              : code.length > 6 ? `${code.length} caractères : il en faut 6.`
              : complete || !code ? '6 lettres et chiffres. Tu peux coller le code.' : `${code.length} sur 6`}
          </p>
        )}
        <div className="sheet-actions mt-2"><button className="btn btn-main w-full" {...wait(busy)}>{busy ? 'Un instant…' : 'Continuer'}</button></div>
      </form>
    </Sheet>
  )
}

const Side = ({ label, value }: { label: string; value: Extent }) => (
  <div className="rounded-2xl bg-field px-4 py-3"><dt className="text-sm font-semibold text-soft">{label}</dt><dd className="font-medium">{extent(value)}</dd></div>
)

/** Contenu de la partie « Relier mes appareils » dans Réglages. */
export function SyncPanel() {
  const { linked, status, reason } = useSync()
  const txs = useStore((s) => s.txs)
  const [sheet, setSheet] = useState<'code' | 'join' | null>(null)
  const [error, setError] = useState('')
  const stopped = status === 'stopped'
  const run = async (f: () => Promise<void>, done?: string) => {
    setError('')
    try { await f(); if (done) say(done) } catch (x) { setError(why(x)) }
  }
  const open = (to: 'code' | 'join') => { setError(''); setSheet(to) }

  return (
    <>
      {linked && !stopped ? (
        <div className="space-y-4">
          <p role="status" className="text-soft">{todo(status, reason)}</p>
          <div>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-main max-sm:px-4" {...wait(status === 'busy')} onClick={() => { if (status !== 'busy') void run(syncNow) }}><RefreshCw size={18} className="shrink-0" />Synchroniser maintenant</button>
              <button className="btn btn-quiet bg-page max-sm:px-4" onClick={() => open('code')}><Smartphone size={18} className="shrink-0" />Relier un autre appareil</button>
            </div>
            <p className="mt-3 text-soft">Un appareil relié peut toujours donner un nouveau code. Si tu les perds tous, il faut une sauvegarde.</p>
            <div className="mt-1 -ml-5"><DangerButton onConfirm={() => run(unlink, 'Appareil délié. Tes données restent ici.')}>Ne plus relier cet appareil</DangerButton></div>
          </div>
          <div className="border-t border-line pt-4">
            <h3 className="font-bold">Copie en ligne</h3>
            <p className="mt-1 text-soft">Elle est chiffrée, et sert à tenir tes appareils à jour. Si tu l’effaces, chacun garde ses données, mais ils ne sont plus reliés. À faire avant de délier ton dernier appareil : ensuite, plus aucun ne pourrait l’effacer.</p>
            <div className="-ml-5"><DangerButton onConfirm={() => run(deleteVault, 'Copie en ligne effacée. Tes données restent ici.')}>Effacer la copie en ligne</DangerButton></div>
          </div>
        </div>
      ) : (
        <>
          <p className="mb-4 text-soft">{stopped ? 'La copie en ligne a été effacée depuis un autre appareil. Tes données sont toujours ici. Pour relier de nouveau, choisis :' : 'Retrouve les mêmes comptes sur ton téléphone et ton ordinateur. Une copie chiffrée est gardée en ligne pour les tenir à jour.'}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Choice title="Relier un autre appareil" onClick={() => open('code')}>Si les bonnes données sont ici : {extent(extentOf(txs))}.</Choice>
            <Choice title="J’ai un code" onClick={() => open('join')}>S’il est affiché sur l’autre appareil.</Choice>
          </div>
        </>
      )}
      {error && <Problem>{error}</Problem>}
      {sheet === 'code' && <CodeSheet onClose={() => setSheet(null)} />}
      {sheet === 'join' && <JoinSheet onClose={() => setSheet(null)} />}
    </>
  )
}

const Choice = ({ title, onClick, children }: { title: string; onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="flex min-h-11 flex-col rounded-2xl bg-page p-4 text-left hover:ring-2 hover:ring-brand">
    <span className="font-bold text-brand">{title}</span><span className="mt-1 text-sm text-soft">{children}</span>
  </button>
)

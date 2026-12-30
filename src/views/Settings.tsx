import { Archive, CalendarSync, Camera, ChevronDown, Download, FileSpreadsheet, FolderOpen, HandCoins, History, Keyboard, Lock, Link2, MonitorSmartphone, Palette, Repeat, Trash2, TriangleAlert, Upload, UserRound, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AvatarSheet, pickImage, type Picked } from '../components/AvatarSheet'
import { PinSheet } from '../components/Pin'
import { RecurringList } from '../components/forms'
import { extent, extentOf, SyncPanel, SyncState, wipe } from '../components/Sync'
import { Avatar, Field, Segmented, Sheet } from '../components/ui'
import { parseBackup, toCsv } from '../lib/budget'
import { backupName, desktop, idFromFile } from '../lib/backup'
import { dayLabel, iso, today } from '../lib/dates'
import { backupIsOld, exportFile, isInstalled, lastBackup, noteBackup } from '../lib/files'
import { CURRENCIES } from '../lib/format'
import { clearPin, lockNow, useLock } from '../lib/lock'
import { Band } from '../components/Band'
import { CorrectButton } from '../components/Correct'
import { allowErase, useErase } from '../lib/erase'
import { useStore } from '../lib/store'
import { previousCopies, syncAvailable, useSync, type PreviousCopy } from '../lib/sync'
import { TINTS } from '../lib/tints'
import { useToast, withUndo } from '../lib/toast'
import type { Data, Tint } from '../lib/types'
import { useMedia } from './Journal'

/** `state` : toujours affiché. `brief` : résumé vu sur téléphone, où les parties sont repliées pour tenir sur un écran. */
function Block({ title, icon: Icon, tint, state, brief, start = false, children }: { title: string; icon: LucideIcon; tint: Tint; state?: ReactNode; brief?: string; start?: boolean; children: ReactNode }) {
  const phone = useMedia('(max-width: 639px)')
  const [open, setOpen] = useState(start)
  const id = useId()
  const line = state ?? (phone && !open ? brief : undefined)
  return (
    <section className="panels-group">
      <div className="relative flex items-center gap-3">
        <span className="panels-icon" style={{ background: TINTS[tint].bg, color: TINTS[tint].d }}><Icon size={22} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl leading-tight font-bold">{phone ? <button className="text-left before:absolute before:-inset-4" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{title}</button> : title}</h2>
          {line && <p className="text-sm font-medium break-words text-soft">{line}</p>}
        </div>
        {phone && <ChevronDown size={20} aria-hidden="true" className={`shrink-0 text-soft ${open ? 'rotate-180' : ''}`} />}
      </div>
      <div id={id} hidden={phone && !open} className="mt-4">{children}</div>
    </section>
  )
}

/** Dernière étape avant de tout perdre : dit ce qui part, et propose la sauvegarde. */
function WipeSheet({ linked, onBackup, onClose }: { linked: boolean; onBackup: () => Promise<boolean>; onClose: () => void }) {
  const { txs, categories, goals, loans } = useStore()
  const [saved, setSaved] = useState<'non' | 'oui' | 'echec'>('non')
  const [busy, setBusy] = useState(false)
  // Le second clic d'un double-clic ne ferme pas la fenêtre et n'efface rien.
  const opened = useRef(performance.now())
  const settled = () => performance.now() - opened.current > 600
  const close = () => { if (settled() && !busy) onClose() }
  const erase = async () => {
    if (!settled() || busy) return
    setBusy(true)
    if (await wipe()) { void clearPin(); location.hash = '' } else setBusy(false)
  }
  const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`
  return (
    <Sheet title="Tout effacer ?" onClose={close}>
      <div className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-alert text-page"><TriangleAlert size={26} aria-hidden="true" /></span>
        <div className="min-w-0">
          <p>Tu vas perdre, sur cet appareil :</p>
          <ul className="mt-1.5 list-disc pl-5 font-semibold">
            <li>{count(txs.length, 'opération')}</li>
            <li>{count(categories.filter((c) => c.type === 'expense').length, 'budget')}</li>
            {goals.length > 0 && <li>{count(goals.length, 'envie')}</li>}
            {!!loans?.length && <li>{count(loans.length, 'crédit')}</li>}
          </ul>
        </div>
      </div>
      <p className="mt-4 text-soft">{linked ? 'Tes autres appareils reliés gardent leurs données. Si celui-ci est le seul relié, il te faudra une sauvegarde pour tout retrouver.' : 'Sans sauvegarde, tu ne pourras pas revenir en arrière.'}</p>
      <button type="button" className="btn btn-quiet mt-4 w-full" onClick={async () => setSaved(await onBackup() ? 'oui' : 'echec')}><Download size={18} />Sauvegarder d’abord</button>
      <p role="status" className={`mt-2 text-center text-sm font-medium ${saved === 'echec' ? 'text-alert' : 'text-soft'}`}>{saved === 'oui' ? 'Sauvegarde créée.' : saved === 'echec' ? 'Aucune sauvegarde n’a été créée.' : ''}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" data-autofocus="" className="btn btn-main flex-1" onClick={close}>Annuler</button>
        <button type="button" disabled={busy} className="btn flex-1 bg-alert whitespace-nowrap text-page" onClick={erase}>Oui, tout effacer</button>
      </div>
    </Sheet>
  )
}

export function Settings() {
  const s = useStore()
  const { enabled } = useLock()
  const { allowed: erasable, budgets: budgetsErasable } = useErase()
  const linked = useSync((x) => x.linked && x.status !== 'stopped')
  const [pin, setPinMode] = useState<'create' | 'change' | 'remove' | null>(null)
  const [pending, setPending] = useState<{ id: string; data: Omit<Data, 'ready'> } | null>(null)
  const [saves, setSaves] = useState<string[]>([])
  const refresh = () => { void desktop?.listBackups().then(setSaves).catch(() => setSaves([])) }
  useEffect(refresh, [])
  // Relu après chaque liaison : rejoindre met de côté ce qui était ici.
  const [copies, setCopies] = useState<PreviousCopy[]>([])
  useEffect(() => { if (syncAvailable) void previousCopies().then(setCopies).catch(() => {}) }, [linked])
  const [wiping, setWiping] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [picked, setPicked] = useState<Picked | null>(null)
  const [photoError, setPhotoError] = useState(false)
  const closePhoto = () => { if (picked) URL.revokeObjectURL(picked.url); setPicked(null) }
  const installed = isInstalled()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (pending) box.current?.scrollIntoView({ block: 'center' }) }, [pending])
  const done = lastBackup()
  const last = saves[0] && idFromFile(saves[0]).split('-save-')[1]

  const backup = async () => {
    const { name, avatar, currency, theme, categories, txs, recurring, goals, loans, fixes, carry } = s
    const { id, file } = backupName(name)
    const content = JSON.stringify({ app: 'epingle', version: 1, id, name, avatar, currency, theme, categories, txs, recurring, goals, loans, fixes, carry })
    try {
      if (desktop) {
        const saved = await desktop.saveBackup(file, content)
        setMsg({ ok: true, text: `${idFromFile(saved)} est enregistrée dans Documents, Epingle, Sauvegardes.` })
        refresh()
      } else {
        if (!(await exportFile(file, content, 'application/json'))) return false
        setMsg({ ok: true, text: `Sauvegarde ${id} créée.` })
      }
      noteBackup()
      return true
    } catch { setMsg({ ok: false, text: 'La sauvegarde n’a pas pu être enregistrée. Vérifie l’espace disponible et l’accès au dossier Documents.' }); return false }
  }

  const restore = (data: Omit<Data, 'ready'>) => {
    const { name, currency, theme } = s
    withUndo(() => { s.patch({ ...data, ready: true }); s.sync() }, 'Sauvegarde restaurée.')
    // Le retour en arrière ordinaire ne couvre pas ces trois réglages.
    const toast = useToast.getState().toast!
    useToast.setState({ toast: { ...toast, undo: () => { toast.undo!(); s.patch({ name, currency, theme }) } } })
    setPending(null)
    setMsg(null)
  }

  const load = async (label: string, read: () => Promise<string>) => {
    try {
      const text = await read()
      const data = parseBackup(text)
      const { id } = JSON.parse(text)
      setPending({ id: typeof id === 'string' ? id : label, data })
      setMsg(null)
    } catch { setPending(null); setMsg({ ok: false, text: 'Ce fichier n’est pas une sauvegarde Budget valide. Rien n’a été modifié.' }) }
  }

  return (
    <div>
      <Band scene="atelier" title="Réglages" />
      <div className="grid grid-cols-1 items-start gap-4 min-[1180px]:grid-cols-2 min-[1180px]:gap-5">
      <div className="grid min-w-0 grid-cols-1 gap-4 min-[1180px]:gap-5">
      <Block title="Ton profil" icon={UserRound} tint="rose" brief={s.name.trim() || 'Photo et prénom'}>
        <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          <label htmlFor="photo" className="cursor-pointer rounded-full"><Avatar src={s.avatar} name={s.name} className="size-24 text-4xl" /></label>
          <div className="flex flex-wrap gap-2">
            <label className="btn btn-quiet cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-brand">
              <Camera size={18} />{s.avatar ? 'Changer ma photo' : 'Ajouter ma photo'}
              <input id="photo" type="file" accept="image/*" className="sr-only" onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                try { setPicked(await pickImage(file)); setPhotoError(false) } catch { setPhotoError(true) }
              }} />
            </label>
            {s.avatar && <button className="btn btn-danger" onClick={() => withUndo(() => s.patch({ avatar: undefined }), 'Photo retirée.')}>Retirer</button>}
          </div>
          {picked && <AvatarSheet picked={picked} onClose={closePhoto} onSave={(avatar) => { withUndo(() => s.patch({ avatar }), 'Photo enregistrée.'); closePhoto() }} />}
          {photoError && <p role="alert" className="w-full text-sm font-medium text-alert">Cette image ne s’ouvre pas. Essaie un fichier JPEG ou PNG.</p>}
        </div>
        <Field label="Prénom ou nom" hint={`Tes sauvegardes s’appelleront ${backupName(s.name).id}`}>
          <input className="field" maxLength={30} autoComplete="given-name" value={s.name} onChange={(e) => s.patch({ name: e.target.value })} />
        </Field>
      </Block>
      <Block title="Affichage" icon={Palette} tint="citron" brief={`${{ auto: 'Automatique', light: 'Clair', dark: 'Sombre' }[s.theme]}, ${CURRENCIES.find((c) => c.code === s.currency)?.label ?? s.currency}`}>
        <div className="space-y-5">
          <Segmented label="Thème" value={s.theme} options={[['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']]} onChange={(theme) => s.patch({ theme })} />
          <Field label="Devise" hint="Change le symbole affiché, sans convertir les montants.">
            <select className="field" value={s.currency} onChange={(e) => s.patch({ currency: e.target.value })}>
              {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
          </Field>
        </div>
      </Block>
      <Block title="Reste du mois" icon={CalendarSync} tint="pistache" state={s.carry === false ? 'Chaque mois repart de zéro' : 'Ajouté au mois suivant'}>
        <p className="mb-4 text-soft">{s.carry === false ? 'Ce qui n’est pas dépensé reste dans son mois.' : 'Ce que tu n’as pas dépensé s’ajoute au mois suivant, avec ton salaire. Un dépassement en est retiré.'}{linked && ' Ce choix vaut pour tous tes appareils reliés.'}</p>
        <Segmented label="Reste du mois" value={s.carry === false ? 'non' : 'oui'} options={[['oui', 'Reporter'], ['non', 'Repartir de zéro']]} onChange={(v) => s.patch({ carry: v === 'non' ? false : undefined })} />
        <p className="mt-5 mb-3 text-soft">Le reste affiché n’est pas le bon ? Indique l’argent que tu as vraiment.</p>
        <CorrectButton />
      </Block>
      <Block title="Remboursements" icon={HandCoins} tint="orange" state={erasable ? 'Mode suppression activé' : 'Suppression bloquée'}>
        <p className="mb-4 text-soft">{erasable ? 'Tu peux supprimer un remboursement de crédit déjà noté. Pense à bloquer de nouveau une fois la correction faite.' : 'Un remboursement noté, par toi ou par quelqu’un qui te rembourse, ne peut plus être supprimé.'}{linked && ' Ce choix vaut seulement pour cet appareil.'}</p>
        <Segmented label="Suppression des remboursements" value={erasable ? 'oui' : 'non'} options={[['non', 'Bloquer'], ['oui', 'Autoriser']]} onChange={(v) => allowErase(v === 'oui')} />
      </Block>
      <Block title="Suppression d’un budget" icon={Trash2} tint="ciel" state={budgetsErasable ? 'Possible sans transfert' : 'Transfert obligatoire'}>
        <p className="mb-4 text-soft">{budgetsErasable ? 'Un budget qui contient encore de l’argent peut être supprimé sans transfert. Cet argent reste dans ton mois.' : 'Un budget qui contient encore de l’argent ne peut pas être supprimé : tu dois d’abord choisir où va cet argent.'}{linked && ' Ce choix vaut seulement pour cet appareil.'}</p>
        <Segmented label="Suppression d’un budget qui contient de l’argent" value={budgetsErasable ? 'oui' : 'non'} options={[['non', 'Bloquer'], ['oui', 'Autoriser']]} onChange={(v) => allowErase(v === 'oui', 'budgets')} />
      </Block>
      <Block title="Code d’accès" icon={Lock} tint="lilas" state={<><span aria-hidden="true" className={`mr-1.5 inline-block size-2.5 rounded-full ${enabled ? 'bg-in' : 'border-2 border-soft'}`} />{enabled ? 'Activé' : 'Désactivé'}</>}>
        <p className="mb-4 text-soft">{enabled ? 'Ton code est demandé à l’ouverture, après une minute en arrière-plan ou cinq minutes sans activité.' : 'Quatre chiffres demandés à l’ouverture, pour que personne ne lise tes comptes à ta place.'}{linked && ' C’est le même sur tous tes appareils reliés.'}</p>
        <div className="flex flex-wrap gap-2">
          {enabled ? (
            <>
              <button className="btn btn-quiet" onClick={lockNow}><Lock size={18} />Verrouiller</button>
              <button className="btn btn-quiet" onClick={() => setPinMode('change')}>Changer le code</button>
              <button className="btn btn-danger" onClick={() => setPinMode('remove')}>Retirer le code</button>
            </>
          ) : <button className="btn btn-main" onClick={() => setPinMode('create')}><Lock size={18} />Créer un code</button>}
        </div>
        {pin && <PinSheet mode={pin} onClose={() => setPinMode(null)} />}
      </Block>
      {matchMedia('(pointer: fine)').matches && (
        <Block title="Raccourcis clavier" icon={Keyboard} tint="citron">
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-5 gap-y-2.5">
            {[['N', 'Ajouter une opération'], ['1 à 4', 'Changer d’écran'], ['← →', 'Changer de mois'], ['/', 'Rechercher'], ['Ctrl+Z', 'Annuler la dernière action'], ...(enabled ? [['L', 'Verrouiller']] : []), ['Échap', 'Fermer une fenêtre']].map(([k, v]) => (
              <div key={k} className="contents"><dt><kbd className="rounded-lg bg-field px-2.5 py-1 font-sans text-sm font-semibold">{k}</kbd></dt><dd>{v}</dd></div>
            ))}
          </dl>
        </Block>
      )}
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-4 min-[1180px]:gap-5">
      <Block title="Opérations répétées chaque mois" icon={Repeat} tint="pistache" brief={s.recurring.length ? `${s.recurring.length} en cours` : 'Aucune pour l’instant'}><RecurringList /></Block>
      {syncAvailable && <Block title="Relier mes appareils" icon={Link2} tint="rose" state={<SyncState />}><SyncPanel /></Block>}
      <Block title="Sauvegarde" icon={Archive} tint="ciel" state={last ? `Dernière sur cet ordinateur : ${last}` : backupIsOld() ? 'Pense à faire une sauvegarde' : done ? `Dernière : ${dayLabel(done).toLowerCase()}` : undefined} brief="Garder ou retrouver tes données" start={backupIsOld()}>
        <p className="mb-3 text-soft">{linked ? 'Une suppression faite par erreur se répète sur tes autres appareils. Seule une sauvegarde permet alors de revenir en arrière.' : 'Tes données ne sont que sur cet appareil. S’il est perdu, seule une sauvegarde les ramène.'}</p>
        <ul className="mb-4 space-y-1.5 text-soft">
          <li><strong className="text-ink">Sauvegarder</strong> crée un fichier avec tout ce que contient l’app. Garde-le ailleurs que sur cet appareil. Ton code ne le protège pas.</li>
          <li><strong className="text-ink">Restaurer</strong> relit ce fichier, ici ou sur un autre appareil. Rien n’est remplacé sans ton accord.</li>
        </ul>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-main" onClick={backup}><Download size={18} />Sauvegarder</button>
          <label className="btn btn-quiet cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-brand"><Upload size={18} />Restaurer
            <input type="file" accept=".json,application/json" className="sr-only" onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              await load(file.name, () => file.text())
            }} />
          </label>
          <button className="btn btn-quiet" onClick={() => exportFile(`budget-${today()}.csv`, toCsv(s), 'text/csv')}><FileSpreadsheet size={18} />Exporter pour Excel</button>
        </div>
        {pending && (
          <div ref={box} role="group" aria-label="Restaurer cette sauvegarde ?" className="mt-4 rounded-2xl bg-page p-4">
            <p className="font-bold break-words">{pending.id}</p>
            <dl className="mt-2 mb-3 space-y-1">
              <div><dt className="inline text-soft">Dans ce fichier : </dt><dd className="inline font-medium">{extent(extentOf(pending.data.txs))}</dd></div>
              <div><dt className="inline text-soft">Dans l’app : </dt><dd className="inline font-medium">{extent(extentOf(s.txs))}</dd></div>
            </dl>
            <p className="mb-3">{extentOf(s.txs).last > extentOf(pending.data.txs).last && <strong className="text-alert">Ce fichier est plus ancien que tes données actuelles. </strong>}Il remplacera tout ce qui est dans l’app{linked && ', ici et sur tes autres appareils'}.</p>
            <button className="btn btn-main" onClick={() => restore(pending.data)}>Remplacer mes données</button>
            <button className="btn" onClick={() => setPending(null)}>Annuler</button>
          </div>
        )}
        {copies.length > 0 && (
          <div className="mt-6">
            <h3 className="font-bold">Versions remplacées en reliant cet appareil</h3>
            <ul className="mt-1 divide-y divide-line">
              {copies.map((c) => {
                const day = dayLabel(iso(new Date(c.at)))
                return (
                  <li key={c.at} className="flex items-center gap-3 py-2">
                    <span className="min-w-0 flex-1"><span className="block font-medium">{day}</span><span className="block text-sm text-soft">{extent(c.extent)}</span></span>
                    <button className="btn btn-quiet px-4 text-sm" aria-label={`Restaurer la version du ${day}`} onClick={() => void load(`Version remplacée, ${day.toLowerCase()}`, async () => c.json)}><History size={17} />Restaurer</button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
        {desktop && (
          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold">Sauvegardes sur cet ordinateur</h3>
              <button className="btn btn-quiet text-sm" onClick={() => void desktop?.openFolder()}><FolderOpen size={17} />Ouvrir le dossier</button>
            </div>
            {saves.length ? (
              <div className="mt-3 max-h-80 overflow-y-auto rounded-2xl bg-page">
                <table className="w-full text-left">
                  <thead className="sticky top-0 bg-page text-sm text-soft"><tr><th scope="col" className="px-4 py-2.5 font-semibold">Nom</th><th scope="col" className="px-4 py-2.5 text-right font-semibold">Action</th></tr></thead>
                  <tbody>
                {saves.map((f) => (
                  <tr key={f} className="border-t border-line">
                    <td className="tnum py-1.5 pl-4 text-[.95rem] font-medium [overflow-wrap:anywhere]">{idFromFile(f)}</td>
                    <td className="w-px py-1.5 pr-1 text-right"><button className="btn px-3! text-sm hover:bg-field" aria-label={`Restaurer ${idFromFile(f)}`} onClick={() => void load(idFromFile(f), () => desktop!.readBackup(f))}><History size={17} />Restaurer</button></td>
                  </tr>
                ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="mt-2 text-soft">Aucune pour l’instant. Clique sur « Sauvegarder » pour créer la première.</p>}
          </div>
        )}
        {msg && <p role="status" className={`mt-4 font-medium ${msg.ok ? '' : 'text-alert'}`}>{msg.text}</p>}
      </Block>
      {!installed && (
        <Block title="Installer sur iPhone, iPad ou Mac" icon={MonitorSmartphone} tint="orange">
          <ul className="space-y-3">
            <li><strong>iPhone et iPad :</strong> ouvre cette page dans Safari, touche Partager, puis « Sur l’écran d’accueil ».</li>
            <li><strong>Mac :</strong> ouvre cette page dans Safari, menu Fichier, puis « Ajouter au Dock ».</li>
            <li>L’app installée démarre vide. {linked ? 'Pour y retrouver tes données, touche « J’ai déjà Budget sur un autre appareil » et saisis un code donné ici.' : 'Pour y retrouver tes données, touche Sauvegarder ici, puis Restaurer dans l’app installée.'}</li>
          </ul>
        </Block>
      )}
      </div>
      </div>
      <section className="mt-8 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 rounded-[1.75rem] border-2 border-line p-5 sm:p-6">
        <div className="min-w-0"><h2 className="text-xl font-bold">Repartir de zéro</h2>
        <p className="mt-1 text-soft">{linked ? 'Efface tout de cet appareil et le délie. Tes autres appareils reliés ne changent pas : l’un d’eux pourra te donner un code pour tout retrouver. Si c’est le seul relié, fais d’abord une sauvegarde.' : 'Efface tout de cet appareil : opérations, budgets, envies et crédits. Sans sauvegarde, tu ne pourras pas revenir en arrière.'}</p></div>
        <div className="max-sm:-ml-5"><button type="button" className="btn btn-danger" onClick={() => setWiping(true)}>Tout effacer</button></div>
        {wiping && <WipeSheet linked={linked} onBackup={backup} onClose={() => setWiping(false)} />}
      </section>
    </div>
  )
}

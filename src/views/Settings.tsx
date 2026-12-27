import { Download, FileSpreadsheet, FolderOpen, History, Lock, Upload } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { PinSheet } from '../components/Pin'
import { RecurringList } from '../components/forms'
import { DangerButton, Field, Segmented } from '../components/ui'
import { parseBackup, toCsv } from '../lib/budget'
import { backupName, desktop, idFromFile } from '../lib/backup'
import { today } from '../lib/dates'
import { exportFile, isInstalled, markBackup } from '../lib/files'
import { CURRENCIES } from '../lib/format'
import { clearPin, lockNow, useLock } from '../lib/lock'
import { useStore } from '../lib/store'
import type { Data } from '../lib/types'

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-t border-line py-7"><h2 className="mb-4 text-xl font-bold">{title}</h2>{children}</section>
)

export function Settings() {
  const s = useStore()
  const { enabled } = useLock()
  const [pin, setPinMode] = useState<'create' | 'change' | 'remove' | null>(null)
  const [pending, setPending] = useState<{ id: string; data: Omit<Data, 'ready'> } | null>(null)
  const [saves, setSaves] = useState<string[]>([])
  const refresh = () => { void desktop?.listBackups().then(setSaves).catch(() => setSaves([])) }
  useEffect(refresh, [])
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const installed = isInstalled()

  const backup = async () => {
    const { name, currency, theme, categories, txs, recurring, goals } = s
    const { id, file } = backupName(name)
    const content = JSON.stringify({ app: 'epingle', version: 1, id, name, currency, theme, categories, txs, recurring, goals })
    try {
      if (desktop) {
        const saved = await desktop.saveBackup(file, content)
        setMsg({ ok: true, text: `${idFromFile(saved)} est enregistrée dans Documents, Epingle, Sauvegardes.` })
        refresh()
      } else {
        if (!(await exportFile(file, content, 'application/json'))) return
        setMsg({ ok: true, text: `Sauvegarde ${id} créée.` })
      }
      markBackup()
    } catch { setMsg({ ok: false, text: 'La sauvegarde n’a pas pu être enregistrée. Vérifie l’espace disponible et l’accès au dossier Documents.' }) }
  }

  const load = async (label: string, read: () => Promise<string>) => {
    try {
      const text = await read()
      const data = parseBackup(text)
      const { id } = JSON.parse(text)
      setPending({ id: typeof id === 'string' ? id : label, data })
      setMsg(null)
    } catch { setPending(null); setMsg({ ok: false, text: 'Ce fichier n’est pas une sauvegarde Épingle valide. Rien n’a été modifié.' }) }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-4xl font-extrabold tracking-tight">Réglages</h1>
      <Block title="Ton nom">
        <Field label="Prénom ou nom" hint={`Tes sauvegardes s’appelleront ${backupName(s.name).id}`}>
          <input className="field" maxLength={30} autoComplete="given-name" value={s.name} onChange={(e) => s.patch({ name: e.target.value })} />
        </Field>
      </Block>
      <Block title="Affichage">
        <div className="space-y-5">
          <Segmented label="Thème" value={s.theme} options={[['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']]} onChange={(theme) => s.patch({ theme })} />
          <Field label="Devise" hint="Change le symbole affiché, sans convertir les montants.">
            <select className="field" value={s.currency} onChange={(e) => s.patch({ currency: e.target.value })}>
              {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
          </Field>
        </div>
      </Block>
      <Block title="Code d’accès">
        <p className="mb-4 text-soft">{enabled ? 'Ton code est demandé à l’ouverture, après une minute en arrière-plan ou cinq minutes sans activité.' : 'Quatre chiffres demandés à l’ouverture, pour que personne ne lise tes comptes à ta place.'}</p>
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
      <Block title="Opérations répétées chaque mois"><RecurringList /></Block>
      <Block title="Sauvegarde">
        <p className="mb-4 text-soft">Tes données restent sur cet appareil, sans compte ni serveur. Le fichier de sauvegarde n’est pas protégé par ton code. Enregistre-en une de temps en temps, ou pour passer d’un appareil à l’autre.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-quiet" onClick={backup}><Download size={18} />Sauvegarder</button>
          <label className="btn btn-quiet cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-brand"><Upload size={18} />Restaurer
            <input type="file" accept=".json,application/json" className="sr-only" onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              await load(file.name, () => file.text())
            }} />
          </label>
          <button className="btn btn-quiet" onClick={() => exportFile(`epingle-${today()}.csv`, toCsv(s), 'text/csv')}><FileSpreadsheet size={18} />Exporter pour Excel</button>
        </div>
        {pending && (
          <div className="mt-4 rounded-2xl bg-field p-4">
            <p className="mb-3"><strong>{pending.id}</strong> contient {pending.data.txs.length} opérations. Elle remplacera tout ce qui est dans l’app.</p>
            <button className="btn btn-main" onClick={() => { s.patch({ ...pending.data, ready: true }); s.sync(); setPending(null); setMsg({ ok: true, text: 'Sauvegarde restaurée.' }) }}>Remplacer mes données</button>
            <button className="btn" onClick={() => setPending(null)}>Annuler</button>
          </div>
        )}
        {desktop && (
          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold">Sauvegardes sur cet ordinateur</h3>
              <button className="btn btn-quiet text-sm" onClick={() => void desktop?.openFolder()}><FolderOpen size={17} />Ouvrir le dossier</button>
            </div>
            {saves.length ? (
              <ul className="mt-2 max-h-72 divide-y divide-line overflow-y-auto">
                {saves.map((f) => (
                  <li key={f} className="flex flex-wrap items-center justify-between gap-x-3 py-1.5">
                    <span className="tnum min-w-0 font-medium break-words">{idFromFile(f)}</span>
                    <button className="btn text-sm" aria-label={`Restaurer ${idFromFile(f)}`} onClick={() => void load(idFromFile(f), () => desktop!.readBackup(f))}><History size={17} />Restaurer</button>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-soft">Aucune pour l’instant. Clique sur « Sauvegarder » pour créer la première.</p>}
          </div>
        )}
        {msg && <p role="status" className={`mt-4 font-medium ${msg.ok ? '' : 'text-alert'}`}>{msg.text}</p>}
      </Block>
      {matchMedia('(pointer: fine)').matches && (
        <Block title="Raccourcis clavier">
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-5 gap-y-2.5">
            {[['N', 'Ajouter une opération'], ['1 à 4', 'Changer d’écran'], ['← →', 'Changer de mois'], ['/', 'Rechercher'], ...(enabled ? [['L', 'Verrouiller']] : []), ['Échap', 'Fermer une fenêtre']].map(([k, v]) => (
              <div key={k} className="contents"><dt><kbd className="rounded-lg bg-field px-2.5 py-1 font-sans text-sm font-semibold">{k}</kbd></dt><dd>{v}</dd></div>
            ))}
          </dl>
        </Block>
      )}
      {!installed && (
        <Block title="Installer sur iPhone, iPad ou Mac">
          <ul className="space-y-3">
            <li><strong>iPhone et iPad :</strong> ouvre cette page dans Safari, touche Partager, puis « Sur l’écran d’accueil ».</li>
            <li><strong>Mac :</strong> ouvre cette page dans Safari, menu Fichier, puis « Ajouter au Dock ».</li>
            <li>L’app installée démarre vide. Pour y retrouver tes données, touche Sauvegarder ici, puis Restaurer dans l’app installée.</li>
          </ul>
        </Block>
      )}
      <Block title="Repartir de zéro">
        <p className="mb-2 text-soft">Efface toutes les opérations, tous les budgets et toutes les envies de cet appareil.</p>
        <div className="-ml-5"><DangerButton onConfirm={() => { s.reset(); void clearPin(); location.hash = '' }}>Tout effacer</DangerButton></div>
      </Block>
    </div>
  )
}

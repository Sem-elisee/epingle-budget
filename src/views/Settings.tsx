import { Download, FileSpreadsheet, Lock, Upload } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { PinSheet } from '../components/Pin'
import { RecurringList } from '../components/forms'
import { DangerButton, Field, Segmented } from '../components/ui'
import { parseBackup, toCsv } from '../lib/budget'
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
  const [pending, setPending] = useState<Omit<Data, 'ready'> | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const installed = isInstalled()

  const backup = async () => {
    const { name, currency, theme, categories, txs, recurring, goals } = s
    const ok = await exportFile(`epingle-${today()}.json`, JSON.stringify({ app: 'epingle', version: 1, name, currency, theme, categories, txs, recurring, goals }), 'application/json')
    if (ok) markBackup()
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-4xl font-extrabold tracking-tight">Réglages</h1>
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
              try { setPending(parseBackup(await file.text())); setMsg(null) }
              catch { setPending(null); setMsg({ ok: false, text: 'Ce fichier n’est pas une sauvegarde Épingle valide. Rien n’a été modifié.' }) }
            }} />
          </label>
          <button className="btn btn-quiet" onClick={() => exportFile(`epingle-${today()}.csv`, toCsv(s), 'text/csv')}><FileSpreadsheet size={18} />Exporter pour Excel</button>
        </div>
        {pending && (
          <div className="mt-4 rounded-2xl bg-field p-4">
            <p className="mb-3">Cette sauvegarde contient {pending.txs.length} opérations. Elle remplacera tout ce qui est dans l’app.</p>
            <button className="btn btn-main" onClick={() => { s.patch({ ...pending, ready: true }); s.sync(); setPending(null); setMsg({ ok: true, text: 'Sauvegarde restaurée.' }) }}>Remplacer mes données</button>
            <button className="btn" onClick={() => setPending(null)}>Annuler</button>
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

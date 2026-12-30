import { Check } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Art, LevelArt } from '../components/Art'
import { JoinSheet } from '../components/Sync'
import { Field } from '../components/ui'
import { isInstalled, markBackup } from '../lib/files'
import { CURRENCIES, parseMoney } from '../lib/format'
import { STARTERS, useStore } from '../lib/store'
import { syncAvailable } from '../lib/sync'
import { markExample } from './Board'

const installed = isInstalled()
/** Les papiers épinglés à côté du logo. */
const WALL = [['maison', 'lilas'], ['voyage', 'ciel'], ['courses', 'pistache']] as const

/** En haut sur téléphone, pour être lu avant de remplir ; sous le bouton sur grand écran. */
const InstallTip = ({ className }: { className: string }) => (
  <p className={`max-w-xl rounded-2xl bg-field p-4 text-sm ${className}`}><strong>Sur iPhone ou Mac, installe l’app avant de commencer.</strong> Dans Safari : Partager, puis « Sur l’écran d’accueil » (iPhone) ou Fichier, puis « Ajouter au Dock » (Mac). L’app installée a son propre espace : ce que tu saisis ici n’y apparaîtra pas.</p>
)

export function Welcome() {
  const { start, startDemo } = useStore()
  const [name, setName] = useState('')
  const [currency, setCurrency] = useState('EUR')
  const [income, setIncome] = useState('')
  const [payday, setPayday] = useState('1')
  const [picks, setPicks] = useState(['maison', 'courses', 'transport', 'resto', 'loisirs', 'abos'])
  const [tried, setTried] = useState(false)
  const [joining, setJoining] = useState(false)
  const cents = income.trim() ? parseMoney(income, currency) : 0
  const day = Number(payday)
  const dayOk = Number.isInteger(day) && day >= 1 && day <= 31

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (cents === null || !dayOk) return
    navigator.storage?.persist?.()
    markBackup() // le rappel mensuel part d'aujourd'hui
    start({ name: name.trim(), currency, income: cents, payday: day, picks })
  }

  return (
    <main className="mx-auto max-w-3xl px-5 pt-[max(1.75rem,env(safe-area-inset-top))] pb-16 sm:px-8 sm:pt-12 lg:grid lg:max-w-7xl lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr] lg:gap-x-16 xl:gap-x-20">
      <div>
      <div className="mb-5 flex items-center justify-between gap-4 sm:mb-7">
        <img data-logo src="./logo.svg" alt="" className="dark:ring-2 dark:ring-white/25 size-14 rounded-2xl" />
        <div className="wall" aria-hidden="true">
          {WALL.map(([scene, tint]) => <span key={scene}><Art scene={scene} tint={tint} /></span>)}
        </div>
      </div>
      <h1 className="text-5xl leading-[1] font-extrabold tracking-tight sm:text-6xl xl:text-7xl">Ton budget, épinglé au mur</h1>
      <p className="mt-4 max-w-lg text-lg text-soft">Chaque épingle est un budget. Sa couleur se vide quand tu dépenses : un coup d’œil suffit pour savoir où tu en es.</p>
      {syncAvailable && <button type="button" className="btn mt-2 -ml-5 text-left text-brand underline underline-offset-4" onClick={() => setJoining(true)}>J’ai déjà Budget sur un autre appareil</button>}
      {!installed && <InstallTip className="mt-5 lg:hidden" />}
      {joining && <JoinSheet onClose={() => setJoining(false)} />}
      </div>
      <form noValidate onSubmit={submit} className="mt-9 space-y-8 lg:contents">
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <h2 className="mb-3 text-xl font-bold">Choisis tes premières épingles</h2>
          <div role="group" aria-label="Budgets de départ" className="grid grid-cols-3 gap-x-2 gap-y-4 min-[370px]:grid-cols-4 sm:gap-4 lg:grid-cols-3 lg:gap-5 xl:grid-cols-4">
            {STARTERS.map((s) => {
              const on = picks.includes(s.id)
              return (
                <button key={s.id} type="button" aria-pressed={on} onClick={() => setPicks(on ? picks.filter((p) => p !== s.id) : [...picks, s.id])} className="self-start text-left">
                  <span className="relative block aspect-[5/6] overflow-hidden rounded-2xl sm:rounded-3xl">
                    <LevelArt level={on ? 1 : 0} scene={s.scene} tint={s.tint} />
                    <span className={`absolute right-2 bottom-2 grid size-6 place-items-center rounded-full sm:size-8 ${on ? 'bg-ink text-page' : 'border-2 border-soft bg-page'}`}>{on && <Check size={17} strokeWidth={3} />}</span>
                  </span>
                  <span className={`mt-2 block text-xs font-semibold sm:text-sm ${on ? '' : 'text-soft'}`}>{s.name}</span>
                </button>
              )
            })}
          </div>
        </div>
        <div className="space-y-6 lg:mt-8">
        <Field label="Ton prénom ou nom" hint="Facultatif. Sert à nommer tes sauvegardes.">
          <input className="field" maxLength={30} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Devise">
            <select className="field" value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</select>
          </Field>
          <Field label="Revenu par mois" hint="Facultatif. Sert à proposer tes plafonds." error={tried && cents === null ? 'Saisis un nombre, par exemple 1800.' : undefined}>
            <input className="field tnum" inputMode="decimal" autoComplete="off" value={income} onChange={(e) => setIncome(e.target.value)} />
          </Field>
          <Field label="Reçu le" hint="Jour du mois" error={tried && !dayOk ? 'Entre 1 et 31.' : undefined}>
            <input className="field tnum" inputMode="numeric" value={payday} onChange={(e) => setPayday(e.target.value)} />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-main px-7">Créer mon tableau</button>
          <button type="button" className="btn btn-quiet" onClick={() => { markBackup(); startDemo(); markExample() }}>Voir un exemple rempli</button>
        </div>
        {!installed && <InstallTip className="max-lg:hidden" />}
        <p className="text-sm text-soft">Tout reste sur cet appareil{syncAvailable && ', sauf si tu le relies à un autre'}. Pas de compte, pas de pub.</p>
        </div>
      </form>
    </main>
  )
}

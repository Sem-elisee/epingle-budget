import { CalendarClock, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { LevelArt, MonthArt } from '../components/Art'
import type { SheetState } from '../components/forms'
import { saved, spentByCategory, summary, upcoming } from '../lib/budget'
import { addMonths, dayInMonth, daysInMonth, monthLabel, monthName, monthOf, shortDate, today } from '../lib/dates'
import { backupIsOld } from '../lib/files'
import { useLock } from '../lib/lock'
import { PinSheet } from '../components/Pin'
import { money } from '../lib/format'
import { useStore } from '../lib/store'
import { Avatar } from '../components/ui'

export function MonthNav({ month, setMonth }: { month: string; setMonth: (m: string) => void }) {
  const now = monthOf(today())
  return (
    <div className="flex flex-wrap items-center">
      <button className="icon-btn" aria-label="Mois précédent" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft size={22} /></button>
      <span aria-live="polite" className="min-w-32 text-center font-display text-lg font-bold">{monthLabel(month)}</span>
      <button className="icon-btn disabled:opacity-30" aria-label="Mois suivant" disabled={month >= now} onClick={() => setMonth(addMonths(month, 1))}><ChevronRight size={22} /></button>
      {month !== now && <button className="btn btn-quiet ml-1 px-4 text-sm" onClick={() => setMonth(now)}>Ce mois-ci</button>}
    </div>
  )
}

function useColumns() {
  const count = () => (innerWidth < 640 ? 2 : innerWidth < 1000 ? 3 : innerWidth < 1400 ? 4 : 5)
  const [n, setN] = useState(count)
  useEffect(() => {
    const f = () => setN(count())
    addEventListener('resize', f)
    return () => removeEventListener('resize', f)
  }, [])
  return n
}

/** `h` : hauteur de l'image pour une largeur de 1, sert aussi à équilibrer les colonnes. */
interface Pin { key: string; h: number; node: ReactNode }

function Masonry({ pins }: { pins: Pin[] }) {
  const cols = Array.from({ length: useColumns() }, () => ({ h: 0, pins: [] as Pin[] }))
  for (const p of pins) {
    const col = cols.reduce((a, b) => (b.h < a.h - 0.01 ? b : a))
    col.pins.push(p)
    col.h += p.h + 0.4
  }
  return (
    <div className="flex items-start gap-3 sm:gap-5">
      {cols.map((c, i) => <div key={i} className="flex min-w-0 flex-1 flex-col gap-5 sm:gap-7">{c.pins.map((p) => <div key={p.key}>{p.node}</div>)}</div>)}
    </div>
  )
}

const PIN_HINT = 'epingle-conseil-code'

/** Un seul conseil à la fois : d'abord le code, puis la sauvegarde. */
function Hint({ many }: { many: boolean }) {
  const enabled = useLock((s) => s.enabled)
  const [seen, setSeen] = useState(() => !!localStorage.getItem(PIN_HINT))
  const [later, setLater] = useState(false)
  const [creating, setCreating] = useState(false)
  const box = 'mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-3xl bg-field py-2 pr-2 pl-5 max-sm:text-sm'
  if (creating) return <PinSheet mode="create" onClose={() => setCreating(false)} />
  if (!enabled && !seen) return (
    <div className={box}>
      <p className="min-w-48 flex-1 font-medium max-sm:mt-1 max-sm:basis-full">Protège tes comptes avec un code à 4 chiffres.</p>
      <button className="btn" onClick={() => { localStorage.setItem(PIN_HINT, '1'); setSeen(true) }}>Non merci</button>
      <button className="btn bg-ink text-page" onClick={() => setCreating(true)}>Créer un code</button>
    </div>
  )
  if (many && !later && backupIsOld()) return (
    <div className={box}>
      <p className="min-w-48 flex-1 font-medium max-sm:mt-1 max-sm:basis-full">Pense à faire une sauvegarde : si l’appareil est perdu, tes comptes aussi.</p>
      <button className="btn" onClick={() => setLater(true)}>Plus tard</button>
      <a className="btn bg-ink text-page" href="#reglages">Aller à la sauvegarde</a>
    </div>
  )
  return null
}

/** « d’avril », mais « de mars ». */
const ofMonth = (month: string) => (/^[aeiouy]/.test(monthName(month)) ? 'd’' : 'de ') + monthName(month)
const badge = 'tnum absolute top-3 left-3 rounded-full bg-white px-3 py-1 text-sm font-bold'

/** Une épingle : le pourcentage dit la part de l'image encore en couleur. */
function PinButton({ h, level, art, over = false, name, onClick, children }: { h: number; level: number | null; art: ReactNode; over?: boolean; name: string; onClick: () => void; children: ReactNode }) {
  return (
    <button className="board-pin block w-full text-left" onClick={onClick}>
      <span className="board-pin-frame relative block overflow-hidden rounded-3xl" style={{ aspectRatio: `1 / ${h}` }}>
        <span className="board-pin-art absolute inset-0">{art}</span>
        {over ? <span className={`${badge} text-paper-alert`}>Dépassé</span>
          : level !== null && <span className={`${badge} text-paper-ink`}>{Math.floor(Math.min(1, Math.max(0, level)) * 100)} %</span>}
      </span>
      <span className="board-pin-name mt-3 block px-1 font-display text-lg leading-tight font-bold break-words">{name}</span>
      <span className="tnum mt-1 block px-1 text-sm leading-snug text-soft">{children}</span>
    </button>
  )
}

const FILTERS = [['all', 'Tout'], ['budget', 'Budgets'], ['goal', 'Envies']] as const

export function Board({ month, setMonth, open }: { month: string; setMonth: (m: string) => void; open: (s: SheetState) => void }) {
  const data = useStore()
  const { currency } = data
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('all')
  const s = summary(data, month, today())
  const spent = spentByCategory(data.txs, month)
  const m = (c: number) => money(c, currency, { round: Math.abs(c) >= 100000 })
  const strong = (text: string, alert = false) => <span className={`font-semibold ${alert ? 'text-alert' : 'text-ink'}`}>{text}</span>
  const envelopes = data.categories.filter((c) => c.type === 'expense' && (c.id !== 'autre' || c.budget > 0 || spent[c.id]))
  const max = Math.max(1, ...envelopes.map((c) => c.budget))

  const budgets: Pin[] = envelopes.map((c) => {
    const used = spent[c.id] ?? 0
    const left = c.budget - used
    const level = c.budget ? left / c.budget : null
    // Plus le budget est gros, plus l'épingle est haute.
    const h = 0.8 + 0.75 * Math.sqrt(c.budget / max)
    return {
      key: c.id, h, node: (
        <PinButton h={h} level={level} over={level !== null && left < 0} name={c.name} onClick={() => open({ kind: 'envelope', id: c.id, month })}
          art={<LevelArt level={level ?? 1} scene={c.scene} tint={c.tint} />}>
          {level === null ? <>{strong(m(used))} dépensés</> : left < 0 ? <>{strong(`Dépassé de ${m(-left)}`, true)} sur {m(c.budget)}</> : <>Reste {strong(m(left))} sur {m(c.budget)}</>}
        </PinButton>
      ),
    }
  })

  const goals: Pin[] = data.goals.filter((g) => !g.done).map((g) => ({
    key: g.id, h: 1.25, node: (
      <PinButton h={1.25} level={saved(g) / g.target} name={g.name} onClick={() => open({ kind: 'goalView', id: g.id })}
        art={<LevelArt level={saved(g) / g.target} scene={g.scene} tint={g.tint} photo={g.photo} />}>
        {strong(m(saved(g)))} de côté sur {m(g.target)}
      </PinButton>
    ),
  }))

  const canFilter = budgets.length > 0 && goals.length > 0
  const shown = canFilter ? filter : 'all'
  const pins = shown === 'goal' ? [...goals] : [...budgets]
  // Une envie toutes les deux enveloppes, pour un tableau mélangé.
  if (shown === 'all') goals.forEach((g, i) => pins.splice(Math.min(pins.length, 2 + i * 3), 0, g))

  const add = (kind: 'category' | 'goal', title: string, text: string): Pin => ({
    key: kind, h: 0.6, node: (
      <button className="flex w-full flex-col items-start gap-6 rounded-3xl border-2 border-dashed border-line p-4 text-left hover:border-soft sm:p-5" onClick={() => open({ kind })}>
        <Plus size={24} /><span><span className="block font-display text-lg leading-tight font-bold">{title}</span><span className="mt-1 block text-sm text-soft">{text}</span></span>
      </button>
    ),
  })
  if (s.current && shown !== 'budget') pins.push(add('goal', 'Épingler une envie', 'Un projet, sa photo, son prix'))
  if (s.current && shown !== 'goal') pins.push(add('category', 'Créer un budget', 'Avec un plafond par mois'))

  const due = s.current ? upcoming(data.recurring, month) : []
  const income = s.income + s.expected
  const noIncome = s.current && income === 0
  const level = income > 0 && s.left > 0 ? s.left / income : 0
  const amount = m(s.current ? Math.abs(s.left) : s.left)
  const facts: [string, number][] = [
    ['Revenus', income], ['Dépensé', s.spent],
    s.current ? ['Factures à venir', s.bills] : ['Dépense par jour', Math.round(s.spent / daysInMonth(month))],
    ['Mis de côté', s.putAside],
  ]
  // Une phrase sous le montant, quand elle apprend quelque chose.
  const note = s.current
    ? s.left > 0 ? `soit ${money(s.perDay, currency, { round: true })} par jour jusqu’à la fin du mois`
      : s.left < 0 ? (s.daysLeft > 1 ? `et le mois dure encore ${s.daysLeft} jours` : 'et c’est le dernier jour du mois') : ''
    : s.left < 0 ? 'Tu as dépassé tes revenus' : income > 0 ? `soit ${Math.floor(level * 100)} % de tes revenus` : ''

  return (
    <>
      <header className="mb-6">
        <div className="board-top mb-2 flex items-start sm:mb-4 lg:-ml-3">
          {/* Sur grand écran, le logo est dans la barre latérale. L'écran d'ouverture vient se poser sur data-logo. */}
          <img data-logo src="./logo.svg" alt="" className="dark:ring-2 dark:ring-white/25 my-1.5 size-8 shrink-0 rounded-[.6rem] min-[360px]:my-0.5 min-[360px]:mr-1 min-[360px]:size-10 min-[360px]:rounded-xl lg:hidden" />
          <MonthNav month={month} setMonth={setMonth} />
          <a href="#reglages" aria-label="Ton profil" className="ml-auto shrink-0 rounded-full lg:hidden"><Avatar src={data.avatar} name={data.name} className="size-11 text-lg" /></a>
        </div>
        <div className={`grid gap-3 sm:gap-5 ${due.length ? 'lg:grid-cols-[minmax(0,1fr)_17rem]' : ''}`}>
          <div className="board-month relative overflow-hidden rounded-[1.75rem] sm:rounded-[2.25rem]">
            <MonthArt month={month} level={level} />
            {/* Le nuage est blanc dans les deux thèmes : le montant se lit à tous les niveaux. */}
            <div className="board-cloud">
              {noIncome ? (
                <>
                  <h1 className="max-w-[10em] text-2xl leading-[1.1] font-extrabold tracking-tight sm:text-4xl">Commence par ton revenu {ofMonth(month)}</h1>
                  <button className="btn mt-3 bg-paper-brand text-white sm:mt-4" onClick={() => open({ kind: 'tx' })}><Plus size={18} />Ajouter une opération</button>
                </>
              ) : (
                <>
                  <h1>
                    <span className="block text-lg font-semibold sm:text-2xl">{!s.current ? `Bilan ${ofMonth(month)}` : s.left < 0 ? 'Tu dépasses de' : 'Il te reste'}</span>
                    <span className={`board-amount tnum block font-extrabold tracking-tight whitespace-nowrap ${s.left < 0 ? 'text-paper-alert' : ''}`} style={{ '--n': amount.length } as CSSProperties}>{amount}</span>
                  </h1>
                  {note && <p className="text-sm text-paper-soft sm:text-base">{note}</p>}
                </>
              )}
            </div>
          </div>
          {due.length > 0 && (
            <section aria-labelledby="a-venir" className="board-due bg-field">
              <h2 id="a-venir" className="flex shrink-0 items-center gap-2 font-bold lg:text-lg"><CalendarClock size={19} />À venir</h2>
              <ul>
                {due.slice(0, 4).map((r) => (
                  <li key={r.id}>
                    <span className="block truncate font-semibold">{r.note || data.categories.find((c) => c.id === r.categoryId)?.name}</span>
                    <span className="tnum flex justify-between gap-x-3 whitespace-nowrap text-soft"><span>{shortDate(dayInMonth(month, r.day))}</span><span className={r.type === 'income' ? 'text-gain' : 'text-loss'}>{money(r.type === 'income' ? r.amount : -r.amount, currency, { sign: true })}</span></span>
                  </li>
                ))}
                {due.length > 4 && <li className="text-soft">Et {due.length - 4} {due.length > 5 ? 'autres' : 'autre'}</li>}
              </ul>
            </section>
          )}
        </div>
        <dl className="board-facts mt-4 grid grid-cols-2 gap-x-3 gap-y-2.5 px-1 sm:mt-6 sm:grid-cols-4 sm:gap-x-5" style={{ '--n': Math.max(...facts.map(([, v]) => m(v).length)) } as CSSProperties}>
          {facts.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-sm text-soft">{k}</dt><dd className="tnum font-display leading-tight font-bold whitespace-nowrap">{m(v)}</dd></div>)}
        </dl>
      </header>
      <Hint many={data.txs.length > 20} />
      {canFilter && (
        <div role="group" aria-label="Choisir les épingles à voir" className="mb-4 flex gap-2 sm:mb-5">
          {FILTERS.map(([id, label]) => <button key={id} aria-pressed={shown === id} className={`btn px-4 ${shown === id ? 'bg-ink text-page' : 'btn-quiet'}`} onClick={() => setFilter(id)}>{label}</button>)}
        </div>
      )}
      <Masonry pins={pins} />
    </>
  )
}

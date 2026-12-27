import { CalendarClock, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { LevelArt } from '../components/Art'
import type { SheetState } from '../components/forms'
import { saved, spentByCategory, summary, upcoming } from '../lib/budget'
import { addMonths, dayInMonth, monthLabel, monthName, monthOf, shortDate, today } from '../lib/dates'
import { backupIsOld } from '../lib/files'
import { useLock } from '../lib/lock'
import { PinSheet } from '../components/Pin'
import { money } from '../lib/format'
import { useStore } from '../lib/store'

export function MonthNav({ month, setMonth }: { month: string; setMonth: (m: string) => void }) {
  const now = monthOf(today())
  return (
    <div className="flex flex-wrap items-center">
      <button className="icon-btn" aria-label="Mois précédent" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft size={22} /></button>
      <span aria-live="polite" className="min-w-36 text-center font-semibold">{monthLabel(month)}</span>
      <button className="icon-btn disabled:opacity-30" aria-label="Mois suivant" disabled={month >= now} onClick={() => setMonth(addMonths(month, 1))}><ChevronRight size={22} /></button>
      {month !== now && <button className="btn btn-quiet ml-1 text-sm" onClick={() => setMonth(now)}>Ce mois-ci</button>}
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
  const box = 'mb-8 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-3xl bg-field py-3 pr-3 pl-5'
  if (creating) return <PinSheet mode="create" onClose={() => setCreating(false)} />
  if (!enabled && !seen) return (
    <div className={box}>
      <p className="min-w-48 flex-1 font-medium">Protège tes comptes avec un code à 4 chiffres.</p>
      <button className="btn" onClick={() => { localStorage.setItem(PIN_HINT, '1'); setSeen(true) }}>Non merci</button>
      <button className="btn bg-ink text-page" onClick={() => setCreating(true)}>Créer un code</button>
    </div>
  )
  if (many && !later && backupIsOld()) return (
    <div className={box}>
      <p className="min-w-48 flex-1 font-medium">Pense à faire une sauvegarde : si l’appareil est perdu, tes comptes aussi.</p>
      <button className="btn" onClick={() => setLater(true)}>Plus tard</button>
      <a className="btn bg-ink text-page" href="#reglages">Aller à la sauvegarde</a>
    </div>
  )
  return null
}

export function Board({ month, setMonth, open }: { month: string; setMonth: (m: string) => void; open: (s: SheetState) => void }) {
  const data = useStore()
  const { currency } = data
  const s = summary(data, month, today())
  const spent = spentByCategory(data.txs, month)
  const m = (c: number) => money(c, currency, { round: Math.abs(c) >= 100000 })
  const envelopes = data.categories.filter((c) => c.type === 'expense' && (c.id !== 'autre' || c.budget > 0 || spent[c.id]))
  const max = Math.max(1, ...envelopes.map((c) => c.budget))

  const pins: Pin[] = envelopes.map((c) => {
    const used = spent[c.id] ?? 0
    const left = c.budget - used
    // Plus le budget est gros, plus l'épingle est haute.
    const h = 0.8 + 0.75 * Math.sqrt(c.budget / max)
    return {
      key: c.id, h, node: (
        <button className="block w-full text-left" onClick={() => open({ kind: 'envelope', id: c.id, month })}>
          <span className="relative block overflow-hidden rounded-3xl" style={{ aspectRatio: `1 / ${h}` }}><LevelArt level={c.budget ? left / c.budget : 1} scene={c.scene} tint={c.tint} />
            {c.budget > 0 && left < 0 && <span className="absolute top-3 left-3 rounded-full bg-white px-3 py-1 text-sm font-bold text-[#b3201b]">Dépassé</span>}</span>
          <span className="mt-2.5 block px-1 leading-snug font-semibold">{c.name}</span>
          <span className={`tnum block px-1 text-sm ${c.budget && left < 0 ? 'font-semibold text-alert' : 'text-soft'}`}>
            {!c.budget ? `${m(used)} dépensés` : left < 0 ? `Dépassé de ${m(-left)}` : `Reste ${m(left)} sur ${m(c.budget)}`}
          </span>
        </button>
      ),
    }
  })

  const goals: Pin[] = data.goals.filter((g) => !g.done).map((g) => ({
    key: g.id, h: 1.25, node: (
      <button className="block w-full text-left" onClick={() => open({ kind: 'goalView', id: g.id })}>
        <span className="relative block overflow-hidden rounded-3xl" style={{ aspectRatio: '1 / 1.25' }}>
          <LevelArt level={saved(g) / g.target} scene={g.scene} tint={g.tint} photo={g.photo} />
          <span className="tnum absolute top-3 left-3 rounded-full bg-white px-3 py-1 text-sm font-bold text-[#2a1533]">{Math.min(100, Math.floor((saved(g) / g.target) * 100))} %</span>
        </span>
        <span className="mt-2.5 block px-1 leading-snug font-semibold">{g.name}</span>
        <span className="tnum block px-1 text-sm text-soft">{m(saved(g))} de côté sur {m(g.target)}</span>
      </button>
    ),
  }))

  const due = s.current ? upcoming(data.recurring, month).slice(0, 4) : []
  if (due.length) goals.push({
    key: 'due', h: 0.35 + due.length * 0.28, node: (
      <div className="rounded-3xl bg-field p-4 sm:p-5">
        <h3 className="flex items-center gap-2 font-bold"><CalendarClock size={19} />À venir</h3>
        <ul className="mt-3 space-y-3 text-sm">
          {due.map((r) => (
            <li key={r.id}>
              <span className="block font-medium break-words">{r.note || data.categories.find((c) => c.id === r.categoryId)?.name}</span>
              <span className="tnum flex flex-wrap justify-between gap-x-2 text-soft"><span>{shortDate(dayInMonth(month, r.day))}</span><span>{money(r.type === 'income' ? r.amount : -r.amount, currency, { sign: true })}</span></span>
            </li>
          ))}
        </ul>
      </div>
    ),
  })
  // Une envie toutes les deux enveloppes, pour un tableau mélangé.
  goals.forEach((g, i) => pins.splice(Math.min(pins.length, 2 + i * 3), 0, g))

  const add = (kind: 'category' | 'goal', title: string, text: string): Pin => ({
    key: kind, h: 0.6, node: (
      <button className="flex w-full flex-col items-start gap-6 rounded-3xl border-2 border-dashed border-line p-4 text-left hover:border-soft sm:p-5" onClick={() => open({ kind })}>
        <Plus size={24} /><span><span className="block font-semibold">{title}</span><span className="block text-sm text-soft">{text}</span></span>
      </button>
    ),
  })
  if (s.current) pins.push(add('goal', 'Épingler une envie', 'Un projet, sa photo, son prix'), add('category', 'Créer un budget', 'Avec un plafond par mois'))

  const facts = [['Revenus', s.income + s.expected], ['Dépensé', s.spent], ...(s.bills ? [['Factures à venir', s.bills]] : []), ['Mis de côté', s.putAside]] as [string, number][]
  const noIncome = s.current && s.income + s.expected === 0

  return (
    <>
      <header className="mb-8 sm:mb-10">
        <div className="-ml-3 sm:float-right sm:ml-0"><MonthNav month={month} setMonth={setMonth} /></div>
        {noIncome ? (
          <>
            <h1 className="mt-3 max-w-xl text-4xl leading-[1.05] font-extrabold tracking-tight sm:mt-0 sm:text-6xl">Commence par ton revenu de {monthName(month)}</h1>
            <button className="btn btn-main mt-5" onClick={() => open({ kind: 'tx' })}><Plus size={18} />Ajouter une opération</button>
          </>
        ) : (
          <h1 className="mt-3 sm:mt-0">
            <span className="block text-xl font-semibold sm:text-2xl">
              {s.left < 0 ? 'Tu dépasses de' : s.current ? 'Il te reste' : `Bilan de ${monthName(month)}`}
            </span>
            <span className={`tnum block text-6xl leading-[1.05] font-extrabold tracking-tight sm:text-8xl ${s.left < 0 ? 'text-alert' : ''}`}>{m(Math.abs(s.left))}</span>
            {s.current && s.left > 0 && <span className="mt-1 block font-sans text-lg font-normal text-soft">soit {money(s.perDay, currency, { round: true })} par jour jusqu’à la fin du mois</span>}
          </h1>
        )}
        <dl className="mt-5 flex flex-wrap gap-x-7 gap-y-2">
          {facts.map(([k, v]) => <div key={k}><dt className="text-sm text-soft">{k}</dt><dd className="tnum font-semibold">{m(v)}</dd></div>)}
        </dl>
      </header>
      <Hint many={data.txs.length > 20} />
      <Masonry pins={pins} />
    </>
  )
}

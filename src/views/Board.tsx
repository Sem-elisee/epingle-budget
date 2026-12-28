import { CalendarClock, Check, ChevronLast, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { LevelArt, MonthArt } from '../components/Art'
import type { SheetState } from '../components/forms'
import { saved, spentByCategory, summary, uid, upcoming } from '../lib/budget'
import { addMonths, dayInMonth, daysInMonth, monthLabel, monthName, monthOf, shortDate, today } from '../lib/dates'
import { backupIsOld } from '../lib/files'
import { useLock } from '../lib/lock'
import { PinSheet } from '../components/Pin'
import { useSyncAlert, wipe } from '../components/Sync'
import { money, tone } from '../lib/format'
import { useStore } from '../lib/store'
import { useSync } from '../lib/sync'
import { withUndo } from '../lib/toast'
import type { Recurring } from '../lib/types'
import { Avatar, DangerButton, Sheet } from '../components/ui'

/** `compact` : sur téléphone, le retour au mois en cours tient sur la même ligne, pour ne rien décaler. */
export function MonthNav({ month, setMonth, compact = false }: { month: string; setMonth: (m: string) => void; compact?: boolean }) {
  const now = monthOf(today())
  return (
    <div className="flex flex-wrap items-center">
      <button className="icon-btn" aria-label="Mois précédent" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft size={22} /></button>
      <span aria-live="polite" className="min-w-33 text-center font-display text-lg font-bold">{monthLabel(month)}</span>
      <button className="icon-btn disabled:opacity-30" aria-label="Mois suivant" disabled={month >= now} onClick={() => setMonth(addMonths(month, 1))}><ChevronRight size={22} /></button>
      {month !== now && compact && <button className="icon-btn sm:hidden" aria-label="Ce mois-ci" onClick={() => setMonth(now)}><ChevronLast size={22} /></button>}
      {month !== now && <button className={`btn btn-quiet ml-1 px-4 text-sm ${compact ? 'max-sm:hidden' : ''}`} onClick={() => setMonth(now)}>Ce mois-ci</button>}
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

/** L'exemple se reconnaît à sa première opération : une sauvegarde restaurée par-dessus n'est jamais prise pour lui. */
const EXAMPLE = 'epingle-exemple'
export const markExample = () => localStorage.setItem(EXAMPLE, useStore.getState().txs[0]?.id ?? '')

/** Ouvre les réglages sur la bonne partie. */
function goSettings(title: string) {
  location.hash = 'reglages'
  setTimeout(() => {
    const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === title)
    // Sur téléphone, la partie peut être repliée.
    h?.querySelector<HTMLElement>('button[aria-expanded=false]')?.click()
    if (h) scrollTo(0, h.getBoundingClientRect().top + scrollY - 32)
  }, 80)
}

/** Un seul conseil à la fois : la liaison arrêtée, quitter l'exemple, puis le code, puis la sauvegarde. */
function Hint({ many }: { many: boolean }) {
  const enabled = useLock((s) => s.enabled)
  const [seen, setSeen] = useState(() => !!localStorage.getItem(PIN_HINT))
  const [later, setLater] = useState(false)
  const [creating, setCreating] = useState(false)
  const alert = useSyncAlert()
  const linked = useSync((s) => s.linked)
  const [example, setExample] = useState(() => localStorage.getItem(EXAMPLE))
  const isExample = useStore((s) => !!example && s.txs.some((t) => t.id === example))
  const forget = () => { localStorage.removeItem(EXAMPLE); setExample(null) }
  const box = 'mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-3xl bg-field py-2 pr-2 pl-5 max-sm:text-sm'
  if (creating) return <PinSheet mode="create" onClose={() => setCreating(false)} />
  if (alert) return (
    <div className={box}>
      <p className="min-w-48 flex-1 font-medium max-sm:mt-1 max-sm:basis-full">{alert === 'update' ? 'Mets Épingle à jour ici : tes appareils ne se synchronisent plus.' : 'Tes appareils ne sont plus reliés. Tes données sont toujours ici.'}</p>
      <button className="btn bg-ink text-page" onClick={() => goSettings('Relier mes appareils')}>Voir</button>
    </div>
  )
  if (isExample) return (
    <div className={box}>
      <p className="min-w-48 flex-1 font-medium max-sm:mt-1 max-sm:basis-full">Tu regardes un exemple. Efface-le pour créer ton propre tableau.</p>
      <button className="btn" onClick={forget}>Le garder</button>
      <DangerButton onConfirm={async () => { if (await wipe()) forget() }}>Effacer l’exemple</DangerButton>
    </div>
  )
  if (!enabled && !seen) return (
    <div className={box}>
      <p className="min-w-48 flex-1 font-medium max-sm:mt-1 max-sm:basis-full">Protège tes comptes avec un code à 4 chiffres.</p>
      <button className="btn" onClick={() => { localStorage.setItem(PIN_HINT, '1'); setSeen(true) }}>Non merci</button>
      <button className="btn bg-ink text-page" onClick={() => setCreating(true)}>Créer un code</button>
    </div>
  )
  if (many && !later && backupIsOld()) return (
    <div className={box}>
      <p className="min-w-48 flex-1 font-medium max-sm:mt-1 max-sm:basis-full">Pense à faire une sauvegarde : {linked ? 'une suppression faite par erreur se répète sur tes autres appareils.' : 'si l’appareil est perdu, tes comptes aussi.'}</p>
      <button className="btn" onClick={() => setLater(true)}>Plus tard</button>
      <button className="btn bg-ink text-page" onClick={() => goSettings('Sauvegarde')}>Aller à la sauvegarde</button>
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

const inDays = (n: number) => (n <= 0 ? 'aujourd’hui' : n === 1 ? 'demain' : `dans ${n} jours`)
const signed = (r: Recurring) => (r.type === 'income' ? r.amount : -r.amount)

/** Tout ce qui est prévu d'ici la fin du mois. Une facture payée en avance se règle ici, sans être comptée deux fois. */
function DueSheet({ month, onClose }: { month: string; onClose: () => void }) {
  const { recurring, categories, currency, saveTx, saveRecurring } = useStore()
  const list = upcoming(recurring, month)
  const settle = (r: Recurring, name: string) => {
    withUndo(() => {
      saveTx({ id: uid(), type: r.type, amount: r.amount, categoryId: r.categoryId, note: r.note, date: today(), recurringId: r.id })
      saveRecurring({ ...r, nextMonth: addMonths(r.nextMonth, 1) })
    }, `${name} : ${money(r.amount, currency)} enregistrés aujourd’hui.`)
    onClose()
  }
  return (
    <Sheet title="À venir ce mois-ci" onClose={onClose}>
      <p className="text-soft">Chaque opération s’ajoute seule le jour prévu. Si elle est déjà passée, dis-le ici.</p>
      <ul className="mt-3 divide-y divide-line">
        {list.map((r) => {
          const name = r.note || categories.find((c) => c.id === r.categoryId)?.name || 'Opération'
          const date = dayInMonth(month, r.day)
          return (
            <li key={r.id} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block font-semibold break-words">{name}</span>
                <span className="flex flex-wrap gap-x-3 text-sm text-soft"><span className={`tnum font-semibold whitespace-nowrap ${r.type === 'income' ? 'text-gain' : 'text-loss'}`}>{money(signed(r), currency, { sign: true })}</span><span>{shortDate(date)}, {inDays(Number(date.slice(8)) - Number(today().slice(8)))}</span></span>
              </span>
              <button className="btn btn-quiet shrink-0 px-4 text-sm" aria-label={`${r.type === 'income' ? 'Déjà reçu' : 'Déjà payé'} : ${name}`} onClick={() => settle(r, name)}><Check size={17} />{r.type === 'income' ? 'Déjà reçu' : 'Déjà payé'}</button>
            </li>
          )
        })}
      </ul>
      <button className="btn mt-2 -ml-5 underline underline-offset-4" onClick={() => { onClose(); goSettings('Opérations répétées chaque mois') }}>Modifier ou arrêter une répétition</button>
    </Sheet>
  )
}

const FILTERS = [['all', 'Tout'], ['budget', 'Budgets'], ['goal', 'Envies']] as const

export function Board({ month, setMonth, open }: { month: string; setMonth: (m: string) => void; open: (s: SheetState) => void }) {
  const data = useStore()
  const { currency } = data
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('all')
  const [dueOpen, setDueOpen] = useState(false)
  const [allWatch, setAllWatch] = useState(false)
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
          {level === null ? <>{strong(m(used))}, sans plafond</> : left < 0 ? <>{strong(`Dépassé de ${m(-left)}`, true)} sur {m(c.budget)}</> : <>Reste {strong(m(left))} sur {m(c.budget)}</>}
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
  // Dépassé, ou presque vide après plusieurs achats : un loyer payé en une fois n'est pas une alerte.
  const watch = !s.current ? [] : envelopes.map((c) => ({ c, left: c.budget - (spent[c.id] ?? 0) }))
    .filter(({ c, left }) => c.budget > 0 && (left < 0 || (left < c.budget * 0.15 && s.daysLeft > 3 && data.txs.filter((t) => t.type === 'expense' && t.categoryId === c.id && monthOf(t.date) === month).length > 2)))
    .sort((a, b) => a.left / a.c.budget - b.left / b.c.budget)
  const income = s.income + s.expected
  const noIncome = s.current && income === 0
  const level = income > 0 && s.left > 0 ? s.left / income : 0
  const amount = m(s.current ? Math.abs(s.left) : s.left)
  const facts: [string, number, string][] = [
    ['Revenus', income, tone(income)], ['Dépensé', s.spent, tone(-s.spent)],
    s.current ? ['Factures à venir', s.bills, tone(-s.bills)] : ['Dépense par jour', Math.round(s.spent / daysInMonth(month)), tone(-s.spent)],
    ['Mis de côté', s.putAside, ''],
  ]
  const firstIncome = data.categories.find((c) => c.type === 'income')?.id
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
          <MonthNav month={month} setMonth={setMonth} compact />
          <a href="#reglages" aria-label="Ton profil" className={`ml-auto shrink-0 rounded-full lg:hidden ${s.current ? '' : 'max-[359px]:hidden'}`}><Avatar src={data.avatar} name={data.name} className="size-11 text-lg" /></a>
        </div>
        <div className={`grid gap-3 sm:gap-5 ${due.length ? 'lg:grid-cols-[minmax(0,1fr)_17rem]' : ''}`}>
          <div className="board-month relative overflow-hidden rounded-[1.75rem] sm:rounded-[2.25rem]">
            <MonthArt month={month} level={level} />
            {/* Le nuage est blanc dans les deux thèmes : le montant se lit à tous les niveaux. */}
            <div className="board-cloud">
              {noIncome ? (
                <>
                  <h1 className="max-w-[10em] text-2xl leading-[1.1] font-extrabold tracking-tight sm:text-4xl">Commence par ton revenu {ofMonth(month)}</h1>
                  <button className="btn mt-3 bg-paper-brand text-white sm:mt-4" onClick={() => open({ kind: 'tx', categoryId: firstIncome })}><Plus size={18} />Ajouter mon revenu</button>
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
              <h2 id="a-venir" className="font-bold lg:text-lg"><button className="board-due-open flex w-full items-center gap-2 text-left" onClick={() => setDueOpen(true)}><CalendarClock size={19} />À venir<span className="ml-auto text-sm font-normal text-soft">{due.length > 1 ? `Voir les ${due.length}` : 'Voir'}</span><ChevronRight size={18} className="text-soft" /></button></h2>
              <ul>
                {due.slice(0, 4).map((r) => (
                  <li key={r.id}>
                    <span className="board-due-name truncate font-semibold">{r.note || data.categories.find((c) => c.id === r.categoryId)?.name}</span>
                    <span className="board-due-date tnum text-soft">{shortDate(dayInMonth(month, r.day))}</span>
                    <span className={`tnum text-right ${r.type === 'income' ? 'text-gain' : 'text-loss'}`}>{money(signed(r), currency, { sign: true })}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        {watch.length > 0 && (
          <section aria-labelledby="a-surveiller" className="mt-4 sm:mt-5">
            <h2 id="a-surveiller" className="mb-2 px-1 font-bold lg:text-lg">À surveiller</h2>
            <ul className="grid gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
              {(allWatch ? watch : watch.slice(0, 3)).map(({ c, left }) => (
                <li key={c.id}>
                  <button className="flex w-full items-center gap-3 rounded-2xl bg-field p-1.5 pr-3 text-left" onClick={() => open({ kind: 'envelope', id: c.id, month })}>
                    <span className="relative size-11 shrink-0 overflow-hidden rounded-xl"><LevelArt level={left / c.budget} scene={c.scene} tint={c.tint} /></span>
                    <span className="min-w-0 flex-1 leading-snug"><span className="block truncate font-semibold">{c.name}</span>
                      <span className="tnum block text-sm text-soft">{left < 0 ? <>{strong(`Dépassé de ${m(-left)}`, true)}</> : <>Plus que {strong(m(left))} sur {m(c.budget)}</>}</span></span>
                    <ChevronRight size={18} className="shrink-0 text-soft" />
                  </button>
                </li>
              ))}
            </ul>
            {watch.length > 3 && !allWatch && <button className="btn -ml-4 text-sm underline underline-offset-4" onClick={() => setAllWatch(true)}>{watch.length > 4 ? `Voir les ${watch.length - 3} autres` : 'Voir l’autre'}</button>}
          </section>
        )}
        {facts.some(([, v]) => v !== 0) && <dl className="board-facts mt-4 grid grid-cols-2 gap-x-3 gap-y-2.5 px-1 sm:mt-6 sm:grid-cols-4 sm:gap-x-5" style={{ '--n': Math.max(...facts.map(([, v]) => m(v).length)) } as CSSProperties}>
          {facts.map(([k, v, color]) => <div key={k} className="min-w-0"><dt className="text-sm text-soft">{k}</dt><dd className={`tnum font-display leading-tight font-bold whitespace-nowrap ${color}`}>{m(v)}</dd></div>)}
        </dl>}
      </header>
      {dueOpen && due.length > 0 && <DueSheet month={month} onClose={() => setDueOpen(false)} />}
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

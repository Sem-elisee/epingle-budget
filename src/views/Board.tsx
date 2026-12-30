import { Bell, CalendarClock, Check, ChevronLast, ChevronLeft, ChevronRight, Plus, TriangleAlert } from 'lucide-react'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { LevelArt, MonthArt } from '../components/Art'
import type { SheetState } from '../components/forms'
import { LoanSection } from '../components/Loans'
import { showRecap } from '../components/MonthRecap'
import { CorrectButton } from '../components/Correct'
import { installment, leftIn, reminders, loanDay, saved, spentByCategory, summary, uid, upcoming, waitingMonths } from '../lib/budget'
import { addMonths, dayInMonth, daysAgo, daysInMonth, monthLabel, monthName, monthOf, ofMonth, shortDate, today } from '../lib/dates'
import { backupIsOld } from '../lib/files'
import { useLock } from '../lib/lock'
import { PinSheet } from '../components/Pin'
import { useSyncAlert, wipe } from '../components/Sync'
import { money, tone } from '../lib/format'
import { useStore } from '../lib/store'
import { useSync } from '../lib/sync'
import { useErase } from '../lib/erase'
import { record, withUndo } from '../lib/toast'
import type { Data } from '../lib/types'
import { Avatar, DangerButton, goSettings, Sheet } from '../components/ui'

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
      <p className="min-w-48 flex-1 font-medium max-sm:mt-1 max-sm:basis-full">{alert === 'update' ? 'Mets Budget à jour ici : tes appareils ne se synchronisent plus.' : 'Tes appareils ne sont plus reliés. Tes données sont toujours ici.'}</p>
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
const badge = 'tnum absolute top-3 left-3 rounded-full bg-white px-3 py-1 text-sm font-bold'

/** Le lien entre les mois : ce qui restait, plus les revenus, donne ce qu'on a ; ce qui reste passe au mois suivant. */
function MonthFlow({ month, s }: { month: string; s: ReturnType<typeof summary> }) {
  const { currency, carry } = useStore()
  const m = (n: number) => money(n, currency)
  const income = s.income + s.expected
  if (carry === false || (!s.carry && !s.left && !s.fix)) return null
  const [before, next] = [addMonths(month, -1), addMonths(month, 1)]
  const sum = s.carry + s.fix + income
  const signed = (v: number) => (v ? money(v, currency, { sign: true }) : m(0))
  const line = (l: string, v: number) => <div><dt>{l}</dt><dd className={tone(v)}>{signed(v)}</dd></div>
  const terms = 2 + Number(s.carry !== 0) + Number(s.fix !== 0)
  const left = <strong className={`whitespace-nowrap ${tone(s.left)}`}>{m(Math.abs(s.left))}</strong>
  return (
    <section aria-label="D’un mois à l’autre" className="board-flow tnum mt-5">
      {(s.carry !== 0 || s.fix !== 0) && (
        <dl style={{ '--n': Math.max(...[s.carry, income, s.fix, sum].map((v) => signed(v).length)), '--cols': terms } as CSSProperties}>
          {s.carry !== 0 && line(`${s.carry > 0 ? 'Reste' : 'Dépassement'} ${ofMonth(before)}`, s.carry)}
          {line(`Revenus ${ofMonth(month)}`, income)}
          {s.fix !== 0 && line('Correction', s.fix)}
          <div className="board-total"><dt>Total pour {monthName(month)}</dt><dd>{m(sum)}</dd></div>
        </dl>
      )}
      <div className="board-flow-end">
        {s.left !== 0 && (
          <p className="max-w-xl text-sm text-balance sm:text-base">
            {s.current
              ? s.left > 0 ? <>Si tu ne dépenses plus rien, {left} s’ajouteront à tes revenus {ofMonth(next)}.</> : <>Ton dépassement de {left} sera retiré de tes revenus {ofMonth(next)}.</>
              : s.left > 0 ? <>Il restait {left}, ajoutés à {monthName(next)}.</> : <>Le dépassement de {left} a été retiré de {monthName(next)}.</>}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          {s.current && <CorrectButton />}
          <button className="min-h-11 text-sm font-semibold underline underline-offset-4" onClick={showRecap}>Voir mois par mois</button>
        </div>
      </div>
    </section>
  )
}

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

const inDays = (n: number) => (n < 0 ? 'en retard' : n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : `dans ${n} jours`)

/** Prévu d'ici la fin du mois : une répétition, ou la mensualité d'un crédit. `amount` porte son signe. */
interface Due { id: string; name: string; date: string; amount: number; pay: () => void; loan?: boolean; /** Revenu à confirmer : le mois où il compte. */ wait?: string; /** Un mois plus ancien se confirme d'abord. */ later?: boolean }
function dueList(data: Data, month: string): Due[] {
  const { saveTx, saveRecurring, payLoan } = useStore.getState()
  return [
    ...data.recurring.flatMap((r) => waitingMonths(r, month).map((x, i) => ({
      id: `${r.id}:${x}`, name: r.note || data.categories.find((c) => c.id === r.categoryId)?.name || 'Revenu', date: dayInMonth(x, r.day), amount: r.amount, wait: x, later: i > 0,
      pay: () => {
        saveTx({ id: `${r.id}:${x}`, type: r.type, amount: r.amount, categoryId: r.categoryId, note: r.note, date: today(), recurringId: r.id, month: x === monthOf(today()) ? undefined : x })
        saveRecurring({ ...r, nextMonth: addMonths(x, 1) })
      },
    }))),
    ...upcoming(data.recurring, month).filter((r) => !r.wait).map((r) => ({
      id: r.id, name: r.note || data.categories.find((c) => c.id === r.categoryId)?.name || 'Opération', date: dayInMonth(month, r.day), amount: r.type === 'income' ? r.amount : -r.amount,
      pay: () => {
        saveTx({ id: uid(), type: r.type, amount: r.amount, categoryId: r.categoryId, note: r.note, date: today(), recurringId: r.id })
        saveRecurring({ ...r, nextMonth: addMonths(r.nextMonth, 1) })
      },
    })),
    ...(data.loans ?? []).flatMap((l) => {
      const amount = installment(l, month)
      return amount ? [{ id: l.id, name: l.name, date: loanDay(l, month), amount: l.way === 'owe' ? -amount : amount, pay: () => payLoan(l.id, amount, today(), month), loan: true }] : []
    }),
  ].sort((a, b) => a.date.localeCompare(b.date))
}

/** Tout ce qui est prévu d'ici la fin du mois. Une facture payée en avance se règle ici, sans être comptée deux fois. */
function DueSheet({ month, onClose }: { month: string; onClose: () => void }) {
  const data = useStore()
  const { currency } = data
  const list = dueList(data, month)
  const erasable = useErase((s) => s.allowed)
  // Un remboursement de crédit est définitif hors du mode suppression : il se touche deux fois.
  const [asked, setAsked] = useState({ id: '', at: 0 })
  const settle = (d: Due) => {
    if (d.loan && !erasable) {
      if (asked.id !== d.id) { setAsked({ id: d.id, at: performance.now() }); return }
      if (performance.now() - asked.at < 500) return
    }
    ;(d.loan ? record : withUndo)(d.pay, `${d.name} : ${money(Math.abs(d.amount), currency)} enregistrés aujourd’hui.`)
    onClose()
  }
  return (
    <Sheet title="À venir ce mois-ci" onClose={onClose}>
      <p className="text-soft">{list.some((d) => !d.loan && !d.wait) && 'Chaque opération répétée s’ajoute seule le jour prévu. Si elle est déjà passée, dis-le ici. '}{list.some((d) => d.wait) && 'Un revenu à date variable attend que tu dises l’avoir reçu ; il compte pour son mois. '}{list.some((d) => d.loan) && 'Un remboursement de crédit attend toujours ta confirmation.'}</p>
      <ul className="mt-3 divide-y divide-line">
        {list.map((r) => {
          const { name, date } = r
          const sure = asked.id === r.id
          const done = sure ? 'Confirmer' : r.amount > 0 ? 'Déjà reçu' : 'Déjà payé'
          return (
            <li key={r.id} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block font-semibold break-words">{name}</span>
                <span className="flex flex-wrap gap-x-3 text-sm text-soft"><span className={`tnum font-semibold whitespace-nowrap ${tone(r.amount)}`}>{money(r.amount, currency, { sign: true })}</span><span>{r.wait ? `pour ${monthName(r.wait)}, pas encore reçu` : `${shortDate(date)}, ${inDays(Number(date.slice(8)) - Number(today().slice(8)))}`}</span></span>
                <span role="status" className="block text-sm font-medium">{sure && 'Une fois noté, il ne pourra plus être supprimé.'}</span>
              </span>
              {!r.later && <button className="btn btn-quiet shrink-0 px-4 text-sm" aria-label={`${done} : ${name}${r.wait ? ` pour ${monthName(r.wait)}` : ''}`} onClick={() => settle(r)}><Check size={17} />{done}</button>}
            </li>
          )
        })}
      </ul>
      {list.some((d) => !d.loan) && <button className="btn mt-2 -ml-5 underline underline-offset-4" onClick={() => { onClose(); goSettings('Opérations répétées chaque mois') }}>Modifier ou arrêter une répétition</button>}
    </Sheet>
  )
}

const SEEN = 'epingle-rappel'
/** Prévient la veille d'une facture. « J'ai vu » la cache jusqu'au lendemain, sauf si une autre s'ajoute. */
function Reminder({ onOpen }: { onOpen: () => void }) {
  const data = useStore()
  const [now, tomorrow] = [today(), daysAgo(-1)]
  const list = reminders(data, now, tomorrow)
  const key = [now, ...list.map((b) => b.id + b.date)].join(' ')
  const [seen, setSeen] = useState(() => localStorage.getItem(SEEN))
  if (!list.length || seen === key) return null
  const when = (d: string) => (d === tomorrow ? 'Demain' : d === now ? 'Aujourd’hui' : `En retard depuis le ${shortDate(d)}`)
  return (
    <section aria-label="Rappel de factures" className="mb-4 flex items-start gap-3 rounded-3xl bg-ink py-3.5 pr-3 pl-4 text-page sm:items-center">
      <Bell size={22} aria-hidden="true" className="mt-0.5 shrink-0 sm:mt-0" />
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <ul className="min-w-0 space-y-0.5">
          {list.map((b) => <li key={b.id + b.date} className="tnum break-words">{when(b.date)} : <strong>{b.name}, {money(b.amount, data.currency)}</strong></li>)}
        </ul>
        <div className="-ml-4 flex sm:ml-0">
          {list.some((b) => monthOf(b.date) === monthOf(now)) && <button className="btn px-4 text-sm" onClick={onOpen}>Voir</button>}
          <button className="btn px-4 text-sm" onClick={() => { localStorage.setItem(SEEN, key); setSeen(key) }}>J’ai vu</button>
        </div>
      </div>
    </section>
  )
}

/** Aplats de la barre du mois, repris par la pastille de chaque chiffre. */
const LOOKS: Record<string, string> = { 'Dépensé': 'bg-out', 'À payer ce mois-ci': 'board-hatch', 'Mis de côté': 'bg-[#ffc533]' }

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
    const left = leftIn(c, used, month)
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

  const due = s.current ? dueList(data, month) : []
  // Dépassé, ou presque vide après plusieurs achats : un loyer payé en une fois n'est pas une alerte.
  const watch = !s.current ? [] : envelopes.map((c) => ({ c, left: leftIn(c, spent[c.id] ?? 0, month) }))
    .filter(({ c, left }) => c.budget > 0 && (left < 0 || (left < c.budget * 0.15 && s.daysLeft > 3 && data.txs.filter((t) => t.type === 'expense' && t.categoryId === c.id && monthOf(t.date) === month).length > 2)))
    .sort((a, b) => a.left / a.c.budget - b.left / b.c.budget)
  const income = s.income + s.expected
  // Avec un reste du mois d'avant ou un prêt reçu, il y a déjà de l'argent à suivre.
  const noIncome = s.current && income === 0 && s.carry === 0 && s.loans === 0 && s.fix === 0
  const funds = income + Math.max(0, s.carry) + Math.max(0, s.loans) + Math.max(0, s.fix)
  const level = funds > 0 && s.left > 0 ? Math.min(1, s.left / funds) : 0
  const amount = m(s.current ? Math.abs(s.left) : s.left)
  const facts: [string, number, string][] = [
    ['Revenus', income, tone(income)], ['Dépensé', s.spent, tone(-s.spent)],
    s.current ? ['À payer ce mois-ci', s.bills, tone(-s.bills)] : ['Dépense par jour', Math.round(s.spent / daysInMonth(month)), tone(-s.spent)],
    ['Mis de côté', s.putAside, ''],
    ...(s.loans ? [['Crédits', s.loans, tone(s.loans)] as [string, number, string]] : []),
  ]
  const used: [number, string][] = [[s.spent, LOOKS['Dépensé']], [s.current ? s.bills : 0, LOOKS['À payer ce mois-ci']], [s.putAside, LOOKS['Mis de côté']]]
  const whole = Math.max(1, funds, used.reduce((n, [v]) => n + Math.max(0, v), 0))
  const firstIncome = data.categories.find((c) => c.type === 'income')?.id
  // Une phrase sous le montant, quand elle apprend quelque chose.
  const note = s.current
    ? s.left > 0 ? `soit ${money(s.perDay, currency, { round: true })} par jour jusqu’à la fin du mois`
      : s.left < 0 ? (s.daysLeft > 1 ? `et le mois dure encore ${s.daysLeft} jours` : 'et c’est le dernier jour du mois') : ''
    : s.carry ? '' : s.left < 0 ? 'Tu as dépassé tes revenus' : income > 0 && !s.loans ? `soit ${Math.floor(level * 100)} % de tes revenus` : ''

  return (
    <>
      <header className="mb-6">
        <div className="board-top mb-2 flex items-start sm:mb-4 lg:-ml-3">
          {/* Sur grand écran, le logo est dans la barre latérale. L'écran d'ouverture vient se poser sur data-logo. */}
          <img data-logo src="./logo.svg" alt="" className="dark:ring-2 dark:ring-white/25 my-1.5 size-8 shrink-0 rounded-[.6rem] min-[360px]:my-0.5 min-[360px]:mr-1 min-[360px]:size-10 min-[360px]:rounded-xl lg:hidden" />
          <MonthNav month={month} setMonth={setMonth} compact />
          <a href="#reglages" aria-label="Ton profil" className={`ml-auto shrink-0 rounded-full lg:hidden ${s.current ? '' : 'max-[359px]:hidden'}`}><Avatar src={data.avatar} name={data.name} className="size-11 text-lg" /></a>
        </div>
        {s.current && <Reminder onOpen={() => setDueOpen(true)} />}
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
                    <span className="board-due-name truncate font-semibold">{r.name}</span>
                    <span className="board-due-date tnum text-soft">{r.wait ? monthName(r.wait) : shortDate(r.date)}</span>
                    <span className={`tnum text-right ${tone(r.amount)}`}>{money(r.amount, currency, { sign: true })}</span>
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
                  <button className={`board-watch ${left < 0 ? 'board-over' : 'board-low'}`} onClick={() => open({ kind: 'envelope', id: c.id, month })}>
                    <span className="relative size-11 shrink-0 overflow-hidden rounded-xl"><LevelArt level={1} scene={c.scene} tint={c.tint} /></span>
                    <span className="min-w-0 flex-1 leading-snug"><span className="block truncate font-semibold">{c.name}</span>
                      <span className="tnum block text-sm">{left < 0 ? <strong className="font-semibold">Dépassé de {m(-left)}</strong> : <>Plus que <strong className="font-semibold">{m(left)}</strong> sur {m(c.budget)}</>}</span></span>
                    <TriangleAlert size={22} strokeWidth={2.4} aria-hidden="true" className="shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
            {watch.length > 3 && !allWatch && <button className="btn -ml-4 text-sm underline underline-offset-4" onClick={() => setAllWatch(true)}>{watch.length > 4 ? `Voir les ${watch.length - 3} autres` : 'Voir l’autre'}</button>}
          </section>
        )}
        {/* La barre part pleine et se vide : dépensé, à payer, mis de côté ; le vide à droite est ce qui reste. */}
        {used.some(([v]) => v > 0) && <div aria-hidden="true" className="board-bar mt-5">
          {used.map(([v, look]) => v > 0 && <span key={look} className={look} style={{ width: `${(v / whole) * 100}%` }} />)}
        </div>}
        {facts.some(([, v]) => v !== 0) && <dl className="board-facts mt-4 grid grid-cols-2 gap-x-3 gap-y-2.5 px-1 sm:mt-6 sm:grid-flow-col sm:auto-cols-fr sm:grid-cols-none sm:gap-x-5" style={{ '--n': Math.max(...facts.map(([, v]) => m(v).length)), '--cols': facts.length } as CSSProperties}>
          {facts.map(([k, v, color]) => <div key={k} className="min-w-0"><dt className="text-sm text-soft max-[359px]:text-xs">{LOOKS[k] && v > 0 && <span aria-hidden="true" className={`board-dot ${LOOKS[k]}`} />}{k}</dt><dd className={`tnum font-display leading-tight font-bold whitespace-nowrap ${color}`}>{m(v)}</dd></div>)}
        </dl>}
        <MonthFlow month={month} s={s} />
      </header>
      {dueOpen && due.length > 0 && <DueSheet month={month} onClose={() => setDueOpen(false)} />}
      <Hint many={data.txs.length > 20} />
      {s.current && <LoanSection open={open} />}
      {canFilter && (
        <div role="group" aria-label="Choisir les épingles à voir" className="mb-4 flex gap-2 sm:mb-5">
          {FILTERS.map(([id, label]) => <button key={id} aria-pressed={shown === id} className={`btn px-4 ${shown === id ? 'bg-ink text-page' : 'btn-quiet'}`} onClick={() => setFilter(id)}>{label}</button>)}
        </div>
      )}
      <Masonry pins={pins} />
    </>
  )
}

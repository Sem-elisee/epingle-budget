import { ArrowDownLeft, ArrowDownWideNarrow, ArrowUpRight, ChevronDown, ChevronsUpDown, ChevronUp, Search, X } from 'lucide-react'
import { memo, useDeferredValue, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Art } from '../components/Art'
import { Band, EmptyArt } from '../components/Band'
import { budgetMonth, LOAN, LOAN_NAMES, loanTxs, type LoanTx } from '../lib/budget'
import { Segmented } from '../components/ui'
import type { SheetState } from '../components/forms'
import { dayInMonth, dayLabel, monthLabel, monthName, monthOf, shortDate, today } from '../lib/dates'
import { money, tone } from '../lib/format'
import { searchTxs, useJournal } from '../lib/journal'
import { useStore } from '../lib/store'
import type { Category, Scene, Tint, Tx } from '../lib/types'
import { MonthNav } from './Board'

/** Lignes affichées d'un coup : assez pour un mois chargé, sans ralentir la saisie. */
const PAGE = 150
/** Revenu reçu un autre mois que celui où il compte. */
const shift = (t: Tx) => (budgetMonth(t) !== monthOf(t.date) ? `compte pour ${monthName(budgetMonth(t))}` : '')
const signed = (t: Tx) => (t.type === 'income' ? t.amount : -t.amount)
const Thumb = memo(({ scene = 'autre', tint = 'citron' }: { scene?: Scene; tint?: Tint }) => (
  <span className="relative size-11 shrink-0 overflow-hidden rounded-xl"><Art scene={scene} tint={tint} /></span>
))

export function useMedia(query: string) {
  return useSyncExternalStore(
    (f) => { const mq = matchMedia(query); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f) },
    () => matchMedia(query).matches,
  )
}

/** Les mouvements des crédits se lisent ici comme des opérations ; les toucher ouvre le crédit. */
const LOAN_CATS = Object.entries(LOAN_NAMES).map(([id, name]): [string, Category] => [id, { id, name, scene: 'banque', tint: id === `${LOAN}rembourse` ? 'marine' : 'pistache', type: 'expense', budget: 0 }])
const sheetOf = (t: Tx | LoanTx): SheetState => ('loanId' in t ? { kind: 'loanView', id: t.loanId } : { kind: 'tx', tx: t })

export function Journal({ month, setMonth, open }: { month: string; setMonth: (m: string) => void; open: (s: SheetState) => void }) {
  const { txs: own, loans, categories, currency } = useStore()
  const txs = useMemo<Tx[]>(() => (loans ? [...own, ...loanTxs(loans)] : own), [own, loans])
  const { query, kind, by, up, day: asked } = useJournal()
  const set = useJournal.setState
  const wide = useMedia('(min-width: 1024px)')
  const cats = useMemo(() => new Map([...categories.map((c) => [c.id, c] as const), ...LOAN_CATS]), [categories])
  // Le champ répond tout de suite, la liste suit.
  const text = useDeferredValue(query).trim()
  // La recherche porte sur tout l'historique ; sans recherche, on montre le mois choisi.
  const found = useMemo(() => (text ? searchTxs(txs, text, (id) => cats.get(id)?.name ?? '') : txs.filter((t) => budgetMonth(t) === month)), [text, txs, cats, month])
  const matches = useMemo(() => found.filter((t) => kind === 'all' || t.type === kind)
    .sort((a, b) => (up ? 1 : -1) * (by === 'amount' ? a.amount - b.amount : a.date.localeCompare(b.date)) || b.date.localeCompare(a.date)), [found, kind, by, up])

  // Venu d'un graphique : on arrive sur le jour demandé.
  const [target] = useState(asked)
  const root = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!target) return
    set({ day: null })
    root.current?.querySelector(`[data-day="${target}"]`)?.scrollIntoView()
  }, [target, set])

  const view = `${text}|${kind}|${by}|${up}|${text ? '' : month}`
  const [page, setPage] = useState({ view, size: target ? Infinity : PAGE })
  const size = page.view === view ? page.size : PAGE
  const list = matches.slice(0, size)
  const hidden = matches.length - list.length

  // Totaux calculés sur tous les résultats, même ceux qui ne sont pas affichés.
  const sums = { income: 0, expense: 0 }
  const totals = new Map<string, number>()
  for (const t of matches) {
    sums[t.type] += t.amount
    totals.set(t.date, (totals.get(t.date) ?? 0) + signed(t))
  }
  const days = new Map<string, Tx[]>()
  for (const t of list) days.get(t.date)?.push(t) ?? days.set(t.date, [t])

  const signedMoney = (n: number) => money(n, currency, { sign: true })
  const year = (date: string) => (date.slice(0, 4) === today().slice(0, 4) ? '' : ` ${date.slice(0, 4)}`)
  const day = (date: string) => <>{dayLabel(date)}{text && <span className="font-normal text-soft">{year(date)}</span>}</>
  const art = (t: Tx) => <Thumb scene={cats.get(t.categoryId)?.scene} tint={cats.get(t.categoryId)?.tint} />
  const amount = (t: Tx) => <span className={`tnum font-semibold whitespace-nowrap ${tone(signed(t))}`}>{signedMoney(signed(t))}</span>
  const count = `${matches.length} ${text ? 'résultat' : 'opération'}${matches.length > 1 ? 's' : ''}`

  const row = (t: Tx, first?: number) => (
    <tr key={t.id} className="lists-row" onClick={() => open(sheetOf(t))}>
      {first !== 0 && (
        <th scope={first ? 'rowgroup' : 'row'} rowSpan={first} className="lists-day" onClick={(e) => first && e.stopPropagation()}>
          <div className="sticky top-16">
          <span className="block font-semibold">{day(t.date)}</span>
          {/* Avec une seule opération, son montant est déjà le total. */}
          {!!first && first > 1 && <span className="tnum mt-0.5 block text-sm font-normal text-soft">Total <span className={tone(totals.get(t.date)!)}>{signedMoney(totals.get(t.date)!)}</span></span>}
          </div>
        </th>
      )}
      {/* Le clic du bouton remonte à la ligne, qui ouvre l'opération. */}
      <td><button className="flex min-h-11 w-full items-center gap-3.5 rounded-xl text-left">{art(t)}<span className="line-clamp-2 min-w-0 font-medium break-words">{t.note || cats.get(t.categoryId)?.name}</span></button></td>
      <td className="text-soft"><span className="line-clamp-2 break-words">{[cats.get(t.categoryId)?.name, shift(t)].filter(Boolean).join(', ')}</span></td>
      <td className="text-right">{amount(t)}</td>
    </tr>
  )
  const head = (key: 'date' | 'amount', label: string) => {
    const Icon = by !== key ? ChevronsUpDown : up ? ChevronUp : ChevronDown
    return (
      <th scope="col" aria-sort={by !== key ? undefined : up ? 'ascending' : 'descending'} className={key === 'amount' ? 'text-right' : ''}>
        <button className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg font-semibold hover:text-ink ${key === 'amount' ? 'flex-row-reverse' : ''} ${by === key ? 'text-ink' : ''}`}
          onClick={() => set({ by: key, up: by === key && !up })}>{label}<Icon size={16} aria-hidden="true" /></button>
      </th>
    )
  }
  const item = (t: Tx) => {
    const c = cats.get(t.categoryId)
    // Triée par montant, la liste n'a plus de titres de jour : chaque ligne porte sa date.
    const detail = [t.note && c?.name, shift(t), by === 'amount' && `${shortDate(t.date)}${year(t.date)}`].filter(Boolean)
    return (
      <li key={t.id}>
        <button className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 py-1.5 text-left hover:bg-field" onClick={() => open(sheetOf(t))}>
          {art(t)}
          <span className="min-w-0 flex-1 leading-snug">
            <span className="line-clamp-2 font-medium break-words">{t.note || c?.name}</span>
            {detail.length > 0 && <span className="flex text-sm text-soft">{detail.map((d, i) => <span key={i} className={i < detail.length - 1 ? 'truncate' : i ? 'shrink-0 whitespace-pre' : 'truncate'}>{i ? `, ${d}` : d}</span>)}</span>}
          </span>
          <span className="shrink-0">{amount(t)}</span>
        </button>
      </li>
    )
  }

  const searching = !!query.trim()
  const kindName = kind === 'income' ? 'revenus' : 'dépenses'
  const where = text ? `pour « ${text} »` : `en ${monthLabel(month).toLowerCase()}`
  const other = found.length - matches.length

  return (
    <div ref={root}>
      <Band scene="marche" title="Opérations">
        {/* Le choix du mois garde sa place pendant la recherche : le champ ne bouge pas sous le doigt. */}
        <div className="grid items-center *:[grid-area:1/1]">
          <div className={searching ? 'invisible' : ''}><MonthNav month={month} setMonth={setMonth} compact /></div>
          {searching && <p className="px-4 font-display text-lg font-bold">Tout l’historique</p>}
        </div>
      </Band>
      <div className="mb-6 grid gap-3 md:grid-cols-[1fr_22rem] md:gap-4">
        <div className="relative">
          <Search size={20} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-soft" />
          <input id="search" type="search" aria-label="Rechercher" aria-describedby="search-help" placeholder="Nom, montant ou mois" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
            className="field lists-search rounded-full pr-12 pl-12" value={query} onChange={(e) => set({ query: e.target.value })}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }} />
          <span id="search-help" className="sr-only">Cherche dans tout l’historique.</span>
          {query && <button type="button" className="absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-full text-soft hover:text-ink" aria-label="Effacer la recherche"
            onClick={() => { set({ query: '' }); document.getElementById('search')?.focus() }}><X size={20} /></button>}
        </div>
        <Segmented label="Filtrer" value={kind} options={[['all', 'Tout'], ['expense', 'Dépenses'], ['income', 'Revenus']]} onChange={(v) => set({ kind: v })} />
      </div>
      {matches.length > 0 && (
        <div className="mb-3 flex flex-wrap items-end justify-between gap-x-10 gap-y-2 lg:mb-5">
          <dl className="flex flex-wrap gap-x-10 gap-y-3">
            {([['income', 'Entrées', ArrowDownLeft], ['expense', 'Sorties', ArrowUpRight]] as const).map(([type, label, Icon]) => (kind === type || (kind === 'all' && (!text || sums[type] > 0))) && (
              <div key={type} className="grid grid-cols-[auto_1fr] items-center gap-x-3">
                <span aria-hidden="true" className={`row-span-2 grid size-11 place-items-center rounded-full ${type === 'income' ? 'bg-in text-page' : 'border-2 border-out text-out'}`}><Icon size={22} strokeWidth={2.4} /></span>
                <dt className="text-sm text-soft">{label}</dt>
                <dd className={`font-display text-2xl leading-tight font-bold lg:text-3xl ${tone(type === 'income' ? sums[type] : -sums[type])}`}>{money(sums[type], currency)}</dd>
              </div>
            ))}
          </dl>
          <div className="flex min-h-11 items-center justify-between gap-3 max-lg:w-full">
            <p className="text-soft" role={text ? 'status' : undefined}>{count}</p>
            {/* Sur grand écran, le tri est dans les en-têtes du tableau. */}
            {!wide && matches.length > 1 && (
              <button aria-pressed={by === 'amount'} onClick={() => set({ by: by === 'amount' ? 'date' : 'amount', up: false })}
                className={`btn px-4 text-sm ${by === 'amount' ? 'bg-ink text-page' : 'btn-quiet'}`}><ArrowDownWideNarrow size={18} aria-hidden="true" />Plus gros d’abord</button>
            )}
          </div>
        </div>
      )}
      {!matches.length && (
        <div className="empty">
          <EmptyArt kind={text ? 'loupe' : 'corde'} />
          <div className="min-w-0">
          <p className="font-display text-xl font-bold break-words" role="status">
            {kind !== 'all' ? `${kind === 'income' ? 'Aucun revenu' : 'Aucune dépense'} ${where}.` : text ? `Rien ne correspond à « ${text} ».` : `Aucune opération ${where}.`}
          </p>
          {other > 0 ? <p className="mt-1 text-soft">{`${other} ${kind === 'income' ? 'dépense' : 'revenu'}${other > 1 ? 's' : ''} ${text ? (other > 1 ? 'correspondent' : 'correspond') : 'ce mois-là'}. Le filtre ne montre que les ${kindName}.`}</p>
            : text && <p className="mt-1 text-soft">Essaie un mot plus court, un montant comme 39,90, ou un mois.</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {other > 0 && <button className="btn btn-main" onClick={() => set({ kind: 'all' })}>Tout afficher</button>}
            {!text && <button className={`btn ${other ? 'btn-quiet' : 'btn-main'}`} onClick={() => open({ kind: 'tx', date: month === monthOf(today()) ? undefined : dayInMonth(month, Number(today().slice(8))) })}>Ajouter une opération</button>}
          </div>
          </div>
        </div>
      )}
      {list.length > 0 && (wide ? (
        <table className="lists-table">
          <caption className="sr-only">{text ? 'Résultats de la recherche' : `Opérations de ${monthLabel(month).toLowerCase()}`}</caption>
          <colgroup><col className="w-48 xl:w-60" /><col /><col className="w-[18%] xl:w-1/5" /><col className="w-44 xl:w-48" /></colgroup>
          <thead><tr>{head('date', 'Date')}<th scope="col">Opération</th><th scope="col">Catégorie</th>{head('amount', 'Montant')}</tr></thead>
          {by === 'amount' ? <tbody>{list.map((t) => row(t))}</tbody>
            : [...days].map(([date, items]) => <tbody key={date} data-day={date} className={date === target ? 'lists-target' : ''}>{items.map((t, i) => row(t, i ? 0 : items.length))}</tbody>)}
        </table>
      ) : by === 'amount' ? <ul className="border-t border-line pt-2">{list.map(item)}</ul>
        : [...days].map(([date, items]) => (
        <section key={date} data-day={date} className={`border-t border-line pb-1.5 ${date === target ? 'lists-target' : ''}`}>
          <div className="lists-date">
            <h2 className="text-base font-bold">{day(date)}</h2>
            {items.length > 1 && <span className="tnum shrink-0 text-sm text-soft">Total <span className={tone(totals.get(date)!)}>{signedMoney(totals.get(date)!)}</span></span>}
          </div>
          <ul>{items.map(item)}</ul>
        </section>
      )))}
      {hidden > 0 && (
        <div className="mt-6 text-center">
          <p className="mb-2 text-sm text-soft">{list.length} affichées sur {matches.length}. Les totaux comptent tout.</p>
          <button className="btn btn-quiet" onClick={() => setPage({ view, size: size + PAGE })}>Afficher {hidden > PAGE ? `${PAGE} de plus` : `les ${hidden} dernières`}</button>
        </div>
      )}
    </div>
  )
}

import { ArrowDownLeft, ArrowUpRight, ChevronDown, ChevronsUpDown, ChevronUp, Search } from 'lucide-react'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { Art } from '../components/Art'
import { Segmented } from '../components/ui'
import type { SheetState } from '../components/forms'
import { dayLabel, monthLabel, monthOf } from '../lib/dates'
import { money, tone } from '../lib/format'
import { useStore } from '../lib/store'
import type { Tx } from '../lib/types'
import { MonthNav } from './Board'

const LIMIT = 400
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const signed = (t: Tx) => (t.type === 'income' ? t.amount : -t.amount)

export function useMedia(query: string) {
  return useSyncExternalStore(
    (f) => { const mq = matchMedia(query); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f) },
    () => matchMedia(query).matches,
  )
}

export function Journal({ month, setMonth, open }: { month: string; setMonth: (m: string) => void; open: (s: SheetState) => void }) {
  const { txs, categories, currency } = useStore()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<'all' | Tx['type']>('all')
  const [sort, setSort] = useState<{ by: 'date' | 'amount'; up: boolean }>({ by: 'date', up: false })
  const wide = useMedia('(min-width: 1024px)')
  // Le tri se règle dans les en-têtes du tableau : la liste du téléphone reste par date.
  const { by, up } = wide ? sort : { by: 'date', up: false }
  const cats = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const q = fold(query.trim())
  // La recherche porte sur tout l'historique ; sans recherche, on montre le mois choisi.
  const matches = txs.filter((t) => (q ? fold(`${t.note} ${cats.get(t.categoryId)?.name ?? ''}`).includes(q) : monthOf(t.date) === month))
    .filter((t) => kind === 'all' || t.type === kind)
    .sort((a, b) => (up ? 1 : -1) * (by === 'amount' ? a.amount - b.amount : a.date.localeCompare(b.date)) || b.date.localeCompare(a.date))
  const list = matches.slice(0, LIMIT)
  // Totaux calculés sur tous les résultats, même ceux qui ne sont pas affichés.
  const sums = { income: 0, expense: 0 }
  const totals = new Map<string, number>()
  for (const t of matches) {
    sums[t.type] += t.amount
    totals.set(t.date, (totals.get(t.date) ?? 0) + signed(t))
  }
  const days = new Map<string, Tx[]>()
  for (const t of list) days.set(t.date, [...(days.get(t.date) ?? []), t])

  const signedMoney = (n: number) => money(n, currency, { sign: true })
  const day = (date: string) => <>{dayLabel(date)}{q && <span className="font-normal text-soft"> {date.slice(0, 4)}</span>}</>
  const art = (t: Tx) => {
    const c = cats.get(t.categoryId)
    return <span className="relative size-11 shrink-0 overflow-hidden rounded-xl"><Art scene={c?.scene ?? 'autre'} tint={c?.tint ?? 'citron'} /></span>
  }
  const amount = (t: Tx) => <span className={`tnum font-semibold whitespace-nowrap ${tone(signed(t))}`}>{signedMoney(signed(t))}</span>
  const count = `${matches.length} ${q ? 'résultat' : 'opération'}${matches.length > 1 ? 's' : ''}`

  const row = (t: Tx, first?: number) => (
    <tr key={t.id} className="lists-row" onClick={() => open({ kind: 'tx', tx: t })}>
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
      <td className="text-soft"><span className="line-clamp-2 break-words">{cats.get(t.categoryId)?.name}</span></td>
      <td className="text-right">{amount(t)}</td>
    </tr>
  )
  const head = (key: 'date' | 'amount', label: string) => {
    const Icon = by !== key ? ChevronsUpDown : up ? ChevronUp : ChevronDown
    return (
      <th scope="col" aria-sort={by !== key ? undefined : up ? 'ascending' : 'descending'} className={key === 'amount' ? 'text-right' : ''}>
        <button className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg font-semibold hover:text-ink ${key === 'amount' ? 'flex-row-reverse' : ''} ${by === key ? 'text-ink' : ''}`}
          onClick={() => setSort({ by: key, up: by === key && !up })}>{label}<Icon size={16} aria-hidden="true" /></button>
      </th>
    )
  }

  return (
    <div>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-2 lg:mb-6">
        <h1 className="text-4xl font-extrabold tracking-tight">Opérations</h1>
        {!q && <MonthNav month={month} setMonth={setMonth} />}
      </header>
      <div className="mb-6 grid gap-3 md:grid-cols-[1fr_22rem] md:gap-4">
        <div className="relative">
          <Search size={20} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-soft" />
          <input id="search" type="search" aria-label="Rechercher" placeholder="Rechercher dans tout l’historique" className="field rounded-full pl-12" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <Segmented label="Filtrer" value={kind} options={[['all', 'Tout'], ['expense', 'Dépenses'], ['income', 'Revenus']]} onChange={setKind} />
      </div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
      {matches.length > 0 && (
        <dl className="flex flex-wrap gap-x-10 gap-y-3">
          {([['income', 'Entrées', ArrowDownLeft], ['expense', 'Sorties', ArrowUpRight]] as const).map(([type, label, Icon]) => (kind === 'all' || kind === type) && (
            <div key={type} className="grid grid-cols-[auto_1fr] items-center gap-x-3">
              <span aria-hidden="true" className={`row-span-2 grid size-11 place-items-center rounded-full ${type === 'income' ? 'bg-in text-white' : 'border-2 border-out text-out'}`}><Icon size={22} strokeWidth={2.4} /></span>
              <dt className="text-sm text-soft">{label}</dt>
              <dd className={`font-display text-2xl leading-tight font-bold lg:text-3xl ${tone(type === 'income' ? sums[type] : -sums[type])}`}>{money(sums[type], currency)}</dd>
            </div>
          ))}
        </dl>
      )}
      {(q || matches.length > 0) && <p className="text-soft" role={q ? 'status' : undefined}>{matches.length === 0 ? `Rien ne correspond à « ${query.trim()} ».` : `${count}${q ? ' dans tout l’historique' : ''}${matches.length > LIMIT ? `, les ${LIMIT} ${q ? 'premiers affichés' : 'premières affichées'}` : ''}`}</p>}
      </div>
      {!q && !list.length && (
        <div className="py-10">
          <p className="mb-4 text-lg">{kind === 'expense' ? 'Aucune dépense' : kind === 'income' ? 'Aucun revenu' : 'Aucune opération'} en {monthLabel(month).toLowerCase()}.</p>
          <button className="btn btn-main" onClick={() => open({ kind: 'tx' })}>Ajouter une opération</button>
        </div>
      )}
      {list.length > 0 && (wide ? (
        <table className="lists-table">
          <caption className="sr-only">{q ? 'Résultats de la recherche' : `Opérations de ${monthLabel(month).toLowerCase()}`}</caption>
          <colgroup><col className="w-48 xl:w-60" /><col /><col className="w-[18%] xl:w-1/5" /><col className="w-44 xl:w-48" /></colgroup>
          <thead><tr>{head('date', 'Date')}<th scope="col">Opération</th><th scope="col">Catégorie</th>{head('amount', 'Montant')}</tr></thead>
          {by === 'amount' ? <tbody>{list.map((t) => row(t))}</tbody>
            : [...days].map(([date, items]) => <tbody key={date}>{items.map((t, i) => row(t, i ? 0 : items.length))}</tbody>)}
        </table>
      ) : [...days].map(([date, items]) => (
        <section key={date} className="mb-3 border-t border-line pt-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-base font-bold">{day(date)}</h2>
            {items.length > 1 && <span className="tnum shrink-0 text-sm text-soft">Total <span className={tone(totals.get(date)!)}>{signedMoney(totals.get(date)!)}</span></span>}
          </div>
          <ul className="mt-1">
            {items.map((t) => {
              const c = cats.get(t.categoryId)
              return (
                <li key={t.id}>
                  <button className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 py-1.5 text-left hover:bg-field" onClick={() => open({ kind: 'tx', tx: t })}>
                    {art(t)}
                    <span className="min-w-0 flex-1 leading-snug"><span className="line-clamp-2 font-medium break-words">{t.note || c?.name}</span>{t.note && <span className="block truncate text-sm text-soft">{c?.name}</span>}</span>
                    <span className="shrink-0">{amount(t)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )))}
    </div>
  )
}

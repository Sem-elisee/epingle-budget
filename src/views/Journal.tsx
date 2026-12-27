import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Art } from '../components/Art'
import { Segmented } from '../components/ui'
import type { SheetState } from '../components/forms'
import { dayLabel, monthLabel, monthOf } from '../lib/dates'
import { money } from '../lib/format'
import { useStore } from '../lib/store'
import type { Tx } from '../lib/types'
import { MonthNav } from './Board'

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function Journal({ month, setMonth, open }: { month: string; setMonth: (m: string) => void; open: (s: SheetState) => void }) {
  const { txs, categories, currency } = useStore()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<'all' | Tx['type']>('all')
  const cats = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const q = fold(query.trim())
  // La recherche porte sur tout l'historique ; sans recherche, on montre le mois choisi.
  const matches = txs.filter((t) => (q ? fold(`${t.note} ${cats.get(t.categoryId)?.name ?? ''}`).includes(q) : monthOf(t.date) === month))
    .filter((t) => kind === 'all' || t.type === kind)
    .sort((a, b) => b.date.localeCompare(a.date))
  const list = matches.slice(0, 400)
  const days = new Map<string, Tx[]>()
  for (const t of list) days.set(t.date, [...(days.get(t.date) ?? []), t])

  return (
    <div className="mx-auto max-w-2xl">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-4xl font-extrabold tracking-tight">Opérations</h1>
        {!q && <MonthNav month={month} setMonth={setMonth} />}
      </header>
      <div className="relative mb-6">
        <Search size={20} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-soft" />
        <input id="search" type="search" aria-label="Rechercher" placeholder="Rechercher dans tout l’historique" className="field rounded-full pl-12" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="mb-6"><Segmented label="Filtrer" value={kind} options={[['all', 'Tout'], ['expense', 'Dépenses'], ['income', 'Revenus']]} onChange={setKind} /></div>
      {q && <p className="mb-4 text-soft" role="status">{matches.length === 0 ? `Rien ne correspond à « ${query.trim()} ».` : `${matches.length} résultat${matches.length > 1 ? 's' : ''}${matches.length > list.length ? `, les ${list.length} plus récents affichés` : ''}`}</p>}
      {!q && !list.length && (
        <div className="py-10">
          <p className="mb-4 text-lg">{kind === 'expense' ? 'Aucune dépense' : kind === 'income' ? 'Aucun revenu' : 'Aucune opération'} en {monthLabel(month).toLowerCase()}.</p>
          <button className="btn btn-main" onClick={() => open({ kind: 'tx' })}>Ajouter une opération</button>
        </div>
      )}
      {[...days].map(([date, items]) => (
        <section key={date} className="mb-6">
          <h2 className="mb-1 text-base font-bold">{dayLabel(date)}{q && <span className="font-normal text-soft"> {date.slice(0, 4)}</span>}</h2>
          <ul>
            {items.map((t) => {
              const c = cats.get(t.categoryId)
              return (
                <li key={t.id}>
                  <button className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3.5 rounded-2xl p-2 text-left hover:bg-field" onClick={() => open({ kind: 'tx', tx: t })}>
                    <span className="relative size-12 shrink-0 overflow-hidden rounded-xl"><Art scene={c?.scene ?? 'autre'} tint={c?.tint ?? 'citron'} /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{t.note || c?.name}</span>{t.note && <span className="block truncate text-sm text-soft">{c?.name}</span>}</span>
                    <span className="tnum shrink-0 font-semibold">{money(t.type === 'income' ? t.amount : -t.amount, currency, { sign: true })}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}

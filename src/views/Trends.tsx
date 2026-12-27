import { useState } from 'react'
import { Art } from '../components/Art'
import { history, spentByCategory } from '../lib/budget'
import { addMonths, monthLabel, monthName, monthShort } from '../lib/dates'
import { compact, money } from '../lib/format'
import { useStore } from '../lib/store'
import type { SheetState } from '../components/forms'
import { MonthNav } from './Board'

/** Graduations rondes : 0, pas, 2 × pas… */
function ticks(max: number) {
  const raw = Math.max(max, 100) / 3
  const p = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= raw)!
  return Array.from({ length: Math.ceil(Math.max(max, 100) / step) + 1 }, (_, i) => i * step)
}

export function Trends({ month, setMonth, open }: { month: string; setMonth: (m: string) => void; open: (s: SheetState) => void }) {
  const { txs, categories, currency } = useStore()
  const [focus, setFocus] = useState<number | null>(null)
  const h = history(txs, month)
  const scale = ticks(Math.max(...h.flatMap((x) => [x.income, x.expense])))
  const top = scale[scale.length - 1]
  const now = spentByCategory(txs, month)
  const before = spentByCategory(txs, addMonths(month, -1))
  const rows = categories.filter((c) => now[c.id]).sort((a, b) => now[b.id] - now[a.id])
  const max = Math.max(1, ...rows.map((c) => now[c.id]))
  const total = rows.reduce((n, c) => n + now[c.id], 0)
  const f = focus === null ? null : h[focus]
  const empty = h.every((x) => !x.income && !x.expense)

  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-4xl font-extrabold tracking-tight">Tendances</h1>
        <MonthNav month={month} setMonth={setMonth} />
      </header>
      {empty ? <p className="py-10 text-lg">Ajoute quelques opérations : tes tendances apparaîtront ici.</p> : (
        <>
          <section aria-labelledby="t-flow" className="mb-12">
            <h2 id="t-flow" className="text-xl font-bold">Revenus et dépenses sur six mois</h2>
            <div className="mt-2 flex min-h-6 flex-wrap gap-x-5 gap-y-1 text-sm">
              {([['Revenus', 'bg-in', f?.income], ['Dépenses', 'bg-out', f?.expense]] as const).map(([l, bg, v]) => (
                <span key={l} className="tnum flex items-center gap-2"><span className={`size-3 rounded-sm ${bg}`} />{l}{v !== undefined && <strong>{money(v, currency)}</strong>}</span>
              ))}
              {f && <span className="text-soft">{monthLabel(f.month)}</span>}
            </div>
            <div className="relative mt-5 h-60 pl-12" onPointerLeave={(e) => { if (e.pointerType === 'mouse') setFocus(null) }}>
              {scale.map((t) => (
                <div key={t} className="absolute right-0 left-12 border-t border-line" style={{ bottom: `${(t / top) * 100}%` }}>
                  <span className="tnum absolute -left-12 w-10 -translate-y-1/2 text-right text-xs text-soft">{compact(t)}</span>
                </div>
              ))}
              <div className="relative flex h-full">
                {h.map((x, i) => (
                  <button key={x.month} aria-label={`${monthLabel(x.month)} : revenus ${money(x.income, currency)}, dépenses ${money(x.expense, currency)}`}
                    onPointerEnter={() => setFocus(i)} onFocus={() => setFocus(i)} onClick={() => setFocus(i)}
                    className={`relative flex h-full flex-1 items-end justify-center gap-0.5 rounded-t-xl ${focus === i ? 'bg-ink/5' : ''}`}>
                    <span className="w-2/5 max-w-6 rounded-t bg-in" style={{ height: `${(x.income / top) * 100}%` }} />
                    <span className="w-2/5 max-w-6 rounded-t bg-out" style={{ height: `${(x.expense / top) * 100}%` }} />
                    <span className="absolute top-full mt-2 text-xs text-soft">{monthShort(x.month)}</span>
                  </button>
                ))}
              </div>
            </div>
            <details className="mt-10 text-sm">
              <summary className="font-semibold">Voir les chiffres</summary>
              <table className="tnum mt-3 w-full text-right">
                <thead><tr className="text-soft"><th className="py-1.5 text-left font-medium">Mois</th><th className="font-medium">Revenus</th><th className="font-medium">Dépenses</th></tr></thead>
                <tbody>{h.map((x) => <tr key={x.month} className="border-t border-line"><th className="py-2 text-left font-medium">{monthLabel(x.month)}</th><td>{money(x.income, currency)}</td><td>{money(x.expense, currency)}</td></tr>)}</tbody>
              </table>
            </details>
          </section>
          <section aria-labelledby="t-cat">
            <h2 id="t-cat" className="text-xl font-bold">Où part l’argent en {monthName(month)}</h2>
            {!rows.length && <p className="mt-3 text-soft">Aucune dépense ce mois-ci.</p>}
            <ul className="mt-3 space-y-1">
              {rows.map((c) => {
                const diff = now[c.id] - (before[c.id] ?? 0)
                return (
                  <li key={c.id}><button className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-4 rounded-2xl p-2 text-left hover:bg-field" onClick={() => open({ kind: 'envelope', id: c.id, month })}>
                    <span className="relative size-12 shrink-0 overflow-hidden rounded-xl"><Art scene={c.scene} tint={c.tint} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between gap-3"><span className="truncate font-semibold">{c.name}</span><span className="tnum shrink-0 font-semibold">{money(now[c.id], currency)}</span></div>
                      <div className="my-1.5 h-2.5"><div className="h-full rounded-r bg-out" style={{ width: `${(now[c.id] / max) * 100}%` }} /></div>
                      <p className="tnum text-sm text-soft">{Math.round((now[c.id] / total) * 100)} % du total, {diff === 0 ? 'comme le mois d’avant' : `${money(Math.abs(diff), currency)} de ${diff > 0 ? 'plus' : 'moins'} que le mois d’avant`}</p>
                    </div>
                  </button></li>
                )
              })}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}

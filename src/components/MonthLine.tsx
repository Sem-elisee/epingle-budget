import { useState, type PointerEvent } from 'react'
import { addMonths, dayInMonth, daysInMonth, monthLabel, monthName, monthOf, shortDate, today } from '../lib/dates'
import { compact, money } from '../lib/format'
import type { Category, Tx } from '../lib/types'

/** Graduations rondes : 0, pas, 2 × pas… */
export function ticks(max: number) {
  const raw = Math.max(max, 100) / 3
  const p = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= raw)!
  return Array.from({ length: Math.ceil(Math.max(max, 100) / step) + 1 }, (_, i) => i * step)
}

/** Dépenses cumulées, jour après jour, face au mois d'avant. */
export function MonthLine({ month, txs, categories, currency }: { month: string; txs: Tx[]; categories: Category[]; currency: string }) {
  const [picked, setPicked] = useState<{ month: string; day: number } | null>(null)
  const m = (n: number) => money(n, currency)
  const prev = addMonths(month, -1)
  const of = (mo: string, day: number) => txs.filter((t) => t.type === 'expense' && monthOf(t.date) === mo && Number(t.date.slice(8)) === day)
  const running = (mo: string, last: number) => {
    let sum = 0
    return Array.from({ length: last }, (_, i) => (sum += of(mo, i + 1).reduce((n, t) => n + t.amount, 0)))
  }
  // Le mois en cours s'arrête à aujourd'hui.
  const lastDay = month === monthOf(today()) ? Number(today().slice(8)) : daysInMonth(month)
  const now = running(month, lastDay)
  const before = running(prev, daysInMonth(prev))
  const hasBefore = before[before.length - 1] > 0
  const days = Math.max(daysInMonth(month), hasBefore ? before.length : 0)
  const scale = ticks(Math.max(now[lastDay - 1], before[before.length - 1]))
  const top = scale[scale.length - 1]
  const x = (day: number) => ((day - 1) / (days - 1)) * 100
  const y = (v: number) => 100 - (v / top) * 100
  const path = (v: number[]) => v.map((n, i) => `${i ? 'L' : 'M'}${x(i + 1)} ${y(n)}`).join('')

  const day = Math.min(lastDay, picked?.month === month ? picked.day : lastDay)
  const beforeAt = before[Math.min(day, before.length) - 1]
  const list = of(month, day).sort((a, b) => b.amount - a.amount)
  const label = (t: Tx) => t.note || categories.find((c) => c.id === t.categoryId)?.name
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setPicked({ month, day: Math.min(lastDay, Math.max(1, Math.round(((e.clientX - r.left) / r.width) * (days - 1)) + 1)) })
  }
  const spentDays = now.map((v, i) => ({ day: i + 1, sum: v, spent: v - (now[i - 1] ?? 0) })).filter((d) => d.spent)

  return (
    <section aria-labelledby="t-month" className="flex min-w-0 flex-col">
      <h2 id="t-month" className="text-xl font-bold">Ton mois jour par jour</h2>
      <p className="mt-3 text-sm text-soft">Total dépensé au {shortDate(dayInMonth(month, day))}</p>
      <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1">
        <span className="tnum flex items-center gap-2"><span className="h-1 w-4 rounded-full bg-out" /><span className="first-letter:uppercase">{monthName(month)}</span><strong>{m(now[day - 1])}</strong></span>
        {hasBefore && <span className="tnum flex items-center gap-2"><span className="lists-dash" /><span className="first-letter:uppercase">{monthName(prev)}</span><strong>{m(beforeAt)}</strong></span>}
      </div>
      <p className="mt-1 min-h-10 text-sm text-soft">
        {list.length ? <>Ce jour-là : {list.slice(0, 2).map((t) => `${label(t)} ${m(t.amount)}`).join(', ')}{list.length > 2 && ` et ${list.length - 2} autre${list.length > 3 ? 's' : ''}`}.</> : 'Rien dépensé ce jour-là.'}
      </p>
      <div className="mt-4 mb-8 h-60 pl-12 lg:h-auto lg:min-h-64 lg:flex-1">
        <div className="lists-plot relative h-full cursor-crosshair touch-pan-y" onPointerDown={pick} onPointerMove={pick}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPicked(null) }}>
          {scale.map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(t / top) * 100}%` }}>
              <span className="tnum absolute -left-12 w-10 -translate-y-1/2 text-right text-xs text-soft">{compact(t)}</span>
            </div>
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible" fill="none" strokeLinejoin="round" strokeLinecap="round">
            <path d={`${path(now)}L${x(lastDay)} 100L0 100Z`} fill="var(--out)" opacity=".1" />
            {hasBefore && <path d={path(before)} stroke="var(--soft)" strokeWidth="2" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />}
            <path d={path(now)} stroke="var(--out)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
          </svg>
          <span aria-hidden="true" className="absolute inset-y-0 w-px bg-ink/40" style={{ left: `${x(day)}%` }} />
          {hasBefore && <span aria-hidden="true" className="lists-dot bg-soft" style={{ left: `${x(day)}%`, top: `${y(beforeAt)}%` }} />}
          <span aria-hidden="true" className="lists-dot bg-out" style={{ left: `${x(day)}%`, top: `${y(now[day - 1])}%` }} />
          {[1, 10, 20, days].map((d) => <span key={d} className="tnum absolute top-full mt-2 -translate-x-1/2 text-xs text-soft" style={{ left: `${x(d)}%` }}>{d}</span>)}
          {/* Au clavier et au lecteur d'écran, le graphique se parcourt comme un curseur. */}
          <input type="range" min={1} max={lastDay} value={day} onChange={(e) => setPicked({ month, day: Number(e.target.value) })} aria-label="Jour du mois"
            aria-valuetext={`${shortDate(dayInMonth(month, day))} : ${m(now[day - 1])} dépensés${hasBefore ? `, ${m(beforeAt)} le mois d’avant` : ''}`}
            className="pointer-events-none absolute inset-0 size-full opacity-0" />
        </div>
      </div>
      <details className="text-sm">
        <summary className="py-3 font-semibold">Voir chaque jour</summary>
        <table className="tnum w-full text-right">
          <caption className="sr-only">Dépenses de {monthLabel(month)}, jour par jour</caption>
          <thead><tr className="text-soft"><th scope="col" className="py-1.5 text-left font-medium">Jour</th><th scope="col" className="font-medium">Dépensé</th><th scope="col" className="font-medium">Total</th></tr></thead>
          <tbody>{spentDays.map((d) => <tr key={d.day} className="border-t border-line"><th scope="row" className="py-2 text-left font-medium">{shortDate(dayInMonth(month, d.day))}</th><td className="pl-2">{m(d.spent)}</td><td className="pl-2">{m(d.sum)}</td></tr>)}</tbody>
        </table>
      </details>
    </section>
  )
}

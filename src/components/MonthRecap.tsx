import { ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { monthsWithData, recap } from '../lib/budget'
import { addMonths, monthLabel, monthName, today } from '../lib/dates'
import { money, tone } from '../lib/format'
import { useStore } from '../lib/store'

const STEP = 12
const COLS = 'lg:grid lg:grid-cols-[1.2fr_1fr_1fr_1fr_1fr_1.5rem] lg:items-center lg:gap-4'

/** Ouvre Tendances sur le récap. */
export function showRecap() {
  location.hash = 'tendances'
  setTimeout(() => { const el = document.getElementById('t-recap'); el?.scrollIntoView(); el?.focus({ preventScroll: true }) }, 150)
}

/** Chaque mois : ce qu'il y avait, ce qui est parti, ce qui restait. Ouvrir un mois montre tout le calcul. */
export function MonthRecap({ month }: { month: string }) {
  const { txs, recurring, goals, loans, fixes, carry, currency } = useStore()
  const [count, setCount] = useState(STEP)
  const day = today()
  const { months, rows } = useMemo(() => {
    const data = { txs, recurring, goals, loans, fixes, carry }
    const months = monthsWithData(data, day)
    return { months, rows: months.slice(0, Math.max(count, months.indexOf(month) + 1)).map((x) => recap(data, x, day)) }
  }, [txs, recurring, goals, loans, fixes, carry, day, count, month])
  if (!rows.length) return null
  const m = (n: number) => money(n, currency)
  const signed = (n: number) => (n ? money(n, currency, { sign: true }) : m(0))
  const others = rows.some((r) => r.other)

  return (
    <section aria-labelledby="t-recap" className="mt-14 lg:mt-16">
      <h2 id="t-recap" tabIndex={-1} className="scroll-mt-6 outline-none text-xl font-bold">Mois par mois</h2>
      <p className="mt-1 text-sm text-soft">Ce que tu avais, ce que tu as dépensé et ce qu’il restait. Touche un mois pour voir le calcul.</p>
      <div aria-hidden="true" className={`mt-4 hidden px-4 text-right text-sm text-soft ${COLS}`}>
        <span className="text-left">Mois</span><span>J’avais</span><span>Dépensé</span><span>{others && 'Autres'}</span><span>Reste</span>
      </div>
      <ul className="mt-3 space-y-2 lg:mt-2">
        {rows.map((r) => {
          const before = addMonths(r.month, -1)
          const lines: [string, number][] = [
            ...(r.carry ? [[`${r.carry > 0 ? 'Reste' : 'Dépassement'} ${/^[ao]/.test(monthName(before)) ? 'd’' : 'de '}${monthName(before)}`, r.carry] as [string, number]] : []),
            [r.expected ? 'Revenus, reçus et attendus' : 'Revenus', r.income],
            ...(r.fix ? [['Correction', r.fix] as [string, number]] : []),
          ]
          const out: [string, number][] = ([['Dépensé', -r.spent], ['À payer ce mois-ci', -r.bills], [r.putAside < 0 ? 'Repris de tes envies' : 'Mis de côté', -r.putAside], ['Crédits', r.loans]] as [string, number][]).filter(([l, v]) => v || l === 'Dépensé')
          const line = ([l, v]: [string, number]) => <div key={l} className="flex justify-between gap-4 py-1"><dt>{l}</dt><dd className={`shrink-0 font-semibold ${tone(v)}`}>{signed(v)}</dd></div>
          const total = (l: string, v: number, color = '') => <div className="flex justify-between gap-4 border-t border-line py-2 font-bold"><dt>{l}</dt><dd className={`shrink-0 ${color}`}>{m(v)}</dd></div>
          return (
            <li key={r.month}>
              <details className="group tnum rounded-2xl bg-field" open={r.month === month}>
                <summary className="cursor-pointer list-none rounded-2xl px-4 py-3 [&::-webkit-details-marker]:hidden">
                  <span className={`hidden text-right ${COLS}`}>
                    <span className="text-left font-semibold">{monthLabel(r.month)}{r.current && <span className="block text-sm font-normal text-soft">en cours</span>}</span>
                    <span>{m(r.had)}</span><span className={tone(-r.spent)}>{m(r.spent)}</span><span className={tone(r.other)}>{others && signed(r.other)}</span>
                    <strong className={tone(r.left)}>{m(r.left)}</strong><ChevronDown size={18} className="group-open:rotate-180" />
                  </span>
                  <span className="block lg:hidden">
                    <span className="flex items-center justify-between gap-3">
                      <span className="font-semibold">{monthLabel(r.month)}{r.current && <span className="text-sm font-normal text-soft">, en cours</span>}</span>
                      <ChevronDown size={18} className="shrink-0 group-open:rotate-180" />
                    </span>
                    <span className="mt-1 flex flex-wrap gap-x-5 gap-y-0.5 text-sm group-open:hidden">
                      <span>J’avais <strong>{m(r.had)}</strong></span><span>Dépensé <strong className={tone(-r.spent)}>{m(r.spent)}</strong></span>{r.other !== 0 && <span>Autres <strong className={tone(r.other)}>{signed(r.other)}</strong></span>}<span>Reste <strong className={tone(r.left)}>{m(r.left)}</strong></span>
                    </span>
                  </span>
                </summary>
                <dl className="max-w-xl px-4 pb-3">
                  {lines.map(line)}
                  {total('J’avais', r.had)}
                  {out.map(line)}
                  {total(r.left < 0 ? 'Dépassement' : r.current ? 'Il te reste' : 'Reste à la fin du mois', r.left, tone(r.left))}
                </dl>
              </details>
            </li>
          )
        })}
      </ul>
      {others && <p className="mt-3 text-sm text-soft">Autres : argent mis de côté, crédits et factures à payer.</p>}
      {months.length > rows.length && <button className="btn btn-quiet mt-4 text-sm" onClick={() => setCount(rows.length + STEP)}>Voir les mois d’avant</button>}
    </section>
  )
}

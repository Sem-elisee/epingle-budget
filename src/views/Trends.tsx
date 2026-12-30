import { useRef, useState, type CSSProperties } from 'react'
import { Art } from '../components/Art'
import { Band, EmptyArt } from '../components/Band'
import { history, spentByCategory } from '../lib/budget'
import { addMonths, monthLabel, monthName, monthOf, monthShort, today } from '../lib/dates'
import { compact, money, tone } from '../lib/format'
import { showOperations } from '../lib/journal'
import { useStore } from '../lib/store'
import type { SheetState } from '../components/forms'
import { TINTS } from '../lib/tints'
import type { Category } from '../lib/types'
import { MonthLine, ticks } from '../components/MonthLine'
import { MonthRecap, showRecap } from '../components/MonthRecap'
import { MonthNav } from './Board'
import { useMedia } from './Journal'

interface Tile { cat?: Category; value: number }

/** Regroupe les petites parts, qui seraient illisibles, tant que leur somme reste sous 6 %. Une vraie dépense garde sa pièce. */
function toTiles(rows: Category[], spent: Record<string, number>, total: number): Tile[] {
  const tiles: Tile[] = rows.map((cat) => ({ cat, value: spent[cat.id] }))
  const rest = { count: 0, value: 0 }
  while (tiles.length > 1 && tiles[tiles.length - 1].value < total * (rest.count && rest.value < total * 0.06 ? 0.12 : 0.06)) {
    rest.value += tiles.pop()!.value
    rest.count++
  }
  if (rest.count) tiles.push({ cat: rest.count === 1 ? rows[rows.length - 1] : undefined, value: rest.value })
  return tiles
}

/** Mosaïque « squarified » : surfaces proportionnelles, formes aussi carrées que possible. Résultat en %. */
function mosaic(values: number[], ratio: number) {
  const total = values.reduce((a, b) => a + b, 0)
  const areas = values.map((v) => (v / total) * ratio)
  const out: { x: number; y: number; w: number; h: number }[] = []
  let [x, y, w, h] = [0, 0, ratio, 1]
  while (out.length < areas.length) {
    const left = areas.slice(out.length)
    const side = Math.min(w, h)
    const worst = (n: number) => {
      const s = left.slice(0, n).reduce((a, b) => a + b, 0)
      return Math.max(...left.slice(0, n).map((a) => Math.max((side * side * a) / (s * s), (s * s) / (side * side * a))))
    }
    let n = 1
    while (n < left.length && worst(n + 1) <= worst(n)) n++
    const sum = left.slice(0, n).reduce((a, b) => a + b, 0)
    const thick = sum / side
    let at = 0
    for (const a of left.slice(0, n)) {
      const len = a / thick
      out.push(w >= h ? { x, y: y + at, w: thick, h: len } : { x: x + at, y, w: len, h: thick })
      at += len
    }
    if (w >= h) { x += thick; w -= thick } else { y += thick; h -= thick }
  }
  return out.map((r) => ({ left: `${(r.x / ratio) * 100}%`, top: `${r.y * 100}%`, width: `${(r.w / ratio) * 100}%`, height: `${r.h * 100}%` }))
}

const monthIndex = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7))

export function Trends({ month, setMonth, open }: { month: string; setMonth: (m: string) => void; open: (s: SheetState) => void }) {
  const { txs, categories, currency } = useStore()
  const [focus, setFocus] = useState<number | null>(null)
  const listed = useRef<HTMLUListElement>(null)
  // Plus haute quand la colonne est étroite : téléphone, et petit écran à deux colonnes.
  const ratio = useMedia('(min-width: 640px) and (max-width: 1023px), (min-width: 1280px)') ? 1.3 : 0.95
  const wide = useMedia('(min-width: 1024px)')
  const m = (n: number) => money(n, currency)
  // La période avance par blocs de six mois : choisir un mois du graphique ne décale pas les autres.
  const thisMonth = monthOf(today())
  const h = history(txs, addMonths(thisMonth, -6 * Math.floor(Math.max(0, monthIndex(thisMonth) - monthIndex(month)) / 6)))
  const scale = ticks(Math.max(...h.flatMap((x) => [x.income, x.expense])))
  const top = scale[scale.length - 1]
  const now = spentByCategory(txs, month)
  const rows = categories.filter((c) => now[c.id]).sort((a, b) => now[b.id] - now[a.id])
  const total = rows.reduce((n, c) => n + now[c.id], 0)
  const chosen = h.findIndex((x) => x.month === month)
  const f = h[focus ?? chosen]
  const empty = h.every((x) => !x.income && !x.expense)

  // Le mois en cours n'est pas fini : on le compare au mois d'avant, arrêté au même jour.
  const current = month === thisMonth
  const lastDay = current ? Number(today().slice(8)) : 31
  const upTo = txs.filter((t) => Number(t.date.slice(8)) <= lastDay)
  const nowCut = current ? spentByCategory(upTo, month) : now
  const before = spentByCategory(upTo, addMonths(month, -1))
  const add = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0)
  const nth = lastDay === 1 ? '1er' : lastDay
  const then = current ? `au ${nth} ${monthName(addMonths(month, -1))}` : `en ${monthName(addMonths(month, -1))}`
  const [spent, was] = [add(nowCut), add(before)]
  const ofPrev = addMonths(month, -1)
  const compared = `${
    !was ? '' : spent === was ? `, autant qu’${then}` : `, ${m(Math.abs(spent - was))} de ${spent > was ? 'plus' : 'moins'} qu’${then}`}.`
  // Ce qui explique l'écart : le budget qui a le plus bougé dans le même sens que le total, même s'il n'a plus aucune dépense.
  const diffOf = (c: Category) => (nowCut[c.id] ?? 0) - (before[c.id] ?? 0)
  const mover = categories.reduce<Category | undefined>((a, c) => (diffOf(c) * (spent - was) > 0 && Math.abs(diffOf(c)) > (a ? Math.abs(diffOf(a)) : 0) ? c : a), undefined)
  const reason = !was ? `Aucune dépense ${then}${current ? '' : ` ${ofPrev.slice(0, 4)}`} : rien à comparer.`
    : mover ? `Surtout ${mover.name} : ${!before[mover.id] ? `${m(nowCut[mover.id])}, rien ${then}` : !nowCut[mover.id] ? `rien, contre ${m(before[mover.id])} ${then}` : `${m(Math.abs(diffOf(mover)))} de ${diffOf(mover) > 0 ? 'plus' : 'moins'}`}.` : ''
  // Budgets sans dépense cette fois : sans eux, les écarts de la liste n'expliquent pas celui du total.
  const gone = was ? categories.filter((c) => !now[c.id] && before[c.id]).sort((a, b) => before[b.id] - before[a.id]) : []

  const tiles = toTiles(rows, now, total)
  const others = rows.filter((c) => !tiles.some((t) => t.cat === c))
  const places = mosaic(tiles.map((t) => t.value), ratio)

  return (
    <div>
      <Band scene="marches" title="Tendances"><MonthNav month={month} setMonth={setMonth} compact /></Band>
      {empty ? <div className="empty"><EmptyArt kind="pousse" /><p className="font-display text-xl font-bold">{txs.length ? 'Aucune opération sur ces six mois.' : 'Ajoute quelques opérations : tes tendances apparaîtront ici.'}</p></div> : (
        <>
          <p className="max-w-3xl font-display text-2xl leading-snug font-semibold text-balance lg:text-3xl">{current ? `Au ${nth} ${monthName(month)}` : `En ${monthName(month)}`}, tu as dépensé <span className={tone(-spent)}>{m(spent)}</span>{compared}</p>
          {reason && <p className="mt-2 max-w-3xl text-lg text-soft">{reason}</p>}
          <button className="btn btn-quiet mt-5 text-sm" onClick={showRecap}>Voir le récap mois par mois</button>
          <div className="mt-9 grid gap-12 lg:mt-11 lg:grid-cols-[5fr_6fr] lg:gap-8 xl:gap-14">
            <MonthLine month={month} txs={txs} categories={categories} currency={currency} />
            <section aria-labelledby="t-cat" className="min-w-0">
              <h2 id="t-cat" className="text-xl font-bold">Où part l’argent en {monthName(month)}</h2>
              {!rows.length ? <p className="mt-3 text-soft">Aucune dépense ce mois-ci.</p> : (
                <div className="lists-mosaic mt-4" style={{ aspectRatio: ratio }}>
                  {tiles.map(({ cat: c, value }, i) => {
                    const text = (
                      <span className="lists-tag">
                        <span className="lists-label">{c?.name ?? 'Le reste'}</span>
                        {/* Pièce étroite : montant abrégé plutôt que coupé. */}
                        <span className={`lists-value ${m(value).length > 11 ? 'lists-long' : m(value).length > 7 ? 'lists-mid' : ''}`}><span>{m(value)}</span><span aria-hidden="true">{compact(value)}</span></span>
                        {!c && <span className="lists-more">{others.length} catégories</span>}
                      </span>
                    )
                    return (
                      <div key={c?.id ?? 'reste'} className="lists-cell" style={places[i]}>
                        {c ? (
                          <button className="lists-tile" style={{ '--bg': TINTS[c.tint]?.bg, '--deep': TINTS[c.tint]?.d } as CSSProperties} onClick={() => open({ kind: 'envelope', id: c.id, month })}>
                            <span className="lists-art"><Art scene={c.scene} tint={c.tint} /></span>{text}
                          </button>
                        ) : (
                          <button className="lists-tile lists-rest" onClick={() => {
                            const el = listed.current?.children[tiles.length - 1]?.querySelector('button')
                            el?.scrollIntoView({ block: 'center' })
                            el?.focus()
                          }}>
                            <span className="lists-minis">{others.slice(0, 4).map((o) => <span key={o.id}><Art scene={o.scene} tint={o.tint} /></span>)}</span>{text}
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          </div>
          {was > 0 && rows.length > 0 && <p className="mt-6 text-sm text-soft lg:mt-10">Part du mois, puis écart avec {current ? `le ${nth} ${monthName(ofPrev)}` : monthName(ofPrev)}</p>}
          <ul ref={listed} aria-labelledby="t-cat" className={`grid gap-x-14 gap-y-1 lg:grid-cols-2 ${was > 0 && rows.length > 0 ? 'mt-2' : 'mt-6 lg:mt-10'}`}>
            {[...rows, ...gone].map((c) => {
              const diff = diffOf(c)
              const part = Math.round(((now[c.id] ?? 0) / total) * 100)
              return (
                <li key={c.id} className="min-w-0"><button className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3.5 rounded-2xl p-2 text-left hover:bg-field" onClick={() => open({ kind: 'envelope', id: c.id, month })}>
                  <span className="relative size-11 shrink-0 overflow-hidden rounded-xl"><Art scene={c.scene} tint={c.tint} /></span>
                  <span className="min-w-0 flex-1 leading-snug">
                    <span className="flex justify-between gap-3 font-semibold"><span className="truncate">{c.name}</span><span className={`tnum shrink-0 ${tone(-(now[c.id] ?? 0))}`}>{m(now[c.id] ?? 0)}</span></span>
                    <span className="tnum block text-sm text-soft">{!now[c.id] ? `Rien ce mois-ci, ${m(before[c.id])} ${then}` : <>{part || 'Moins de 1'} %{!was ? ' de tes dépenses' : !before[c.id] ? `, rien ${then}` : diff === 0 ? ', sans changement' : `, ${m(Math.abs(diff))} de ${diff > 0 ? 'plus' : 'moins'}`}</>}</span>
                  </span>
                </button></li>
              )
            })}
          </ul>
        <section aria-labelledby="t-flow" className="mt-14 grid min-w-0 lg:mt-16 lg:grid-cols-[5fr_6fr] lg:gap-x-8 xl:gap-x-14">
          <div className="flex min-w-0 flex-col">
          <h2 id="t-flow" className="text-xl font-bold">Revenus et dépenses sur six mois</h2>
          <p className="mt-3 text-sm text-soft">{monthLabel(f.month)}{f.month === thisMonth && ', mois en cours'}</p>
          <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1">
            {([['Revenus', 'bg-in', f.income, tone(f.income)], ['Dépenses', 'bg-out', f.expense, tone(-f.expense)]] as const).map(([l, bg, v, color]) => (
              <span key={l} className="tnum flex items-center gap-2"><span className={`size-3 rounded-sm ${bg}`} />{l}<strong className={color}>{m(v)}</strong></span>
            ))}
          </div>
          <p className="tnum mt-1 text-sm text-soft">Revenus moins dépenses : <span className={`font-semibold ${tone(f.income - f.expense)}`}>{money(f.income - f.expense, currency, { sign: true })}</span></p>
          <div className="relative mt-6 mb-8 h-60 pl-12 lg:h-72" onPointerLeave={() => setFocus(null)}>
            <div className="relative h-full">
              {scale.map((t) => (
                <div key={t} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(t / top) * 100}%` }}>
                  <span className="tnum absolute -left-12 w-10 -translate-y-1/2 text-right text-xs text-soft">{compact(t)}</span>
                </div>
              ))}
              <div className="absolute inset-0 flex">
                {h.map((x, i) => (
                  <button key={x.month} aria-label={`${monthLabel(x.month)} : revenus ${m(x.income)}, dépenses ${m(x.expense)}`} aria-pressed={i === chosen}
                    onPointerEnter={(e) => { if (e.pointerType === 'mouse') setFocus(i) }} onFocus={() => setFocus(i)} onBlur={() => setFocus(null)}
                    onClick={() => { setFocus(null); setMonth(x.month) }}
                    className="lists-month relative flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 rounded-t-xl">
                    <span className="lists-bar lists-bar-in" style={{ height: `${(x.income / top) * 100}%` }} />
                    <span className="lists-bar lists-bar-out" style={{ height: `${(x.expense / top) * 100}%` }} />
                    <span className="lists-name absolute top-full mt-2 text-xs">{monthShort(x.month)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <button className="btn btn-quiet self-start text-sm" onClick={() => showOperations()}>Voir les opérations {/^[ao]/.test(monthName(month)) ? 'd’' : 'de '}{monthName(month)}</button>
          </div>
          <details className="text-sm lg:self-end" open={wide}>
            <summary className="fold">Voir les chiffres</summary>
            <table className="tnum w-full text-right">
              <thead><tr className="text-soft"><th scope="col" className="py-1.5 text-left font-medium">Mois</th><th scope="col" className="font-medium">Revenus</th><th scope="col" className="font-medium">Dépenses</th></tr></thead>
              <tbody>{h.map((x) => <tr key={x.month} className={`border-t border-line ${x.month === month ? 'font-bold' : ''}`}><th scope="row" className={`py-2 text-left ${x.month === month ? '' : 'font-medium'}`}>{monthLabel(x.month)}</th><td className={`pl-2 ${tone(x.income)}`}>{m(x.income)}</td><td className={`pl-2 ${tone(-x.expense)}`}>{m(x.expense)}</td></tr>)}</tbody>
            </table>
          </details>
        </section>
        </>
      )}
      <MonthRecap month={month} />
    </div>
  )
}

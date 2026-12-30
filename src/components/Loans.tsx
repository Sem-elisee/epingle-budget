import { HandCoins, Pencil, Plus, Trash2 } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { installment, loanDay, owing, paid, uid } from '../lib/budget'
import { addMonths, dayLabel, monthLabel, monthName, monthOf, shortDate, today, validDate } from '../lib/dates'
import { useErase } from '../lib/erase'
import { money, parseMoney, toInput, tone } from '../lib/format'
import { useStore } from '../lib/store'
import { sceneFor } from '../lib/tints'
import { record, withUndo } from '../lib/toast'
import type { Deposit, Loan } from '../lib/types'
import { LevelArt } from './Art'
import type { SheetState } from './forms'
import { DangerButton, Field, Gauge, goSettings, Segmented, Sheet } from './ui'

type Nav = { open: (s: SheetState) => void; close: () => void }

export const loanTint = (l: Pick<Loan, 'way'>) => (l.way === 'owe' ? 'marine' : 'pistache')
const share = (l: Loan) => (l.total ? Math.min(1, paid(l) / l.total) : 1)
/** L'image se colore à mesure que le crédit est remboursé. */
const LoanArt = ({ loan }: { loan: Loan }) => <LevelArt level={share(loan)} scene={sceneFor(loan.name) ?? 'banque'} tint={loanTint(loan)} />
const nth = (day: number) => (day === 1 ? '1er' : day)

export function LoanForm({ loan, close }: Nav & { loan?: Loan }) {
  const { currency, saveLoan } = useStore()
  const [way, setWay] = useState<Loan['way']>(loan?.way ?? 'owe')
  const [name, setName] = useState(loan?.name ?? '')
  const [total, setTotal] = useState(toInput(loan?.total ?? 0))
  const [monthly, setMonthly] = useState(toInput(loan?.monthly ?? 0))
  const [day, setDay] = useState(loan?.day ? String(loan.day) : '')
  const [deadline, setDeadline] = useState(loan?.deadline ?? '')
  const [counts, setCounts] = useState(!!loan?.moved)
  const [moved, setMoved] = useState(toInput(loan?.moved ?? 0))
  const [tried, setTried] = useState(false)
  const cents = parseMoney(total, currency)
  const each = monthly.trim() ? parseMoney(monthly, currency) : 0
  const back = loan ? paid(loan) : 0
  const start = loan?.start ?? today()
  // Vide : la même somme que le total.
  const given = !counts ? 0 : moved.trim() ? parseMoney(moved, currency) : cents
  const dayOk = !each || !day.trim() || /^([1-9]|[12]\d|3[01])$/.test(day.trim())
  const deadlineOk = !deadline || validDate(deadline)
  // Un total déjà dépassé (deux appareils en même temps) n'empêche pas de corriger le reste.
  const tooLow = !!cents && cents < back && cents !== loan?.total
  const dirty = name !== (loan?.name ?? '') || total !== toInput(loan?.total ?? 0) || monthly !== toInput(loan?.monthly ?? 0) || deadline !== (loan?.deadline ?? '') ||
    (!!loan && (way !== loan.way || day !== (loan.day ? String(loan.day) : '') || counts !== !!loan.moved || moved !== toInput(loan.moved ?? 0)))
  const owe = way === 'owe'
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!name.trim() || !cents || tooLow || each === null || (counts && !given) || !dayOk || !deadlineOk) return
    withUndo(() => saveLoan({
      id: loan?.id ?? uid(), payments: loan?.payments ?? [], start, done: loan?.done, way, name: name.trim(), total: cents, deadline: deadline || undefined,
      monthly: each || undefined, day: each && day.trim() ? Number(day) : undefined, moved: given || undefined,
    }), loan ? `${name.trim()} est à jour.` : `${name.trim()} est ajouté à tes crédits.`)
    close()
  }
  return (
    <Sheet title={loan ? 'Modifier le crédit' : 'Nouveau crédit'} onClose={close} dirty={dirty}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <Segmented label="Sens" value={way} options={[['owe', 'Je dois'], ['lent', 'On me doit']]} onChange={setWay} />
        <Field label={owe ? 'À qui, ou pour quoi ?' : 'Qui te doit cet argent ?'} error={tried && !name.trim() ? 'Donne un nom à ce crédit.' : undefined}>
          <input className="field" maxLength={50} placeholder={owe ? 'Banque, voiture, un ami…' : 'Un ami, un collègue…'} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={`Total à rembourser (${currency})`} hint={loan ? undefined : 'Intérêts compris. Si une partie est déjà remboursée, mets seulement ce qu’il reste.'}
          error={!tried ? undefined : !cents ? 'Saisis un montant supérieur à zéro.' : tooLow ? `${money(back, currency)} sont déjà remboursés : le total ne peut pas être plus bas.` : undefined}>
          <input className="field tnum" inputMode="decimal" autoComplete="off" value={total} onChange={(e) => setTotal(e.target.value)} />
        </Field>
        <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] items-start gap-3">
          <Field label={`Par mois (${currency})`} hint={owe ? 'Facultatif. Compté dans « À payer ce mois-ci ».' : 'Facultatif.'} error={tried && each === null ? 'Saisis un nombre, par exemple 150.' : undefined}>
            <input className="field tnum" inputMode="decimal" autoComplete="off" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
          </Field>
          <Field label="Jour du mois" error={tried && !dayOk ? 'Entre 1 et 31.' : undefined}>
            <input className="field tnum disabled:opacity-45" inputMode="numeric" autoComplete="off" placeholder="Fin" disabled={!monthly.trim()} value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
        </div>
        <Field label="Date limite" hint="Facultatif." error={tried && !deadlineOk ? 'Choisis une date entre 2000 et 2099.' : undefined}>
          <input type="date" className="field" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </Field>
        <div className="rounded-2xl bg-field p-4">
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={counts} onChange={(e) => setCounts(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-(--brand)" />
            <span><span className="block font-semibold">{owe ? 'Ajouter l’argent reçu à mon mois' : 'Retirer l’argent prêté de mon mois'}</span>
              <span className="block text-sm text-soft">{loan ? `En ${monthLabel(monthOf(start)).toLowerCase()}.` : owe ? 'Coche si tu viens de recevoir cet argent.' : 'Coche si tu viens de donner cet argent.'}</span></span>
          </label>
          {counts && (
            <div className="mt-3">
              <Field label={`${owe ? 'Montant reçu' : 'Montant prêté'} (${currency})`} hint="Laisse vide si c’est le total." error={tried && !given ? 'Saisis un montant supérieur à zéro.' : undefined}>
                <input className="field bg-page! tnum" inputMode="decimal" autoComplete="off" value={moved} onChange={(e) => setMoved(e.target.value)} />
              </Field>
            </div>
          )}
        </div>
        <div className="sheet-actions"><button className="btn btn-main w-full">{loan ? 'Enregistrer' : 'Ajouter ce crédit'}</button></div>
      </form>
    </Sheet>
  )
}

export function LoanView({ id, open, close }: Nav & { id: string }) {
  const { loans, currency, payLoan, removePayment, removeLoan, saveLoan } = useStore()
  const l = loans?.find((x) => x.id === id)
  const month = monthOf(today())
  const due = l ? installment(l, month) : 0
  // La mensualité attendue est déjà écrite : il n'y a plus qu'à confirmer.
  const [amount, setAmount] = useState(toInput(due))
  const [date, setDate] = useState(today())
  const [error, setError] = useState('')
  const [dateError, setDateError] = useState('')
  const erasable = useErase((s) => s.allowed)
  // Hors du mode suppression, un remboursement est définitif : il se confirme avant d'être noté.
  const [sure, setSure] = useState(false)
  const asked = useRef(0)
  if (!l) return null
  const owe = l.way === 'owe'
  const left = owing(l), back = paid(l)
  const m = (n: number) => money(n, currency)
  const months = l.deadline ? (Number(l.deadline.slice(0, 4)) - Number(month.slice(0, 4))) * 12 + Number(l.deadline.slice(5, 7)) - Number(month.slice(5, 7)) : 0
  const late = left > 0 && !!l.deadline && l.deadline < today()
  const end = l.monthly && left ? addMonths(month, Math.max(0, Math.ceil(left / l.monthly) - (due ? 1 : 0))) : ''
  const facts = [
    l.monthly && left > 0 && `${m(Math.min(l.monthly, left))} par mois, ${l.day ? `le ${nth(l.day)}` : 'avant la fin du mois'}. À ce rythme, c’est fini en ${monthLabel(end).toLowerCase()}.`,
    left > 0 && l.deadline && (late ? `La date limite du ${shortDate(l.deadline)} ${l.deadline.slice(0, 4)} est passée.`
      : `Date limite : ${shortDate(l.deadline)} ${l.deadline.slice(0, 4)}${!l.monthly && months > 0 ? `, soit ${money(Math.ceil(left / months), currency, { round: true })} par mois` : ''}.`),
  ].filter(Boolean)
  const add = (e: FormEvent) => {
    e.preventDefault()
    const cents = parseMoney(amount, currency)
    setError(!cents ? 'Saisis un montant supérieur à zéro.' : cents > left ? `Il ne reste que ${m(left)} : tu ne peux pas noter plus.` : '')
    setDateError(!validDate(date) ? 'Choisis une date.' : date > today() ? 'Choisis aujourd’hui ou un jour passé.' : '')
    if (!cents || cents > left || !validDate(date) || date > today()) return
    if (!erasable && !sure) { asked.current = performance.now(); setSure(true); return }
    // Un double-clic ne vaut pas confirmation.
    if (!erasable && performance.now() - asked.current < 500) return
    record(() => payLoan(id, cents, date), cents === left ? `${l.name} : tout est remboursé.` : `${m(cents)} ${owe ? 'remboursés' : 'reçus'} pour ${l.name}.`)
    close()
  }
  const kept = !erasable && l.payments.length > 0
  const drop = (p: Deposit) => withUndo(() => removePayment(id, p.id), 'Remboursement supprimé.')
  return (
    <Sheet title={l.name} onClose={close} art={<LoanArt loan={l} />}>
      <p className={`tnum font-display text-4xl leading-tight font-extrabold tracking-tight break-words ${tone(owe ? -left : left)}`}>{m(left)}</p>
      <p className="text-soft">{left ? (owe ? 'à rembourser' : 'qu’on te doit encore') : 'Tout est remboursé'}, sur <span className="tnum">{m(l.total)}</span></p>
      <Gauge level={share(l)} tint={loanTint(l)} label={`${Math.floor(share(l) * 100)} % remboursé`} detail={m(back)} />
      {l.done ? <p className="mt-4 text-soft">Retiré du tableau. Ses remboursements restent dans tes mois passés.</p>
        : facts.map((f) => <p key={String(f)} className={`mt-3 ${late && String(f).startsWith('La date') ? 'font-medium text-alert' : ''}`}>{f}</p>)}
      {!l.done && left > 0 && (
        <form noValidate className="mt-5 space-y-3" onSubmit={add}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={`${owe ? 'Je rembourse' : 'On me rembourse'} (${currency})`} hint={`${m(left)} au maximum.`} error={error || undefined}>
              <input className="field tnum" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => { setAmount(e.target.value); setError(''); setSure(false) }} />
            </Field>
            <Field label="Quel jour ?" error={dateError || undefined}>
              <input type="date" className="field" max={today()} value={date} onChange={(e) => { setDate(e.target.value); setDateError(''); setSure(false) }} />
            </Field>
          </div>
          <div className="sheet-actions"><p role="status" className="text-sm font-medium">{!erasable && sure && 'Vérifie le montant et le jour : une fois noté, ce remboursement ne pourra plus être supprimé.'}</p><button className="btn btn-main w-full">{!erasable && sure ? `Confirmer ${m(parseMoney(amount, currency) ?? 0)}` : 'Noter ce remboursement'}</button></div>
        </form>
      )}
      <h3 className="mt-6 font-bold">Remboursements</h3>
      {l.payments.length === 0 ? <p className="mt-1 text-soft">Aucun pour l’instant.</p> : (
        <ul className="mt-1 divide-y divide-line">
          {[...l.payments].sort((a, b) => b.date.localeCompare(a.date)).map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-1.5">
              <span className="min-w-0 flex-1 text-soft">{dayLabel(p.date)}{p.date.slice(0, 4) !== today().slice(0, 4) && ` ${p.date.slice(0, 4)}`}</span>
              <span className={`tnum font-semibold whitespace-nowrap ${owe ? 'text-loss' : 'text-gain'}`}>{money(owe ? -p.amount : p.amount, currency, { sign: true })}</span>
              {erasable && <DropButton label={`Supprimer le remboursement du ${shortDate(p.date)}`} onConfirm={() => drop(p)} />}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <button className="btn btn-quiet" onClick={() => open({ kind: 'loan', loan: l })}><Pencil size={17} />Modifier</button>
        {l.done && <button className="btn btn-quiet" onClick={() => { withUndo(() => saveLoan({ ...l, done: undefined }), `${l.name} est de retour.`); close() }}>Remettre au tableau</button>}
      </div>
      <div className="mt-5 border-t border-line pt-4">
        {l.payments.length > 0 || l.moved ? (
          <>
            <p className="text-sm text-soft">{l.done ? '' : 'Retirer garde les remboursements dans tes mois passés. '}{kept ? 'Un remboursement noté ne se supprime pas. Pour en corriger un, active le mode suppression dans Réglages.' : 'Tout effacer les enlève aussi : le reste de ces mois changera.'}</p>
            <div className="-ml-5 flex flex-wrap">
              {!l.done && <DangerButton onConfirm={() => { withUndo(() => removeLoan(id, false), `${l.name} est retiré du tableau.`); close() }}>Retirer du tableau</DangerButton>}
              {!kept && <DangerButton onConfirm={() => { withUndo(() => removeLoan(id, true), `${l.name} est effacé partout.`); close() }}>Tout effacer</DangerButton>}
              {kept && <button type="button" className="btn" onClick={() => { close(); goSettings('Remboursements') }}>Voir dans Réglages</button>}
            </div>
          </>
        ) : <div className="-ml-5"><DangerButton onConfirm={() => { withUndo(() => removeLoan(id, true), 'Crédit supprimé.'); close() }}>Supprimer ce crédit</DangerButton></div>}
      </div>
    </Sheet>
  )
}

function DropButton({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false)
  return armed
    ? <button type="button" className="btn btn-danger bg-field px-3! text-sm" autoFocus onBlur={() => setArmed(false)} onClick={(e) => { if (e.detail < 2) onConfirm() }}>Supprimer ?</button>
    : <button type="button" className="icon-btn -mr-2 text-soft" aria-label={label} onClick={() => setArmed(true)}><Trash2 size={18} /></button>
}

/** Sur le tableau : ce que je dois, ce qu'on me doit, et l'avancement de chaque crédit. */
export function LoanSection({ open }: { open: (s: SheetState) => void }) {
  const { loans, currency } = useStore()
  const [all, setAll] = useState(false)
  // Les crédits terminés passent en dernier ; sinon, la prochaine échéance d'abord.
  const month = monthOf(today())
  const rank = (l: Loan) => (!owing(l) ? 'z' : installment(l, month) ? `a${loanDay(l, month)}` : `b${l.deadline ?? '9'}`)
  const list = (loans ?? []).filter((l) => !l.done).sort((a, b) => rank(a).localeCompare(rank(b)))
  const m = (n: number) => money(n, currency, { round: n >= 100000 })
  const totals = (['owe', 'lent'] as const).map((way) => [way, list.filter((l) => l.way === way).reduce((n, l) => n + owing(l), 0)] as const).filter(([, n]) => n > 0)
  if (!list.length) return (
    <button className="mb-6 flex w-full items-center gap-3 rounded-3xl bg-field p-3 pr-4 text-left" onClick={() => open({ kind: 'loan' })}>
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-page"><HandCoins size={22} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1 leading-snug"><span className="block font-bold">Suivre un crédit</span><span className="block text-sm text-soft">Ce que tu dois, ce qu’on te doit, et les remboursements</span></span>
      <Plus size={20} className="shrink-0 text-soft" aria-hidden="true" />
    </button>
  )
  return (
    <section aria-labelledby="credits" className="mb-7">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-5 px-1">
        <h2 id="credits" className="font-bold lg:text-lg">Crédits</h2>
        <button className="btn order-1 -mr-4 px-4 text-sm sm:order-2" onClick={() => open({ kind: 'loan' })}><Plus size={17} />Ajouter un crédit</button>
        {totals.length > 0 && <p className="tnum order-2 flex w-full flex-wrap gap-x-5 text-sm text-soft sm:order-1 sm:w-auto sm:flex-1">
          {totals.map(([way, n]) => <span key={way}>{way === 'owe' ? 'Je dois' : 'On me doit'} <strong className={way === 'owe' ? 'text-loss' : 'text-gain'}>{m(n)}</strong></span>)}
        </p>}
      </div>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-3">
        {(all ? list : list.slice(0, 3)).map((l) => {
          const left = owing(l), due = installment(l, month)
          return (
            <li key={l.id}>
              <button className="flex w-full items-center gap-3 rounded-2xl bg-field p-2 pr-3 text-left" onClick={() => open({ kind: 'loanView', id: l.id })}>
                <span className="relative size-14 shrink-0 overflow-hidden rounded-xl"><LoanArt loan={l} /></span>
                <span className="min-w-0 flex-1 leading-snug">
                  <span className="flex items-baseline justify-between gap-3"><span className="line-clamp-2 font-semibold break-words">{l.name}</span>
                    <span className={`tnum shrink-0 font-semibold ${tone(l.way === 'owe' ? -left : left)}`}>{left ? m(left) : 'Remboursé'}</span></span>
                  <span aria-hidden="true" className="my-1.5 block h-1.5 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-in" style={{ width: `${share(l) * 100}%` }} /></span>
                  <span className="tnum block truncate text-sm text-soft">{!left ? `${m(l.total)} en tout`
                    : due ? `${m(due)} ${l.day ? `le ${shortDate(loanDay(l, month))}` : `avant fin ${monthName(month)}`}`
                    : l.deadline ? (l.deadline < today() ? <span className="font-semibold text-alert">En retard depuis le {shortDate(l.deadline)}</span> : `Avant le ${shortDate(l.deadline)} ${l.deadline.slice(0, 4)}`)
                    : `${Math.floor(share(l) * 100)} % remboursé`}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {list.length > 3 && !all && <button className="btn -ml-4 text-sm underline underline-offset-4" onClick={() => setAll(true)}>{list.length > 4 ? `Voir les ${list.length - 3} autres` : 'Voir l’autre'}</button>}
    </section>
  )
}

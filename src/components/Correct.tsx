import { Scale } from 'lucide-react'
import { useState } from 'react'
import { correct, inHand } from '../lib/budget'
import { shortDate, today } from '../lib/dates'
import { money, parseMoney, tone } from '../lib/format'
import { useStore } from '../lib/store'
import { withUndo } from '../lib/toast'
import { Field, Sheet } from './ui'

/** Recale le calcul sur l'argent réel, sans inventer de dépense ni de revenu. */
export function CorrectButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="btn bg-ink text-sm text-page" onClick={() => setOpen(true)}><Scale size={18} />Corriger mon reste</button>
      {open && <CorrectSheet onClose={() => setOpen(false)} />}
    </>
  )
}

function CorrectSheet({ onClose }: { onClose: () => void }) {
  const data = useStore()
  const { currency, fixes = [], patch } = data
  const [amount, setAmount] = useState('')
  const [tried, setTried] = useState(false)
  const m = (n: number) => money(n, currency)
  const counted = inHand(data, today())
  const real = parseMoney(amount, currency)
  const gap = real === null ? 0 : real - counted
  return (
    <Sheet title="Corriger mon reste" onClose={onClose} dirty={!!amount}>
      <p>D’après ce que tu as noté, tu as <strong className="tnum whitespace-nowrap">{m(counted)}</strong> aujourd’hui.</p>
      <form noValidate className="mt-5 space-y-4" onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (real === null) return
        if (gap) withUndo(() => patch({ fixes: correct(useStore.getState(), real, today()) }), `C’est corrigé : ${money(gap, currency, { sign: true })}.`)
        onClose()
      }}>
        <Field label={`Combien as-tu vraiment ? (${currency})`} hint="Compte tout : poche, banque, mobile money. Sans l’argent mis de côté pour tes envies." error={tried && real === null ? 'Saisis un montant, ou 0.' : undefined}>
          <input data-autofocus className="field tnum" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <p role="status" className="tnum min-h-6">{real === null ? '' : gap ? <>Budget va {gap > 0 ? 'ajouter' : 'retirer'} <strong className={tone(gap)}>{m(Math.abs(gap))}</strong>.</> : 'C’est juste, rien à corriger.'}</p>
        <div className="sheet-actions"><button className="btn btn-main w-full">{real !== null && !gap ? 'Fermer' : 'Corriger'}</button></div>
      </form>
      {fixes.length > 0 && (
        <section aria-labelledby="fixes" className="mt-5 border-t border-line pt-4">
          <h3 id="fixes" className="font-bold">Tes corrections</h3>
          <ul className="mt-1 divide-y divide-line">
            {[...fixes].sort((a, b) => b.date.localeCompare(a.date)).map((f) => (
              <li key={f.id} className="tnum flex items-center justify-between gap-3 py-1">
                <span>{shortDate(f.date)} {f.date.slice(0, 4)}</span><strong className={`ml-auto ${tone(f.amount)}`}>{money(f.amount, currency, { sign: true })}</strong>
                <button type="button" className="btn px-3 text-sm underline underline-offset-4" onClick={() => withUndo(() => patch({ fixes: fixes.filter((x) => x.id !== f.id) }), 'Correction retirée.')}>Retirer</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Sheet>
  )
}

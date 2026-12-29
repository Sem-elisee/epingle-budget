import { Check, ImagePlus, Pencil, Pin, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { habits, saved, spentByCategory, uid } from '../lib/budget'
import { addMonths, dayInMonth, dayLabel, daysAgo, monthLabel, monthOf, today, validDate } from '../lib/dates'
import { money, parseMoney, toInput } from '../lib/format'
import { shrinkPhoto } from '../lib/files'
import { useStore } from '../lib/store'
import { withUndo } from '../lib/toast'
import type { Category, Goal, Recurring, Tx, TxType } from '../lib/types'
import { sceneFor } from '../lib/tints'
import { Art, LevelArt } from './Art'
import { DangerButton, Field, Gauge, LookPicker, Segmented, Sheet } from './ui'

export type SheetState =
  | { kind: 'tx'; tx?: Tx; categoryId?: string; date?: string }
  | { kind: 'category'; category?: Category }
  | { kind: 'envelope'; id: string; month: string }
  | { kind: 'goal'; goal?: Goal }
  | { kind: 'goalView'; id: string }
  | null

type Nav = { open: (s: SheetState) => void; close: () => void }

export function Sheets({ sheet, ...nav }: Nav & { sheet: SheetState }) {
  if (!sheet) return null
  switch (sheet.kind) {
    case 'tx': return <TxForm key={sheet.tx?.id ?? 'new'} {...nav} tx={sheet.tx} categoryId={sheet.categoryId} initialDate={sheet.date} />
    case 'category': return <CategoryForm {...nav} category={sheet.category} />
    case 'envelope': return <Envelope {...nav} id={sheet.id} month={sheet.month} />
    case 'goal': return <GoalForm {...nav} goal={sheet.goal} />
    case 'goalView': return <GoalView {...nav} id={sheet.id} />
  }
}

function TxForm({ tx, categoryId, initialDate, close }: Nav & { tx?: Tx; categoryId?: string; initialDate?: string }) {
  const { txs, categories, recurring, currency, saveTx, removeTx, addRecurring } = useStore()
  const [type, setType] = useState<TxType>(tx?.type ?? categories.find((c) => c.id === categoryId)?.type ?? 'expense')
  const [amount, setAmount] = useState(tx ? toInput(tx.amount) : '')
  const [cat, setCat] = useState(tx?.categoryId ?? categoryId ?? '')
  const [date, setDate] = useState(tx?.date ?? initialDate ?? today())
  const [otherDay, setOtherDay] = useState(date !== today() && date !== daysAgo(1))
  const [note, setNote] = useState(tx?.note ?? '')
  const [repeat, setRepeat] = useState(false)
  const [tried, setTried] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const list = categories.filter((c) => c.type === type)
  const picked = list.some((c) => c.id === cat)
  const cents = parseMoney(amount, currency)
  const dirty = tx
    ? amount !== toInput(tx.amount) || cat !== tx.categoryId || date !== tx.date || note !== tx.note || type !== tx.type
    : amount !== '' || note !== ''
  const usual = useMemo(() => (tx ? [] : habits(txs.filter((t) => t.type === type && (!categoryId || t.categoryId === categoryId)), daysAgo(90))), [tx, txs, type, categoryId])
  const notes = useMemo(() => [...new Set(txs.filter((t) => t.type === type && t.note).map((t) => t.note))].slice(-60), [txs, type])
  // « Autre jour » : le champ qui apparaît ne reste pas caché sous le bouton.
  useEffect(() => { if (otherDay) form.current?.querySelector('input[type=date]')?.scrollIntoView({ block: 'nearest' }) }, [otherDay])
  const changeNote = (value: string) => {
    setNote(value)
    // Une note déjà connue range l'opération au même endroit que la dernière fois.
    const known = !picked && value && txs.findLast((t) => t.type === type && t.note.toLowerCase() === value.trim().toLowerCase())
    if (known) setCat(known.categoryId)
  }

  // Aperçu : l'image du budget se délave pendant la saisie, avant même d'ajouter.
  const chosen = picked ? list.find((c) => c.id === cat) : undefined
  const month = monthOf(validDate(date) ? date : today())
  const before = !chosen ? 0 : (spentByCategory(txs, month)[cat] ?? 0) - (tx?.type === 'expense' && tx.categoryId === cat && monthOf(tx.date) === month ? tx.amount : 0)
  const rest = chosen ? chosen.budget - before - (cents ?? 0) : 0
  const preview = !chosen ? (type === 'expense' ? 'Choisis un budget pour voir ce qu’il restera.' : 'Choisis d’où vient cet argent.')
    : type === 'income' ? `S’ajoute à tes revenus de ${monthLabel(month).toLowerCase()}.`
    : !chosen.budget ? `Aucun plafond pour ${chosen.name}.`
    : rest < 0 ? `${chosen.name} ${cents ? 'sera' : 'est'} dépassé de ${money(-rest, currency)}.`
    : `Il ${cents ? 'restera' : 'reste'} ${money(rest, currency)} pour ${chosen.name}.`

  // Premier mois ajouté tout seul, une fois la première opération enregistrée.
  const nextMonth = date > today() ? monthOf(date) : addMonths(monthOf(date), 1)
  const day = Number(date.slice(8))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!cents || !picked || !validDate(date)) {
      // Va au premier oubli : il peut être plus haut, ou sous le clavier.
      const at = form.current!.querySelector<HTMLElement>(!cents ? '.panels-amount input' : !picked ? '.panels-cats' : 'input[type=date]')!
      at.scrollIntoView({ block: 'nearest' })
      if (at instanceof HTMLInputElement) at.focus()
      return
    }
    const base = { type, amount: cents, categoryId: cat, note: note.trim() }
    withUndo(() => {
      if (repeat && !tx) {
        // La première opération garde sa date exacte, la suite part du mois suivant.
        addRecurring({ ...base, day }, nextMonth)
        if (date <= today()) saveTx({ ...base, id: uid(), date })
      } else saveTx({ ...tx, ...base, id: tx?.id ?? uid(), date })
    }, () => {
      const done = `${money(cents, currency)} ${tx ? 'enregistrés' : 'ajoutés'}`
      const c = categories.find((x) => x.id === cat)!
      if (type === 'income' || !c.budget || monthOf(date) !== monthOf(today())) return `${done} dans ${c.name}.`
      const left = c.budget - (spentByCategory(useStore.getState().txs, monthOf(date))[cat] ?? 0)
      return left < 0 ? `${done}. ${c.name} est dépassé de ${money(-left, currency)}.` : `${done}. Il reste ${money(left, currency)} pour ${c.name}.`
    })
    close()
  }

  return (
    <Sheet title={tx ? 'Modifier l’opération' : 'Nouvelle opération'} onClose={close} dirty={dirty} split tint={chosen?.tint}>
      <form ref={form} onSubmit={submit} noValidate>
        <div className="panels-stage">
        <Segmented label="Type" value={type} options={[['expense', 'Dépense'], ['income', 'Revenu']]} onChange={setType} />
        <div className="panels-amount" style={{ '--n': Math.max(1, amount.length) } as CSSProperties}>
          <Field label={`Montant (${currency})`} error={tried && !cents ? 'Saisis un montant supérieur à zéro, par exemple 12,50.' : undefined}>
            <input data-autofocus={tx ? undefined : ''} inputMode="decimal" autoComplete="off" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} className="tnum font-display font-extrabold" />
          </Field>
          <p className="panels-preview tnum mt-2 min-h-10 text-sm leading-5 font-medium break-words">{preview}</p>
        </div>
        {chosen
          ? <div className="panels-pin"><LevelArt level={type === 'expense' && chosen.budget ? rest / chosen.budget : 1} scene={chosen.scene} tint={chosen.tint} /></div>
          : <div aria-hidden="true" className="panels-pin panels-pin-empty"><Pin size={28} /></div>}
        </div>
        <div className="panels-fields space-y-5">
        {usual.length > 0 && !amount && (
          <div>
            <p className="panels-first mb-1.5 text-sm font-semibold">Comme d’habitude</p>
            <div className="-mx-6 flex gap-2 overflow-x-auto px-6 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
              {usual.map((t) => (
                <button key={t.id} type="button" className="min-h-11 shrink-0 rounded-full bg-field px-4 text-sm font-medium"
                  onClick={() => { setAmount(toInput(t.amount)); setCat(t.categoryId); setNote(t.note) }}>
                  {t.note} <span className={`tnum ${t.type === 'income' ? 'text-gain' : 'text-loss'}`}>{money(t.amount, currency)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="panels-cats">
          <p className={`mb-2 text-sm font-semibold ${usual.length > 0 && !amount ? '' : 'panels-first'}`}>{type === 'expense' ? 'Budget' : 'Provenance'}</p>
          {tried && !picked && <p role="alert" className="mb-2 text-sm font-medium text-alert">Choisis où ranger cette opération.</p>}
          <div role="group" aria-label="Catégorie" className="grid grid-cols-4 gap-x-2.5 gap-y-3 min-[360px]:grid-cols-5"
            // Le montant garde le clavier : la feuille ne bouge pas sous le doigt.
            onMouseDown={(e) => { if (document.activeElement instanceof HTMLInputElement) e.preventDefault() }}>
            {list.map((c) => (
              <button key={c.id} type="button" aria-pressed={c.id === cat} onClick={() => setCat(c.id)} className="self-start text-center">
                <span className={`relative block aspect-square overflow-hidden rounded-2xl ${c.id === cat ? 'ring-3 ring-ink ring-offset-2 ring-offset-raised' : ''}`}><Art scene={c.scene} tint={c.tint} />
                  {c.id === cat && <span className="absolute right-1.5 bottom-1.5 grid size-6 place-items-center rounded-full bg-ink text-page"><Check size={15} strokeWidth={3} /></span>}
                </span>
                <span className={`-mx-1.5 mt-1.5 line-clamp-2 text-xs max-sm:text-[.7rem] leading-4 break-words ${c.id === cat ? 'font-bold' : 'font-medium text-soft'}`}>{c.name}</span>
              </button>
            ))}
          </div>
        </div>
        <Field label="Note"><input className="field" maxLength={120} placeholder="Facultatif" list="notes" autoComplete="off" value={note} onChange={(e) => changeNote(e.target.value)} /></Field>
        <datalist id="notes">{notes.map((n) => <option key={n} value={n} />)}</datalist>
        <div className="space-y-2">
          <p className="text-sm font-semibold">Date</p>
          <Segmented label="Date" value={otherDay ? 'other' : date === today() ? 'today' : 'yesterday'} options={[['today', 'Aujourd’hui'], ['yesterday', 'Hier'], ['other', 'Autre jour']]}
            onChange={(v) => { setOtherDay(v === 'other'); if (v !== 'other') setDate(v === 'today' ? today() : daysAgo(1)) }} />
          {otherDay && (
            <Field label="Jour de l’opération" error={tried && !validDate(date) ? 'Choisis une date entre 2000 et 2099.' : undefined}>
              <input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          )}
        </div>
        {!tx && (
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} className="size-5 accent-(--brand)" />
            <span><span className="font-semibold">Répéter chaque mois</span><span className="block text-sm text-soft">Loyer, salaire, abonnement : l’opération s’ajoute seule.</span>
              {repeat && validDate(date) && <span className="mt-1 block text-sm font-medium">Ensuite le {day === 1 ? '1er' : day} de chaque mois, à partir de {monthLabel(nextMonth).toLowerCase()}. Tu peux l’arrêter dans Réglages.</span>}</span>
          </label>
        )}
        {tx?.recurringId && recurring.some((r) => r.id === tx.recurringId) && <p className="text-sm text-soft">Ajoutée par une répétition. Tu ne changes que celle-ci ; les prochaines se règlent dans Réglages.</p>}
        <div className="sheet-actions flex flex-wrap items-center gap-2">
          <button className="btn btn-main flex-1">{tx ? 'Enregistrer' : cents ? `Ajouter ${money(cents, currency)}` : 'Ajouter'}</button>
          {tx && <button type="button" className="btn btn-danger" onClick={() => { withUndo(() => removeTx(tx.id), 'Opération supprimée.'); close() }}>Supprimer</button>}
        </div>
        </div>
      </form>
    </Sheet>
  )
}

function CategoryForm({ category, close }: Nav & { category?: Category }) {
  const { currency, saveCategory, removeCategory } = useStore()
  const [name, setName] = useState(category?.name ?? '')
  const [budget, setBudget] = useState(toInput(category?.budget ?? 0))
  const [chosen, setScene] = useState(category?.scene)
  // Nouveau budget : l'image suit le nom tant que la personne n'en a pas choisi une.
  const scene = chosen ?? sceneFor(name) ?? 'autre'
  const [tint, setTint] = useState(category?.tint ?? 'lilas')
  const [tried, setTried] = useState(false)
  const cents = budget.trim() ? parseMoney(budget, currency) : 0
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!name.trim() || cents === null) return
    withUndo(() => saveCategory({ id: category?.id ?? uid(), type: category?.type ?? 'expense', name: name.trim(), budget: cents, scene, tint }), category ? `${name.trim()} est à jour.` : `Budget ${name.trim()} créé.`)
    close()
  }
  return (
    <Sheet title={category ? 'Modifier le budget' : 'Nouveau budget'} onClose={close} dirty={name !== (category?.name ?? '') || budget !== toInput(category?.budget ?? 0) || (!!category && (scene !== category.scene || tint !== category.tint))} art={<Art scene={scene} tint={tint} />}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <Field label="Nom" error={tried && !name.trim() ? 'Donne un nom à ce budget.' : undefined}>
          <input className="field" data-autofocus={category ? undefined : ''} maxLength={40} placeholder="Épargne, église, sport…" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={`Plafond par mois (${currency})`} hint="Laisse vide pour suivre sans plafond." error={tried && cents === null ? 'Saisis un nombre, par exemple 150.' : undefined}>
          <input className="field tnum" inputMode="decimal" autoComplete="off" value={budget} onChange={(e) => setBudget(e.target.value)} />
        </Field>
        <LookPicker scene={scene} tint={tint} onScene={setScene} onTint={setTint} />
        <div className="sheet-actions flex flex-wrap gap-2">
          <button className="btn btn-main flex-1">{category ? 'Enregistrer' : 'Créer le budget'}</button>
          {category && category.id !== 'autre' && <DangerButton onConfirm={() => { withUndo(() => removeCategory(category.id), `Budget ${category.name} supprimé.`); close() }}>Supprimer</DangerButton>}
        </div>
        {category && category.id !== 'autre' && <p className="text-sm text-soft">En cas de suppression, ses opérations passent dans « Divers ».</p>}
      </form>
    </Sheet>
  )
}

function Envelope({ id, month, open, close }: Nav & { id: string; month: string }) {
  const { categories, txs, currency } = useStore()
  const c = categories.find((x) => x.id === id)
  if (!c) return null
  const spent = spentByCategory(txs, month)[id] ?? 0
  const left = c.budget - spent
  const when = monthLabel(month).toLowerCase()
  const list = txs.filter((t) => t.categoryId === id && monthOf(t.date) === month).sort((a, b) => b.date.localeCompare(a.date))
  return (
    <Sheet title={c.name} onClose={close} art={<LevelArt level={c.budget ? 1 - spent / c.budget : 1} scene={c.scene} tint={c.tint} />}>
      <p className={`tnum font-display text-4xl leading-tight font-extrabold tracking-tight break-words ${c.budget ? (left < 0 ? 'text-alert' : '') : spent ? 'text-loss' : ''}`}>{money(c.budget ? Math.abs(left) : spent, currency)}</p>
      <p className="text-soft">{!c.budget ? `dépensés en ${when}, sans plafond` : left < 0 ? `de dépassement en ${when}` : `restants en ${when}`}</p>
      {c.budget > 0 && <Gauge level={left / c.budget} tint={c.tint} label={left < 0 ? 'Plafond dépassé' : `Reste ${Math.round((left / c.budget) * 100)} %`} detail={`${money(spent, currency)} sur ${money(c.budget, currency)}`} />}
      <div className="mt-5 flex flex-wrap gap-2">
        <button className="btn btn-main flex-1 px-4! whitespace-nowrap" onClick={() => open({ kind: 'tx', categoryId: id, date: month === monthOf(today()) ? undefined : dayInMonth(month, 31) })}><Plus size={18} />Ajouter une dépense</button>
        <button className="btn btn-quiet px-4! max-sm:grow" onClick={() => open({ kind: 'category', category: c })}><Pencil size={17} />Modifier</button>
      </div>
      {list.length === 0 ? <p className="mt-6 text-soft">Aucune dépense ce mois-ci.</p> : (
        <ul className="mt-4 divide-y divide-line">
          {list.map((t) => (
            <li key={t.id}>
              <button className="-mx-3 flex w-[calc(100%+1.5rem)] items-center justify-between gap-4 rounded-xl px-3 py-3 text-left hover:bg-field" onClick={() => open({ kind: 'tx', tx: t })}>
                <span className="min-w-0"><span className="block truncate font-medium">{t.note || c.name}</span><span className="text-sm text-soft">{dayLabel(t.date)}</span></span>
                <span className="tnum shrink-0 font-semibold text-loss">{money(-t.amount, currency, { sign: true })}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}

function GoalForm({ goal, close }: Nav & { goal?: Goal }) {
  const { currency, saveGoal } = useStore()
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(toInput(goal?.target ?? 0))
  const [deadline, setDeadline] = useState(goal?.deadline ?? '')
  const [chosen, setScene] = useState(goal?.scene)
  const scene = chosen ?? sceneFor(name) ?? 'voyage'
  const [tint, setTint] = useState(goal?.tint ?? 'ciel')
  const [photo, setPhoto] = useState(goal?.photo)
  const [photoError, setPhotoError] = useState(false)
  const [tried, setTried] = useState(false)
  const cents = parseMoney(target, currency)
  const deadlineOk = !deadline || validDate(deadline)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!name.trim() || !cents || !deadlineOk) return
    withUndo(() => saveGoal({ id: goal?.id ?? uid(), deposits: goal?.deposits ?? [], name: name.trim(), target: cents, scene, tint, photo, deadline: deadline || undefined }), goal ? `${name.trim()} est à jour.` : `${name.trim()} est épinglé au tableau.`)
    close()
  }
  return (
    <Sheet title={goal ? 'Modifier l’envie' : 'Nouvelle envie'} onClose={close} dirty={name !== (goal?.name ?? '') || target !== toInput(goal?.target ?? 0) || photo !== goal?.photo || deadline !== (goal?.deadline ?? '') || (!!goal && (scene !== goal.scene || tint !== goal.tint))} art={<Art scene={scene} tint={tint} photo={photo} />}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <label className="btn btn-quiet cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-brand">
            <ImagePlus size={18} />{photo ? 'Changer la photo' : 'Mettre ma photo'}
            <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              try { setPhoto(await shrinkPhoto(file)); setPhotoError(false) } catch { setPhotoError(true) }
            }} />
          </label>
          {photo && <button type="button" className="btn btn-danger" onClick={() => setPhoto(undefined)}>Retirer la photo</button>}
        </div>
        {photoError && <p role="alert" className="text-sm font-medium text-alert">Cette image ne s’ouvre pas. Essaie un fichier JPEG ou PNG.</p>}
        <Field label="Qu’est-ce qui te fait envie ?" error={tried && !name.trim() ? 'Donne un nom à cette envie.' : undefined}>
          <input className="field" maxLength={50} placeholder="Un voyage, un ordinateur, un canapé…" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={`Prix à atteindre (${currency})`} error={tried && !cents ? 'Saisis un montant supérieur à zéro.' : undefined}>
          <input className="field tnum" inputMode="decimal" autoComplete="off" value={target} onChange={(e) => setTarget(e.target.value)} />
        </Field>
        <Field label="Pour quand ?" hint="Facultatif. Sert à calculer combien mettre de côté par mois." error={tried && !deadlineOk ? 'Choisis une date entre 2000 et 2099.' : undefined}>
          <input type="date" className="field" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </Field>
        {!photo && <LookPicker scene={scene} tint={tint} onScene={setScene} onTint={setTint} />}
        <div className="sheet-actions"><button className="btn btn-main w-full">{goal ? 'Enregistrer' : 'Épingler cette envie'}</button></div>
      </form>
    </Sheet>
  )
}

function GoalView({ id, open, close }: Nav & { id: string }) {
  const { goals, currency, deposit, removeGoal } = useStore()
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const g = goals.find((x) => x.id === id)
  if (!g) return null
  const have = saved(g)
  const missing = Math.max(0, g.target - have)
  const now = monthOf(today())
  let months = 0
  if (g.deadline) { const [y, m] = g.deadline.split('-').map(Number), [cy, cm] = now.split('-').map(Number); months = (y - cy) * 12 + m - cm }
  const move = (sign: 1 | -1) => {
    const cents = parseMoney(amount, currency)
    if (!cents) return setError('Saisis un montant supérieur à zéro.')
    if (sign < 0 && cents > have) return setError(`Tu ne peux pas reprendre plus que ${money(have, currency)}.`)
    withUndo(() => deposit(id, cents * sign), sign > 0 ? `${money(cents, currency)} mis de côté pour ${g.name}.` : `${money(cents, currency)} repris.`)
    close()
  }
  return (
    <Sheet title={g.name} onClose={close} art={<LevelArt level={have / g.target} scene={g.scene} tint={g.tint} photo={g.photo} />}>
      <p className="tnum font-display text-4xl leading-tight font-extrabold tracking-tight break-words">{money(have, currency)}</p>
      <p className="text-soft">de côté sur <span className="tnum">{money(g.target, currency)}</span></p>
      <Gauge level={have / g.target} tint={g.tint} label={`${Math.floor((have / g.target) * 100)} %`} detail={missing ? `Encore ${money(missing, currency)}` : 'Complet'} />
      <p className="mt-4">
        {missing === 0 ? 'Objectif atteint, fais-toi plaisir.' : months > 0
          ? `Mets ${money(Math.ceil(missing / months), currency, { round: true })} de côté par mois pour y arriver en ${monthLabel(monthOf(g.deadline!)).toLowerCase()}.`
          : `Il manque ${money(missing, currency)}.`}
      </p>
      <form noValidate className="mt-5 space-y-3" onSubmit={(e) => { e.preventDefault(); move(1) }}>
        <Field label={`Montant (${currency})`} error={error || undefined}>
          <input className="field tnum" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <div className="sheet-actions flex flex-wrap gap-2">
          <button className="btn btn-main flex-1">Mettre de côté</button>
          <button type="button" className="btn btn-quiet" disabled={have <= 0} onClick={() => move(-1)}>Reprendre</button>
        </div>
      </form>
      <div className="mt-5 flex flex-wrap justify-between gap-2">
        <button className="btn btn-quiet" onClick={() => open({ kind: 'goal', goal: g })}><Pencil size={17} />Modifier</button>
        {have <= 0 && <DangerButton onConfirm={() => { withUndo(() => removeGoal(id, false), 'Envie supprimée.'); close() }}>Supprimer l’envie</DangerButton>}
      </div>
      {have > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <p className="text-sm text-soft">Retirer cette envie du tableau : l’argent est-il dépensé, ou revient-il dans ton budget du mois ?</p>
          <div className="-ml-5 flex flex-wrap">
            <DangerButton onConfirm={() => { withUndo(() => removeGoal(id, false), `${g.name} : c’est acheté.`); close() }}>C’est acheté</DangerButton>
            <DangerButton onConfirm={() => { withUndo(() => removeGoal(id, true), `${money(have, currency)} de retour dans ton budget.`); close() }}>Récupérer l’argent</DangerButton>
          </div>
        </div>
      )}
    </Sheet>
  )
}

function RecurringForm({ item, close }: { item: Recurring; close: () => void }) {
  const { currency, saveRecurring } = useStore()
  const [note, setNote] = useState(item.note)
  const [amount, setAmount] = useState(toInput(item.amount))
  const [day, setDay] = useState(String(item.day))
  const [tried, setTried] = useState(false)
  const cents = parseMoney(amount, currency)
  const dayOk = /^([1-9]|[12]\d|3[01])$/.test(day.trim())
  return (
    <Sheet title="Modifier la répétition" onClose={close} dirty={note !== item.note || amount !== toInput(item.amount) || day !== String(item.day)}>
      <form noValidate className="space-y-5" onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (!cents || !dayOk) return
        withUndo(() => saveRecurring({ ...item, note: note.trim(), amount: cents, day: Number(day) }), 'Répétition mise à jour.')
        close()
      }}>
        <Field label={`Montant (${currency})`} hint="Vaut pour les prochaines fois. Les opérations déjà passées ne changent pas." error={tried && !cents ? 'Saisis un montant supérieur à zéro.' : undefined}>
          <input className="field tnum" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Jour du mois" error={tried && !dayOk ? 'Entre 1 et 31.' : undefined}><input className="field tnum" inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value)} /></Field>
        <Field label="Note"><input className="field" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="sheet-actions"><button className="btn btn-main w-full">Enregistrer</button></div>
      </form>
    </Sheet>
  )
}

export function RecurringList() {
  const [editing, setEditing] = useState<Recurring | null>(null)
  const { recurring, categories, currency, removeRecurring } = useStore()
  if (!recurring.length) return <p className="text-soft">Aucune pour l’instant. Coche « Répéter chaque mois » en ajoutant une opération.</p>
  return (
    <>
    <ul className="divide-y divide-line">
      {[...recurring].sort((a, b) => a.day - b.day).map((r) => {
        const c = categories.find((x) => x.id === r.categoryId)
        const name = r.note || c?.name || 'Opération'
        return (
          <li key={r.id} className="flex items-center gap-1 py-2">
            <button className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setEditing(r)}>
            <span className="relative size-11 shrink-0 overflow-hidden rounded-xl">{c && <Art scene={c.scene} tint={c.tint} />}</span>
            <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 sm:grid sm:grid-cols-[minmax(0,1fr)_auto]">
            <span className="min-w-0 basis-full truncate font-medium">{name}</span><span className="text-sm text-soft">Le {r.day === 1 ? '1er' : r.day} du mois</span>
            <span className={`tnum font-semibold whitespace-nowrap sm:col-start-2 sm:row-span-2 sm:row-start-1 ${r.type === 'income' ? 'text-gain' : 'text-loss'}`}>{money(r.type === 'income' ? r.amount : -r.amount, currency, { sign: true })}</span>
            </span>
            <Pencil size={16} className="shrink-0 text-soft" aria-label="Modifier" />
            </button>
            <StopButton name={name} onConfirm={() => withUndo(() => removeRecurring(r.id), `${name} ne se répétera plus.`)} />
          </li>
        )
      })}
    </ul>
    {editing && <RecurringForm item={editing} close={() => setEditing(null)} />}
    </>
  )
}

function StopButton({ name, onConfirm }: { name: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false)
  return armed
    ? <button className="btn btn-danger bg-field text-sm" autoFocus onBlur={() => setArmed(false)} onClick={onConfirm}>Arrêter ?</button>
    : <button className="icon-btn text-soft" aria-label={`Arrêter ${name}`} onClick={() => setArmed(true)}><Trash2 size={18} /></button>
}

import { Delete } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { checkPin, clearPin, setPin, unlock, useLock, waiting } from '../lib/lock'
import { useStore } from '../lib/store'
import { useSync } from '../lib/sync'
import { LockArt } from './LockArt'
import { wipe } from './Sync'
import { Avatar, Sheet } from './ui'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back']
const openDialogs = () => [...document.querySelectorAll('dialog[open]')]

/** Pavé à 4 chiffres, au doigt ou au clavier. `onPin` renvoie un message en cas de refus. */
function Pad({ label, onPin, disabled = false }: { label: string; onPin: (pin: string) => Promise<string | void>; disabled?: boolean }) {
  const [count, setCount] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  // Dans des refs : deux touches peuvent arriver avant le rendu suivant.
  const pin = useRef('')
  const checking = useRef(false)

  const show = (next: string) => { pin.current = next; setCount(next.length) }
  const press = async (k: string) => {
    if (checking.current || disabled) return
    if (k === 'back') return show(pin.current.slice(0, -1))
    show(pin.current + k)
    setError('')
    if (pin.current.length < 4) return
    checking.current = true
    setBusy(true)
    let message: string | void
    try { message = await onPin(pin.current) } catch { message = 'Le stockage n’a pas répondu. Réessaie.' }
    checking.current = false
    setBusy(false)
    show('')
    setError(message ?? '')
  }

  const latest = useRef(press)
  useLayoutEffect(() => { latest.current = press })
  useLayoutEffect(() => {
    // Les fenêtres déjà ouvertes sont dessous ; celles qui s'ouvrent ensuite passent devant.
    const below = new Set(openDialogs())
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')) return
      if (openDialogs().some((d) => !below.has(d) && !d.contains(box.current))) return
      // Sur un clavier AZERTY, la rangée du haut donne « é » sans Maj : on lit alors la touche elle-même.
      const k = e.key === 'Backspace' ? 'back' : /^\d$/.test(e.key) ? e.key : /^Digit(\d)$/.exec(e.code)?.[1]
      if (!k) return
      e.preventDefault()
      void latest.current(k)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  return (
    <div ref={box} className="lock-pad mx-auto w-full max-w-sm text-center">
      <div className="lock-read">
        <p aria-live={disabled ? 'off' : 'polite'} className="text-lg font-semibold">{label}</p>
        <div className={error ? 'shake' : ''}>
          <div role="img" aria-label={`${count} ${count > 1 ? 'chiffres saisis' : 'chiffre saisi'} sur 4`} className="lock-dots mt-4 mb-3 flex justify-center gap-4">
            {[0, 1, 2, 3].map((i) => <span key={i} className={`size-4 rounded-full border-2 ${i < count ? 'border-brand bg-brand' : 'border-soft'}`} />)}
          </div>
          <p role="alert" className="min-h-6 text-sm font-semibold text-alert">{error}</p>
        </div>
      </div>
      <div className="lock-keys mx-auto mt-2 grid w-fit grid-cols-3 justify-items-center gap-3">
        {KEYS.map((k) => k === '' ? <span key="vide" /> : (
          <button key={k} type="button" aria-disabled={disabled || busy} onClick={() => void press(k)} aria-label={k === 'back' ? 'Effacer le dernier chiffre' : undefined}
            className={`lock-key grid place-items-center rounded-full font-display text-2xl font-bold select-none hover:bg-line active:scale-95 active:bg-line aria-disabled:cursor-not-allowed aria-disabled:opacity-40 ${k === 'back' ? '' : 'bg-field'}`}>
            {k === 'back' ? <Delete size={24} aria-hidden="true" /> : k}
          </button>
        ))}
      </div>
    </div>
  )
}

export function LockScreen() {
  const [left, setLeft] = useState(0)
  const [forgot, setForgot] = useState(false)
  const name = useStore((x) => x.name.trim())
  const avatar = useStore((x) => x.avatar)
  const other = useLock((x) => x.other)
  useEffect(() => { void waiting().then(setLeft) }, [])
  useEffect(() => {
    if (left <= 0) return
    const t = setTimeout(() => void waiting().then(setLeft), Math.min(1000, left))
    return () => clearTimeout(t)
  }, [left])
  const s = Math.ceil(left / 1000)
  return (
    <main className="lock">
      <div className="lock-art"><LockArt /></div>
      <div className="lock-side">
        <div className="lock-who mb-5 max-w-sm text-center">
          {/* L'écran d'ouverture vient se poser sur data-logo : il reste visible, même à côté de la photo. */}
          {avatar || name ? (
            <span className="lock-face relative mx-auto mb-3 block size-16 shrink-0">
              <Avatar src={avatar} name={name} className="size-full text-2xl" />
              <span className="absolute -right-2.5 -bottom-1 rounded-[.7rem] bg-page p-[3px]"><img data-logo src="./logo.svg" alt="" className="size-7 rounded-lg" /></span>
            </span>
          ) : <img data-logo src="./logo.svg" alt="" className="mx-auto mb-3 size-14 shrink-0 rounded-2xl dark:ring-2 dark:ring-white/25" />}
          <h1 className="line-clamp-2 text-3xl font-extrabold tracking-tight break-words">{name ? `Bonjour ${name}` : 'Budget'}</h1>
        </div>
        <Pad label={left > 0 ? `Trop d’essais. Réessaie dans ${s >= 60 ? `${Math.ceil(s / 60)} min` : `${s} s`}.` : 'Saisis ton code'} disabled={left > 0}
          onPin={async (pin) => {
            if (await checkPin(pin)) return unlock()
            setLeft(await waiting())
            return 'Ce n’est pas le bon code.'
          }} />
        {other && <p className="lock-other mt-3 text-center text-sm text-soft">C’est maintenant le même code que sur tes autres appareils.</p>}
        <button type="button" className="lock-forgot btn mt-3 text-sm text-brand hover:bg-field" aria-haspopup="dialog" onClick={() => setForgot(true)}>Code oublié ?</button>
      </div>
      {forgot && <ForgotSheet onClose={() => setForgot(false)} />}
    </main>
  )
}

function ForgotSheet({ onClose }: { onClose: () => void }) {
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const linked = useSync((x) => x.linked && x.status !== 'stopped')
  // Le second appui d'un double appui ne confirme rien.
  const asked = useRef(0)
  const erase = async () => {
    if (busy || performance.now() - asked.current < 600) return
    setBusy(true)
    setFailed(false)
    if (!(await wipe())) { setBusy(false); return setFailed(true) }
    void clearPin()
    location.hash = ''
  }
  return (
    <Sheet title={sure ? 'Tout effacer ?' : 'Code oublié'} onClose={() => { if (!busy) onClose() }}>
      {sure ? (
        <>
          <p>Tes opérations, tes budgets et ton profil seront effacés de cet appareil.{linked && ' Tes autres appareils reliés gardent leurs données.'}</p>
          {failed && <p role="alert" className="mt-3 font-medium text-alert">Impossible d’effacer pour l’instant. Réessaie.</p>}
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            {/* Le focus va sur le choix sans danger. */}
            <button key="non" type="button" autoFocus className="btn btn-quiet" onClick={() => { if (!busy && performance.now() - asked.current > 600) onClose() }}>Annuler</button>
            <button key="oui" type="button" aria-disabled={busy} className="btn bg-alert text-page aria-disabled:opacity-45" onClick={erase}>Oui, tout effacer</button>
          </div>
        </>
      ) : (
        <>
          <p className="text-soft">Le code ne peut pas être retrouvé. Tu peux tout effacer sur cet appareil, puis {linked ? 'retrouver tes données avec un code donné par ton autre appareil relié. Sans autre appareil relié, il faut une sauvegarde.' : 'restaurer ta dernière sauvegarde dans Réglages.'}</p>
          <button key="effacer" type="button" className="btn btn-quiet mt-6 w-full text-alert!" onClick={() => { asked.current = performance.now(); setSure(true) }}>Effacer et recommencer</button>
        </>
      )}
    </Sheet>
  )
}

export function PinSheet({ mode, onClose }: { mode: 'create' | 'change' | 'remove'; onClose: () => void }) {
  const [step, setStep] = useState<'current' | 'new' | 'again'>(mode === 'create' ? 'new' : 'current')
  const [first, setFirst] = useState('')
  const [note, setNote] = useState('')
  const linked = useSync((x) => x.linked && x.status !== 'stopped')
  return (
    <Sheet title={mode === 'create' ? 'Créer un code' : mode === 'change' ? 'Changer le code' : 'Retirer le code'} onClose={onClose}>
      <Pad key={step + note} label={step === 'current' ? 'Ton code actuel' : step === 'new' ? note || 'Choisis 4 chiffres' : 'Saisis-les encore une fois'}
        onPin={async (pin) => {
          if (step === 'current') {
            if (!(await checkPin(pin))) {
              const w = await waiting()
              return w ? `Trop d’essais. Réessaie dans ${Math.ceil(w / 1000)} s.` : 'Ce n’est pas le bon code.'
            }
            if (mode === 'remove') { await clearPin(); return onClose() }
            setStep('new')
          } else if (step === 'new') { setFirst(pin); setStep('again') }
          else if (pin !== first) { setNote('Les deux codes diffèrent. Choisis 4 chiffres.'); setStep('new') }
          else { await setPin(pin); onClose() }
        }} />
      <p className="mt-5 text-sm text-soft">{mode === 'remove' ? (linked ? 'Il sera retiré de tous tes appareils reliés.' : 'L’app s’ouvrira sans rien demander.') : `Retiens bien ce code : il ne peut pas être retrouvé. ${linked ? 'Il sera le même sur tous tes appareils reliés.' : 'Il protège l’app sur cet appareil seulement.'}`}</p>
    </Sheet>
  )
}

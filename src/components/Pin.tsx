import { Delete } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { checkPin, clearPin, setPin, unlock, useLock, waiting } from '../lib/lock'
import { useSync } from '../lib/sync'
import { wipe } from './Sync'
import { DangerButton, Sheet } from './ui'

/** Pavé à 4 chiffres, au doigt ou au clavier. `onPin` renvoie un message en cas de refus. */
function Pad({ label, onPin, disabled = false }: { label: string; onPin: (pin: string) => Promise<string | void>; disabled?: boolean }) {
  const [pin, setPinText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const off = busy || disabled

  const press = async (k: string) => {
    if (off) return
    if (k === 'back') return setPinText((p) => p.slice(0, -1))
    const next = pin + k
    setPinText(next)
    setError('')
    if (next.length < 4) return
    setBusy(true)
    try { setError((await onPin(next)) ?? '') } catch { setError('Le stockage n’a pas répondu. Réessaie.') }
    setPinText('')
    setBusy(false)
  }
  const latest = useRef(press)
  latest.current = press
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (/^\d$/.test(e.key)) { e.preventDefault(); void latest.current(e.key) }
      else if (e.key === 'Backspace') void latest.current('back')
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [])

  return (
    <div ref={box} className="panels-pad mx-auto w-full max-w-72 text-center">
      <div>
      <p className="text-lg font-semibold">{label}</p>
      <div role="img" aria-label={`${pin.length} chiffres sur 4`} className={`my-5 flex justify-center gap-4 ${error ? 'shake' : ''}`}>
        {[0, 1, 2, 3].map((i) => <span key={i} className={`size-4 rounded-full border-2 ${i < pin.length ? 'border-brand bg-brand' : 'border-soft'}`} />)}
      </div>
      <p role="alert" className="min-h-12 text-sm font-medium text-alert">{error}</p>
      </div>
      <div className="panels-keys grid grid-cols-3 justify-items-center gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'].map((k, i) => k === '' ? <span key={i} /> : (
          <button key={k} type="button" disabled={off} onClick={() => press(k)} aria-label={k === 'back' ? 'Effacer le dernier chiffre' : k}
            className={`grid size-18 place-items-center rounded-full font-display text-2xl font-bold hover:bg-line active:scale-95 disabled:opacity-40 ${k === 'back' ? '' : 'bg-field'}`}>
            {k === 'back' ? <Delete size={24} /> : k}
          </button>
        ))}
      </div>
    </div>
  )
}

export function LockScreen() {
  const [left, setLeft] = useState(0)
  const [forgot, setForgot] = useState(false)
  const [failed, setFailed] = useState(false)
  const linked = useSync((x) => x.linked && x.status !== 'stopped')
  useEffect(() => { void waiting().then(setLeft) }, [])
  useEffect(() => {
    if (left <= 0) return
    const t = setTimeout(() => void waiting().then(setLeft), Math.min(1000, left))
    return () => clearTimeout(t)
  }, [left])
  const other = useLock((x) => x.other)
  const s = Math.ceil(left / 1000)
  return (
    <main className="panels-lock mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <img data-logo src="./logo.svg" alt="" className="dark:ring-2 dark:ring-white/25 mb-3 size-18 rounded-3xl" />
      <h1 className="mb-6 text-3xl font-extrabold tracking-tight">Budget</h1>
      <Pad label={left > 0 ? `Trop d’essais. Réessaie dans ${s >= 60 ? `${Math.ceil(s / 60)} min` : `${s} s`}.` : 'Saisis ton code'} disabled={left > 0}
        onPin={async (pin) => {
          if (await checkPin(pin)) return unlock()
          setLeft(await waiting())
          return 'Ce n’est pas le bon code.'
        }} />
      {other && <p className="mt-4 text-center text-sm text-soft">C’est maintenant le même code que sur tes autres appareils.</p>}
      <button className="btn mt-4 text-sm text-soft" aria-expanded={forgot} onClick={() => setForgot(!forgot)}>Code oublié ?</button>
      {forgot && (
        <div className="rounded-2xl bg-field p-4 text-center text-sm">
          <p>Le code ne peut pas être retrouvé. Tu peux tout effacer sur cet appareil, puis {linked ? 'retrouver tes données avec un code donné par ton autre appareil relié. Sans autre appareil relié, il faut une sauvegarde.' : 'restaurer ta dernière sauvegarde dans Réglages.'}</p>
          {failed && <p role="alert" className="mt-2 font-medium text-alert">Impossible d’effacer pour l’instant. Réessaie.</p>}
          <DangerButton onConfirm={async () => { if (!(await wipe())) return setFailed(true); void clearPin(); location.hash = '' }}>Tout effacer et recommencer</DangerButton>
        </div>
      )}
    </main>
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

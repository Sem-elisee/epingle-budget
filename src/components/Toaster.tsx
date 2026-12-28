import { useEffect, useState } from 'react'
import { hideToast, undoLast, useToast } from '../lib/toast'

export function Toaster() {
  const toast = useToast((s) => s.toast)
  const [held, setHeld] = useState(false)
  // Message remplacé ou parti sous la souris : pointerleave n'arrive jamais, le suivant resterait affiché.
  useEffect(() => setHeld(false), [toast?.id])
  useEffect(() => {
    if (!toast || held) return
    const t = setTimeout(hideToast, toast.undo ? 7000 : 2500)
    return () => clearTimeout(t)
  }, [toast, held])
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex justify-center px-4 lg:bottom-6 lg:pl-52">
      {toast && (
        <div key={toast.id} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
          className="toast pointer-events-auto flex max-w-lg items-center gap-2 rounded-2xl bg-ink py-1.5 pr-1.5 pl-5 text-page">
          <span className="py-2 font-medium">{toast.text}</span>
          {toast.undo && <button className="btn shrink-0 underline underline-offset-4" title="Annuler (Ctrl+Z)" onClick={undoLast}>Annuler</button>}
        </div>
      )}
    </div>
  )
}

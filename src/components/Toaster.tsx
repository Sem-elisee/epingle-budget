import { useEffect, useState } from 'react'
import { hideToast, useToast } from '../lib/toast'

export function Toaster() {
  const toast = useToast((s) => s.toast)
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (!toast || held) return
    const t = setTimeout(hideToast, 7000)
    return () => clearTimeout(t)
  }, [toast, held])
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex justify-center px-4 lg:bottom-6 lg:pl-52">
      {toast && (
        <div key={toast.id} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
          className="toast pointer-events-auto flex max-w-lg items-center gap-2 rounded-2xl bg-ink py-1.5 pr-1.5 pl-5 text-page">
          <span className="py-2 font-medium">{toast.text}</span>
          {toast.undo && <button className="btn shrink-0 underline underline-offset-4" onClick={toast.undo}>Annuler</button>}
        </div>
      )}
    </div>
  )
}

import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { SCENES, TINTS } from '../lib/tints'
import type { Scene, Tint } from '../lib/types'
import { Art } from './Art'

export function Sheet({ title, onClose, children, art, dirty = false }: { title: string; onClose: () => void; children: ReactNode; art?: ReactNode; dirty?: boolean }) {
  const [asking, setAsking] = useState(false)
  const leave = () => (dirty ? setAsking(true) : onClose())
  // Sur téléphone, on ferme en tirant l'en-tête vers le bas.
  const drag = useRef<number | null>(null)
  const pull = (dy: number) => { ref.current!.style.transform = dy > 0 ? `translateY(${dy}px)` : '' }
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const el = ref.current!
    if (!el.open) el.showModal()
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = overflow; el.close() }
  }, [])
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={id}
      onCancel={(e) => {
        // L'annulation du sélecteur de photo remonte jusqu'ici : elle ne doit pas fermer la feuille.
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        leave()
      }}
      onClose={(e) => { if (e.target === e.currentTarget && !ref.current?.open) onClose() }}
      onPointerDown={(e) => {
        // Compare à la position : la barre de défilement fait partie de la feuille, pas du fond.
        const r = e.currentTarget.getBoundingClientRect()
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) leave()
      }}>
      <div className="pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {art && <div className="relative h-44 overflow-hidden">{art}</div>}
        <div className="relative flex items-center justify-between gap-3 px-6 pt-5 max-sm:touch-none"
          onPointerDown={(e) => { if (e.pointerType === 'touch' && !(e.target as Element).closest('button')) { drag.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId) } }}
          onPointerMove={(e) => { if (drag.current !== null) pull(e.clientY - drag.current) }}
          onPointerCancel={() => { drag.current = null; pull(0) }}
          onPointerUp={(e) => {
            if (drag.current === null) return
            const dy = e.clientY - drag.current
            drag.current = null
            pull(0)
            if (dy > 90) leave()
          }}>
          <span aria-hidden="true" className="absolute top-2 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-line sm:hidden" />
          <h2 id={id} className="min-w-0 text-2xl font-bold break-words">{title}</h2>
          <button type="button" className="icon-btn -mr-2" onClick={leave} aria-label="Fermer"><X size={22} /></button>
        </div>
        {asking && (
          <div role="alertdialog" aria-label="Saisie non enregistrée" className="sticky top-2 z-2 mx-4 mt-3 flex flex-wrap items-center justify-between gap-1 rounded-2xl bg-ink py-1.5 pr-1.5 pl-5 text-page">
            <span className="py-2 font-semibold">Quitter sans enregistrer ?</span>
            <span className="flex"><button type="button" className="btn" onClick={onClose}>Quitter</button><button type="button" autoFocus className="btn bg-page text-ink" onClick={() => setAsking(false)}>Continuer</button></span>
          </div>
        )}
        <div className="px-6 pt-4">{children}</div>
      </div>
    </dialog>
  )
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      {children}
      {error ? <span role="alert" className="mt-1.5 block text-sm font-medium text-alert">{error}</span>
        : hint && <span className="mt-1.5 block text-sm text-soft">{hint}</span>}
    </label>
  )
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex rounded-full bg-field p-1">
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
          className={`min-h-10 flex-1 rounded-full px-3 text-sm font-semibold ${v === value ? 'bg-ink text-page' : 'text-soft'}`}>{text}</button>
      ))}
    </div>
  )
}

export function DangerButton({ children, onConfirm }: { children: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false)
  const armedAt = useRef(0)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(t)
  }, [armed])
  return (
    <button type="button" className={`btn btn-danger ${armed ? 'bg-field' : ''}`} onClick={(e) => {
      if (!armed) { armedAt.current = e.timeStamp; setArmed(true) }
      // Un double-clic ne vaut pas confirmation.
      else if (e.detail < 2 && e.timeStamp - armedAt.current > 500) onConfirm()
    }}>
      {armed ? 'Appuie encore pour confirmer' : children}
    </button>
  )
}

export function LookPicker({ scene, tint, onScene, onTint }: { scene: Scene; tint: Tint; onScene: (s: Scene) => void; onTint: (t: Tint) => void }) {
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Illustration" className="-mx-6 flex gap-2.5 overflow-x-auto px-6 py-1.5">
        {(Object.keys(SCENES) as Scene[]).map((s) => (
          <button key={s} type="button" aria-label={SCENES[s]} aria-pressed={s === scene} onClick={() => onScene(s)}
            className={`relative h-20 w-16 shrink-0 overflow-hidden rounded-xl ${s === scene ? 'ring-3 ring-ink ring-offset-2 ring-offset-raised' : ''}`}><Art scene={s} tint={tint} /></button>
        ))}
      </div>
      <div role="group" aria-label="Couleur" className="flex gap-2">
        {(Object.keys(TINTS) as Tint[]).map((t) => (
          <button key={t} type="button" aria-label={TINTS[t].label} aria-pressed={t === tint} onClick={() => onTint(t)}
            className={`size-11 rounded-full ${t === tint ? 'ring-3 ring-ink ring-offset-2 ring-offset-raised' : ''}`} style={{ background: TINTS[t].bg }} />
        ))}
      </div>
    </div>
  )
}

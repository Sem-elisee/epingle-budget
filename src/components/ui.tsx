import { UserRound, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { SCENES, TINTS } from '../lib/tints'
import type { Scene, Tint } from '../lib/types'
import { Art } from './Art'

/** `art` : image en tête, ou à gauche sur grand écran. `split` : le contenu fournit sa propre scène, teintée par `tint`. */
export function Sheet({ title, onClose, children, art, split = false, tint, dirty = false }: { title: string; onClose: () => void; children: ReactNode; art?: ReactNode; split?: boolean; tint?: Tint; dirty?: boolean }) {
  const [asking, setAsking] = useState(false)
  const [kb, setKb] = useState('')
  const leave = () => (dirty ? setAsking(true) : onClose())
  // Sur téléphone, on ferme en tirant l'en-tête vers le bas.
  const drag = useRef<number | null>(null)
  const pull = (dy: number) => { ref.current!.style.transform = dy > 0 ? `translateY(${dy}px)` : '' }
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  // Avant l'affichage, dans le même geste que le toucher : sinon l'iPhone n'ouvre pas le clavier.
  useLayoutEffect(() => {
    const el = ref.current!
    if (!el.open) el.showModal()
    el.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true })
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = overflow; el.close() }
  }, [])
  // Sur iPhone, le clavier recouvre la page sans la réduire : la feuille se cale dans la partie visible.
  useEffect(() => {
    const vv = window.visualViewport, el = ref.current!
    if (!vv) return
    const fit = () => {
      const hidden = vv.scale > 1.05 ? 0 : Math.round(innerHeight - vv.height)
      // Un téléphone couché manque autant de hauteur qu'un clavier ouvert.
      const up = hidden > 120 || innerHeight < 480
      setKb(!up ? '' : vv.height < 380 ? 'panels-kb panels-kb-short' : 'panels-kb')
      el.style.setProperty('--kb', `${Math.max(0, Math.round(hidden - vv.offsetTop))}px`)
      el.style.setProperty('--seen', `${Math.round(vv.height)}px`)
    }
    fit()
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit) }
  }, [])
  useEffect(() => {
    const el = ref.current!, field = kb && el.querySelector('input:focus, select:focus, textarea:focus')
    if (!field) return
    if (field.closest('.panels-stage')) el.scrollTop = 0
    else field.scrollIntoView({ block: 'nearest' })
  }, [kb])
  return (
    <dialog ref={ref} className={`sheet ${art || split ? 'panels-wide' : ''} ${split ? 'panels-split' : ''} ${tint ? 'panels-tinted' : ''} ${kb}`} aria-labelledby={id}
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
      <div className="panels-sheet" style={tint && { '--stage': TINTS[tint]?.bg } as CSSProperties}>
        {art && <div className="panels-art">{art}</div>}
        <div className="panels-main">
        <div className="panels-head flex items-center justify-between gap-3 px-6 pt-5 max-sm:touch-none"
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
          <div role="alertdialog" aria-label="Saisie non enregistrée" className="panels-ask sticky top-2 z-3 mx-4 mt-3 flex flex-wrap items-center justify-between gap-1 rounded-2xl bg-ink py-1.5 pr-1.5 pl-5 text-page">
            <span className="py-2 font-semibold">Quitter sans enregistrer ?</span>
            <span className="flex"><button type="button" className="btn" onClick={onClose}>Quitter</button><button type="button" autoFocus className="btn bg-page text-ink" onClick={() => setAsking(false)}>Continuer</button></span>
          </div>
        )}
        <div className="panels-body px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{children}</div>
        </div>
      </div>
    </dialog>
  )
}

/** La barre de boutons, fixée en bas, cacherait le message sur un petit écran. */
const showError = (el: HTMLElement | null) => { if (el && el === (el.closest('form') ?? el).querySelector('[role=alert]')) el.scrollIntoView({ block: 'nearest' }) }

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      {children}
      {error ? <span key={error} ref={showError} role="alert" className="mt-1.5 block scroll-mt-24 scroll-mb-28 text-sm font-medium text-alert">{error}</span>
        : hint && <span className="mt-1.5 block text-sm text-soft">{hint}</span>}
    </label>
  )
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="panels-seg flex rounded-full bg-field p-1">
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
          className={`min-h-11 flex-1 rounded-full px-2 text-sm font-semibold ${v === value ? 'bg-ink text-page' : 'text-soft'}`}>{text}</button>
      ))}
    </div>
  )
}

/** Barre chiffrée : même règle que les épingles, la partie colorée est ce qu’il y a encore. */
export function Gauge({ level, tint, label, detail }: { level: number; tint: Tint; label: string; detail: string }) {
  return (
    <div className="mt-4">
      <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-field">
        <div className="h-full rounded-full" style={{ width: `${Math.min(1, Math.max(0, level)) * 100}%`, background: TINTS[tint]?.a }} />
      </div>
      <p className="tnum mt-2 flex flex-wrap justify-between gap-x-4 text-sm"><span className="font-semibold">{label}</span><span className="text-soft">{detail}</span></p>
    </div>
  )
}

/** Photo de profil, sinon l'initiale du nom, sinon une silhouette. `className` donne la taille. */
export function Avatar({ src, name, className }: { src?: string; name: string; className: string }) {
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-ink font-display font-bold text-page ${className}`}>
      {src ? <img src={src} alt="" className="size-full object-cover" /> : name.trim() ? [...name.trim()][0].toUpperCase() : <UserRound className="size-1/2" />}
    </span>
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
  const box = useRef<HTMLDivElement>(null)
  // L'image choisie reste visible, sans faire défiler la feuille elle-même.
  useEffect(() => {
    const list = box.current, on = list?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (list && on) list.scrollTo({ left: on.offsetLeft - (list.clientWidth - on.offsetWidth) / 2, top: on.offsetTop - (list.clientHeight - on.offsetHeight) / 2 })
  }, [scene])
  return (
    <div className="space-y-3">
      <div ref={box} role="group" aria-label="Illustration" className="relative -mx-6 grid grid-flow-col grid-rows-2 justify-start gap-x-2.5 gap-y-2 touch-pan-x touch-pan-y overflow-x-auto overscroll-x-contain px-6 py-1.5 sm:mx-0 sm:max-h-72 sm:grid-flow-row sm:grid-cols-6 sm:grid-rows-none sm:justify-normal sm:overflow-y-auto sm:px-1.5">
        {(Object.keys(SCENES) as Scene[]).map((s) => (
          <button key={s} type="button" aria-pressed={s === scene} onClick={() => onScene(s)}
            className="w-17 text-center sm:w-full">
            <span className={`relative block h-20 overflow-hidden rounded-xl ${s === scene ? 'ring-3 ring-ink ring-offset-2 ring-offset-raised' : ''}`}><Art scene={s} tint={tint} /></span>
            <span className={`mt-1.5 block text-xs ${s === scene ? 'font-semibold' : 'text-soft'}`}>{SCENES[s]}</span>
          </button>
        ))}
      </div>
      <div role="group" aria-label="Couleur" className="grid w-max grid-cols-5 gap-2">
        {(Object.keys(TINTS) as Tint[]).map((t) => (
          <button key={t} type="button" aria-label={TINTS[t].label} aria-pressed={t === tint} onClick={() => onTint(t)}
            className={`size-11 rounded-full ${t === tint ? 'ring-3 ring-ink ring-offset-2 ring-offset-raised' : ''}`} style={{ background: TINTS[t].bg }} />
        ))}
      </div>
    </div>
  )
}

/** Ouvre les réglages sur la bonne partie. */
export function goSettings(title: string) {
  location.hash = 'reglages'
  setTimeout(() => {
    const h = [...document.querySelectorAll('h2')].find((x) => x.textContent === title)
    // Sur téléphone, la partie peut être repliée.
    h?.querySelector<HTMLElement>('button[aria-expanded=false]')?.click()
    if (h) scrollTo(0, h.getBoundingClientRect().top + scrollY - 32)
  }, 80)
}

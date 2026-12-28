import { ZoomIn, ZoomOut } from 'lucide-react'
import { useRef, useState } from 'react'
import { Sheet } from './ui'

export interface Picked { url: string; img: HTMLImageElement }

/** Ouvre l'image choisie, ou échoue si le navigateur ne sait pas la lire. */
export async function pickImage(file: File): Promise<Picked> {
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.src = url
  try { await img.decode(); return { url, img } } catch (e) { URL.revokeObjectURL(url); throw e }
}

const SIZE = 384
const MAX = 4

/** Cadrage de la photo de profil : on la déplace et on zoome dans le rond. */
export function AvatarSheet({ picked: { url, img }, onSave, onClose }: { picked: Picked; onSave: (avatar: string) => void; onClose: () => void }) {
  const [w, h] = [img.naturalWidth, img.naturalHeight]
  const min = Math.min(w, h)
  const clamp = (x: number, y: number, zoom: number) => {
    const [mx, my] = [min / w / zoom / 2, min / h / zoom / 2]
    return { x: Math.min(1 - mx, Math.max(mx, x)), y: Math.min(1 - my, Math.max(my, y)), zoom }
  }
  // Point de l'image placé au centre du rond. Au départ, un peu haut : c'est là qu'est le visage.
  const [view, setView] = useState(() => clamp(0.5, 0.4, 1))
  const box = useRef<HTMLDivElement>(null)
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  /** dx, dy : déplacement en part du rond. */
  const move = (dx: number, dy: number, factor = 1) => setView((v) => {
    const zoom = Math.min(MAX, Math.max(1, v.zoom * factor))
    return clamp(v.x - (dx * min) / w / v.zoom, v.y - (dy * min) / h / v.zoom, zoom)
  })
  const [pw, ph] = [(w / min) * view.zoom * 100, (h / min) * view.zoom * 100]

  const save = () => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIZE
    const ctx = canvas.getContext('2d')!
    const side = min / view.zoom
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, SIZE, SIZE)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, view.x * w - side / 2, view.y * h - side / 2, side, side, 0, 0, SIZE, SIZE)
    onSave(canvas.toDataURL('image/jpeg', 0.85))
  }

  return (
    <Sheet title="Cadre ta photo" onClose={onClose}>
      <p id="crop-help" className="mb-4 text-soft">Fais glisser la photo pour la placer dans le rond.</p>
      <div ref={box} tabIndex={0} role="group" aria-label="Photo à cadrer" aria-describedby="crop-help"
        className="relative mx-auto aspect-square w-full max-w-72 cursor-grab touch-none overflow-hidden rounded-full bg-field select-none active:cursor-grabbing"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }) }}
        onPointerMove={(e) => {
          const all = fingers.current, was = all.get(e.pointerId)
          if (!was) return
          const now = { x: e.clientX, y: e.clientY }, size = box.current!.clientWidth
          const other = [...all].find(([id]) => id !== e.pointerId)?.[1]
          all.set(e.pointerId, now)
          const gap = (p: { x: number; y: number }) => Math.max(20, Math.hypot(p.x - other!.x, p.y - other!.y))
          const share = all.size > 1 ? 2 : 1
          move((now.x - was.x) / size / share, (now.y - was.y) / size / share, other ? gap(now) / gap(was) : 1)
        }}
        onPointerUp={(e) => fingers.current.delete(e.pointerId)} onPointerCancel={(e) => fingers.current.delete(e.pointerId)}
        onKeyDown={(e) => {
          const d = { ArrowLeft: [-0.04, 0], ArrowRight: [0.04, 0], ArrowUp: [0, -0.04], ArrowDown: [0, 0.04] }[e.key]
          if (d) { e.preventDefault(); move(d[0], d[1]) }
        }}>
        <img src={url} alt="" draggable={false} className="pointer-events-none absolute max-w-none"
          style={{ width: `${pw}%`, height: `${ph}%`, left: `${50 - view.x * pw}%`, top: `${50 - view.y * ph}%` }} />
      </div>
      <label className="mx-auto mt-5 flex max-w-72 items-center gap-3 text-soft">
        <ZoomOut size={20} aria-hidden="true" />
        <input type="range" aria-label="Zoom" min={1} max={MAX} step={0.02} value={view.zoom} onChange={(e) => { const zoom = Number(e.target.value); setView((v) => clamp(v.x, v.y, zoom)) }} className="h-11 min-w-0 flex-1 accent-brand" />
        <ZoomIn size={20} aria-hidden="true" />
      </label>
      <div className="sheet-actions mt-3"><button type="button" className="btn btn-main w-full" onClick={save}>Utiliser cette photo</button></div>
    </Sheet>
  )
}

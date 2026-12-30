import type { ReactElement, ReactNode } from 'react'

/** Pignon : `n` dents, centré sur (x, y). */
const gear = (x: number, y: number, r: number, n: number, fill: string, hole: string) => (
  <g key={x} transform={`translate(${x} ${y})`}>
    <g fill={fill}>
      <circle r={r} />
      {Array.from({ length: n }, (_, i) => <path key={i} transform={`rotate(${(360 / n) * i})`} d={`M${-r * 0.2} ${-r * 0.9} ${-r * 0.13} ${-r * 1.24}H${r * 0.13}L${r * 0.2} ${-r * 0.9}Z`} />)}
    </g>
    <circle r={r * 0.42} fill={hole} />
  </g>
)
const [FAR, MID, NEAR, GOLD, PAPER] = ['var(--b-far)', 'var(--b-mid)', 'var(--b-near)', 'var(--b-gold)', 'var(--b-paper)']

/** Étal de marché, large de 190, posé sur y = 0. */
const stall = (x: number, y: number, k: number, cloth: string) => (
  <g key={x} transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M12-96h8V0h-8ZM170-96h8V0h-8Z" fill={NEAR} />
    <path d="M8-46h174V0H8Z" fill={cloth} /><path d="M0-54h190v12H0Z" fill={PAPER} />
    <g fill={GOLD}><circle cx="46" cy="-62" r="10" /><circle cx="66" cy="-62" r="10" /><circle cx="56" cy="-76" r="10" /></g>
    <path d="M104-54c0-16 8-22 20-22s20 6 20 22Z" fill={cloth} />
    <path d="M14-134h162l14 34H0Z" fill={PAPER} />
    {[0, 2, 4].map((i) => <path key={i} d={`M${14 + i * 32.4}-134h32.4l${(i - 2) * 1.6 + 1} 34h-38Z`} fill={cloth} />)}
    {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${i * 38}-100h38a19 17 0 0 1-38 0Z`} fill={i % 2 ? PAPER : cloth} />)}
  </g>
)

/**
 * Bandes des écrans, dans un cadre de 1200 × 220 calé en bas à droite.
 * Le titre couvre la gauche : sur téléphone on ne voit que x > 620, et le dessin vit à droite de x = 930 ou sous y = 150.
 */
const SCENES: Record<'marche' | 'marches' | 'atelier', () => ReactElement> = {
  // Opérations : la rue du marché, là où l'argent passe de main en main.
  marche: () => (
    <>
      <circle cx="1150" cy="62" r="34" fill={GOLD} />
      <path d="M0 220v-62h70v-22h90v34h60v-48h84v30h96v-22h70v40h90v-54h76v36h84v-20h90v30h70v-60h90v40h80v-26h90v48h60v56Z" fill={FAR} />
      <g className="max-sm:hidden">{stall(540, 204, 0.62, MID)}{stall(756, 204, 0.72, NEAR)}</g>{stall(964, 206, 1, MID)}
      <path d="M0 200h1200v20H0Z" fill={NEAR} />
    </>
  ),
  // Tendances : des marches qui montent jusqu'au drapeau.
  marches: () => (
    <>
      <circle cx="1022" cy="62" r="28" fill={PAPER} />
      <path d="M0 220v-34c150-50 300-46 460-14s260-60 420-50 200-50 320-46v144Z" fill={FAR} />
      <path d="M520 220v-22h110v-14h100v-16h90v-20h84v-24h80v-28h80v-28h136v152Z" fill={MID} />
      <path d="M700 220v-12h120v-14h96v-18h80v-24h76v-28h128v96Z" fill={NEAR} />
      <path d="M1128 72V16" stroke={NEAR} strokeWidth="6" strokeLinecap="round" /><path d="M1131 16h50l-14 16 14 16h-50Z" fill={GOLD} />
      <path className="sm:hidden" d="M0 194h960v26H0Z" fill={NEAR} /><path d="M0 212h1200v8H0Z" fill={NEAR} />
    </>
  ),
  // Réglages : l'atelier, chaque pignon entraîne le suivant.
  atelier: () => (
    <>
      <path d="M0 220v-40h1200v40Z" fill={FAR} />
      {gear(1008, 146, 44, 10, MID, 'var(--b-sky)')}{gear(1108, 92, 56, 12, GOLD, 'var(--b-sky)')}{gear(1194, 178, 46, 10, NEAR, FAR)}{gear(560, 196, 34, 9, MID, FAR)}{gear(630, 222, 34, 9, NEAR, FAR)}
      <path d="M0 200h1200v20H0Z" fill={NEAR} />
    </>
  ),
}

/** En-tête illustré d'un écran : le titre, et le choix du mois s'il y en a un. */
export function Band({ scene, title, children }: { scene: keyof typeof SCENES; title: string; children?: ReactNode }) {
  return (
    <header className={`band band-${scene}`}>
      <svg viewBox="0 0 1200 220" preserveAspectRatio="xMaxYMax slice" className="band-art" aria-hidden="true">{SCENES[scene]()}</svg>
      <h1 className="text-[1.625rem] leading-tight min-[360px]:text-[2rem] font-extrabold tracking-tight lg:text-5xl">{title}</h1>
      {children && <div className="band-nav">{children}</div>}
    </header>
  )
}

/** Petit dessin des écrans vides : une corde sans rien d'accroché, une loupe, une pousse. */
export function EmptyArt({ kind }: { kind: 'corde' | 'loupe' | 'pousse' }) {
  return (
    <svg viewBox="0 0 200 130" className="empty-art" aria-hidden="true">
      <rect width="200" height="130" rx="28" fill="var(--b-sky)" />
      <path d="M0 102c50-18 120-16 200-4v4a28 28 0 0 1-28 28H28a28 28 0 0 1-28-28Z" fill={FAR} />
      {kind === 'corde' && <>
        <path d="M34 112V34M166 112V34" stroke={NEAR} strokeWidth="8" strokeLinecap="round" /><path d="M34 42c40 24 92 24 132 0" stroke={NEAR} strokeWidth="3" fill="none" />
        <g fill={GOLD}><rect x="66" y="48" width="8" height="22" rx="3" /><rect x="96" y="51" width="8" height="22" rx="3" /><rect x="126" y="48" width="8" height="22" rx="3" /></g>
      </>}
      {kind === 'loupe' && <>
        <path d="m118 78 34 32" stroke={NEAR} strokeWidth="14" strokeLinecap="round" /><circle cx="92" cy="56" r="34" fill={PAPER} stroke={NEAR} strokeWidth="9" />
        <path d="M74 60a18 18 0 0 1 14-20" stroke={GOLD} strokeWidth="6" fill="none" strokeLinecap="round" />
      </>}
      {kind === 'pousse' && <>
        <circle cx="152" cy="38" r="16" fill={GOLD} /><path d="M100 92V48" stroke={NEAR} strokeWidth="6" strokeLinecap="round" />
        <path d="M100 62c-2-22-18-30-38-28 0 20 16 32 38 28ZM100 52c0-20 14-28 32-26 0 18-14 30-32 26Z" fill="var(--in)" /><path d="M76 88h48l-7 30H83Z" fill={MID} /><path d="M72 82h56v11H72Z" fill={NEAR} />
      </>}
    </svg>
  )
}

import type { ReactElement } from 'react'

/** Couleurs dans lock.css : elles changent avec le thème. */
const SKY = 'var(--l-sky)', HALO = 'var(--l-halo)', FAR = 'var(--l-far)', NEAR = 'var(--l-near)', MID = 'var(--l-mid)', DEEP = 'var(--l-deep)', NIGHT = 'var(--l-night)', PAPER = 'var(--l-paper)'
const SUN = '#FFC533', SHADE = '#E9A21C'

const cloud = (x: number, y: number, s: number) => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M-58 18a19 19 0 0 1 3-38 34 34 0 0 1 62-15 26 26 0 0 1 41 17 18 18 0 0 1 8 36Z" fill={PAPER} />
)

/** Pièce vue de biais : la tranche dépasse dessous. */
const coin = (x: number, y: number, r: number, turn: number, flat = 0.62) => (
  <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${turn})`}>
    <ellipse cy={r * 0.2} rx={r} ry={r * flat} fill={SHADE} />
    <ellipse rx={r} ry={r * flat} fill={SUN} />
    <ellipse rx={r * 0.66} ry={r * flat * 0.66} fill="none" stroke={SHADE} strokeWidth={r * 0.12} />
  </g>
)

/** Enveloppe ouverte, un budget : le rabat levé, l'argent qui dépasse, les plis devant. `x, y` : coin haut gauche du corps. */
function envelope(x: number, y: number, w: number, h: number, [flap, inside, side, front]: string[], seal: ReactElement) {
  const c = x + w / 2, b = y + h
  return (
    <g>
      <path d={`M${x} ${y + 2} ${c - 14} ${y - h * 0.56}q14-11 28 0L${x + w} ${y + 2}Z`} fill={flap} />
      <path d={`M${x} ${y}H${x + w}V${b}H${x}Z`} fill={inside} />
      {/* Deux billets */}
      <g transform={`rotate(-7 ${c} ${y})`}>
        <rect x={x + w * 0.16} y={y - h * 0.2} width={w * 0.6} height={h * 0.7} rx={w * 0.02} fill={NEAR} />
        <circle cx={x + w * 0.46} cy={y + h * 0.02} r={h * 0.1} fill={PAPER} />
      </g>
      <g transform={`rotate(6 ${c} ${y})`}>
        <rect x={x + w * 0.26} y={y - h * 0.1} width={w * 0.6} height={h * 0.7} rx={w * 0.02} fill={PAPER} />
        <circle cx={x + w * 0.56} cy={y + h * 0.12} r={h * 0.1} fill={SUN} />
      </g>
      <path d={`M${x} ${y} ${c} ${y + h * 0.58} ${x} ${b}ZM${x + w} ${y} ${c} ${y + h * 0.58} ${x + w} ${b}Z`} fill={side} />
      <path d={`M${x} ${b} ${c - 12} ${y + h * 0.48}q12-10 24 0L${x + w} ${b}Z`} fill={front} />
      <g transform={`translate(${c} ${y + h * 0.78}) scale(${w / 300})`}><circle r="30" fill={PAPER} />{seal}</g>
    </g>
  )
}

const sprig = (x: number, y: number, s: number, leaf: string, stem: string) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 0V-66" stroke={stem} strokeWidth="5" strokeLinecap="round" />
    <path d="M0-12c-26 0-34-16-34-30 22 0 34 12 34 30ZM0-26c26 0 34-16 34-30-22 0-34 12-34 30ZM0-50c-15-10-15-30 0-44 15 14 15 34 0 44Z" fill={leaf} />
  </g>
)

/** L'écran du code : l'argent du mois descend de la pièce de Budget et se range dans ses enveloppes. */
export const LockArt = () => (
  <svg viewBox="0 0 600 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <rect width="600" height="800" fill={SKY} />
    <circle cx="300" cy="262" r="152" fill={HALO} />
    {cloud(92, 212, 1)}{cloud(528, 178, 0.8)}
    {/* Collines lointaines */}
    <path d="M0 440c70-62 150-70 226-22 60-54 150-66 220-10 50-34 106-34 154-2v394H0Z" fill={FAR} />
    <path d="M0 512c90-66 190-60 280-8 90-58 210-62 320 6v290H0Z" fill={NEAR} />
    {cloud(48, 400, 0.6)}{cloud(566, 372, 0.62)}
    {/* La pièce du logo, sa part déjà mise de côté */}
    <path d="M292 270V166A104 104 0 1 0 396 270Z" fill={SUN} />
    <path d="M292 196A74 74 0 1 0 366 270" fill="none" stroke={SHADE} strokeWidth="11" />
    <path d="M314 248V150A98 98 0 0 1 412 248Z" fill={PAPER} />
    {envelope(28, 488, 196, 132, [DEEP, NIGHT, MID, DEEP], <path d="M-17 1 0-15 17 1M-11-2V14H11V-2" fill="none" stroke={DEEP} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" />)}
    {envelope(388, 500, 196, 132, [DEEP, NIGHT, MID, DEEP], <path d="M0 16C-26-2-16-18-6-16q5 1 6 7 1-6 6-7C16-18 26-2 0 16Z" fill={DEEP} />)}
    <path d="M0 622c110-20 200-12 300 6 100 4 200-4 300-16v188H0Z" fill={DEEP} />
    {sprig(52, 668, 0.8, MID, NIGHT)}{sprig(556, 652, 0.9, MID, NIGHT)}
    {/* Les pièces grossissent en approchant */}
    {coin(262, 412, 10, -18)}{coin(330, 428, 12, 24)}{coin(214, 452, 13, 30)}{coin(384, 458, 13, -20)}{coin(292, 446, 14, -10)}
    {coin(150, 440, 14, -26)}{coin(462, 456, 15, 22)}
    {envelope(146, 590, 308, 204, [MID, NIGHT, NEAR, MID], <path d="M0-19 5.6-6 19-5 9 4l3 13L0 10l-12 7 3-13-10-9 13-1Z" fill={SUN} />)}
    {coin(268, 528, 20, 16)}{coin(338, 546, 23, -14)}
    <path d="M0 736c60-18 112-4 152 24 22 16 32 28 38 40H0ZM600 726c-62 0-112 30-138 74h138Z" fill={NIGHT} />
    {sprig(98, 776, 0.75, NEAR, DEEP)}{sprig(520, 778, 0.85, NEAR, DEEP)}
    {coin(44, 776, 17, 0, 0.42)}{coin(44, 768, 17, 0, 0.42)}{coin(44, 760, 17, 0, 0.42)}{coin(572, 780, 15, 0, 0.42)}{coin(572, 772, 15, 0, 0.42)}
  </svg>
)

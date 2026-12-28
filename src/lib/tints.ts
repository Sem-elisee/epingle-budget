import type { Scene, Tint } from './types'

/** Les clés « rose » et « lilas » restent : elles sont dans les données déjà enregistrées. bg : aplat, a : accent, d : encre profonde assortie. */
export const TINTS: Record<Tint, { label: string; bg: string; a: string; d: string }> = {
  rose: { label: 'Turquoise', bg: '#9ADFD6', a: '#17988C', d: '#0B4A47' },
  citron: { label: 'Citron', bg: '#FFDD55', a: '#FF9A1F', d: '#7A3E00' },
  pistache: { label: 'Pistache', bg: '#BFE38A', a: '#4FA04A', d: '#174A30' },
  ciel: { label: 'Ciel', bg: '#A5D0FF', a: '#3F78EC', d: '#14348A' },
  lilas: { label: 'Ardoise', bg: '#B8C1CD', a: '#55708F', d: '#1F3350' },
  orange: { label: 'Orange', bg: '#FFB27A', a: '#E8650F', d: '#6E2F06' },
}

export const SCENES: Record<Scene, string> = {
  courses: 'Fruits', maison: 'Maison', transport: 'Route', resto: 'Bol', loisirs: 'Fête', sante: 'Soin',
  shopping: 'Sac', abos: 'Écran', voyage: 'Mer', cadeau: 'Cadeau', etudes: 'Livres', autre: 'Formes', salaire: 'Pousse',
}

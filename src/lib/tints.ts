import type { Scene, Tint } from './types'

/** bg : aplat, a : accent, d : encre profonde assortie. */
export const TINTS: Record<Tint, { label: string; bg: string; a: string; d: string }> = {
  rose: { label: 'Rose', bg: '#FFB1CE', a: '#F4447F', d: '#8E0F42' },
  citron: { label: 'Citron', bg: '#FFDD55', a: '#FF9A1F', d: '#7A3E00' },
  pistache: { label: 'Pistache', bg: '#BFE38A', a: '#4FA04A', d: '#174A30' },
  ciel: { label: 'Ciel', bg: '#A5D0FF', a: '#3F78EC', d: '#14348A' },
  lilas: { label: 'Lilas', bg: '#D0BBFF', a: '#8250EA', d: '#3F1C87' },
  orange: { label: 'Orange', bg: '#FFA97A', a: '#EE4F20', d: '#7C1D0C' },
}

export const SCENES: Record<Scene, string> = {
  courses: 'Fruits', maison: 'Maison', transport: 'Route', resto: 'Bol', loisirs: 'Fête', sante: 'Soin',
  shopping: 'Sac', abos: 'Écran', voyage: 'Mer', cadeau: 'Cadeau', etudes: 'Livres', autre: 'Formes', salaire: 'Pousse',
}

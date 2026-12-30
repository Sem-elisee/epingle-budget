const pad = (n: number) => String(n).padStart(2, '0')

export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = () => iso(new Date())
/** Refuse les années mal saisies, comme 0026. */
export const daysAgo = (n: number) => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n)) }
export const validDate = (d: string) => /^20\d\d-\d\d-\d\d$/.test(d)
export const monthOf = (date: string) => date.slice(0, 7)

export function addMonths(month: string, n: number) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

export function daysInMonth(month: string) {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

/** Le 31 devient le 28, 29 ou 30 quand le mois est plus court. */
export const dayInMonth = (month: string, day: number) => `${month}-${pad(Math.min(day, daysInMonth(month)))}`

const parse = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d || 1)
}
const fmt = (date: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', o).format(parse(date))

export const monthName = (month: string) => fmt(month, { month: 'long' })
/** « de janvier », « d’avril ». */
export const ofMonth = (month: string) => (/^[aeiouy]/.test(monthName(month)) ? 'd’' : 'de ') + monthName(month)
export const monthLabel = (month: string) => {
  const s = fmt(month, { month: 'long', year: 'numeric' })
  return s[0].toUpperCase() + s.slice(1)
}
export const monthShort = (month: string) => fmt(month, { month: 'short' }).replace('.', '')
export const shortDate = (date: string) => fmt(date, { day: 'numeric', month: 'short' })
export function dayLabel(date: string) {
  const now = new Date()
  if (date === iso(now)) return 'Aujourd’hui'
  if (date === iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'Hier'
  const s = fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })
  return s[0].toUpperCase() + s.slice(1)
}

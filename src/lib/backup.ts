interface Desktop {
  saveBackup: (file: string, content: string) => Promise<string>
  listBackups: () => Promise<string[]>
  readBackup: (file: string) => Promise<string>
  openFolder: () => Promise<void>
}
/** Présent seulement dans l'app Windows ou Mac, qui peut écrire dans son propre dossier. */
export const desktop = (globalThis as { epingle?: Desktop }).epingle

const two = (n: number) => String(n).padStart(2, '0')

/** « Sém Élisée » devient « SEM-ELISEE ». Sans nom : « EPINGLE ». */
export const backupOwner = (name: string) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+/, '').slice(0, 30).replace(/-+$/, '') || 'EPINGLE'

/** `id` est affiché ; `file` évite « / » et « : », interdits dans un nom de fichier Windows. */
export function backupName(name: string, d = new Date()) {
  const owner = backupOwner(name)
  const [day, month, year, h, m] = [two(d.getDate()), two(d.getMonth() + 1), d.getFullYear(), two(d.getHours()), two(d.getMinutes())]
  return { id: `${owner}-save-${day}/${month}/${year} ${h}:${m}`, file: `${owner}-save-${day}-${month}-${year}_${h}h${m}.json` }
}

/** Retrouve l'identifiant lisible à partir du nom de fichier. */
export const idFromFile = (file: string) =>
  file.replace(/-save-(\d\d)-(\d\d)-(\d{4})_(\d\d)h(\d\d)(?:-(\d+))?\.json$/, (_, d, mo, y, h, mi, n) => `-save-${d}/${mo}/${y} ${h}:${mi}${n ? ` (${n})` : ''}`)

import { today } from './dates'

export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || location.protocol === 'app:'

const BACKUP_KEY = 'epingle-derniere-sauvegarde'
export const markBackup = () => localStorage.setItem(BACKUP_KEY, String(Date.now()))
/** Jour de la dernière sauvegarde vraiment faite ici ; markBackup sert aussi à repousser le rappel. */
const DONE_KEY = 'epingle-sauvegarde-faite'
export const noteBackup = () => { markBackup(); localStorage.setItem(DONE_KEY, today()) }
export const lastBackup = () => localStorage.getItem(DONE_KEY)
export const backupIsOld = () => Date.now() - Number(localStorage.getItem(BACKUP_KEY) ?? 0) > 30 * 86_400_000

/** Réduit une photo à 900 px pour que l'app et ses sauvegardes restent légères. */
export async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k))
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.82)
  } finally { URL.revokeObjectURL(url) }
}

/** Sur iPhone, passe par la feuille de partage : une app installée ne sait pas toujours télécharger. */
export async function exportFile(name: string, content: string, type: string): Promise<boolean> {
  const file = new File([content], name, { type })
  const touch = window.matchMedia('(pointer: coarse)').matches
  if (touch && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true } catch (e) { if ((e as Error).name === 'AbortError') return false }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
  return true
}

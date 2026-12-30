import { create } from 'zustand'

const KEY = 'epingle-suppression'
const read = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

/** Mode suppression des remboursements, propre à cet appareil. Coupé par défaut : un remboursement noté reste noté. */
export const useErase = create<{ allowed: boolean }>()(() => ({ allowed: read() }))

export function allowErase(allowed: boolean) {
  try { if (allowed) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY) } catch { /* vaut jusqu'à la fermeture */ }
  useErase.setState({ allowed })
}

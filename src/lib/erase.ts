import { create } from 'zustand'

const KEYS = { allowed: 'epingle-suppression', budgets: 'epingle-suppression-budgets' }
type What = keyof typeof KEYS
const read = (what: What) => { try { return localStorage.getItem(KEYS[what]) === '1' } catch { return false } }

/**
 * Suppressions sensibles, propres à cet appareil et coupées par défaut.
 * `allowed` : un remboursement noté peut être supprimé. `budgets` : un budget qui a encore de l'argent peut l'être sans transfert.
 */
export const useErase = create<Record<What, boolean>>()(() => ({ allowed: read('allowed'), budgets: read('budgets') }))

export function allowErase(on: boolean, what: What = 'allowed') {
  try { if (on) localStorage.setItem(KEYS[what], '1'); else localStorage.removeItem(KEYS[what]) } catch { /* vaut jusqu'à la fermeture */ }
  useErase.setState({ [what]: on })
}

import { create } from 'zustand'
import { useErase } from './erase'
import { pickShared, revert } from './merge'
import { useStore } from './store'

interface Toast { id: number; text: string; undo?: () => void }
export const useToast = create<{ toast: Toast | null }>()(() => ({ toast: null }))

let count = 0
export const hideToast = () => useToast.setState({ toast: null })

/** Annule la dernière action annoncée, et le confirme. */
export function undoLast() {
  const undo = useToast.getState().toast?.undo
  if (!undo) return false
  undo()
  useToast.setState({ toast: { id: ++count, text: 'C’est annulé.' } })
  return true
}

/** Note un remboursement. Hors du mode suppression, il est définitif : rien à annuler. */
export function record(action: () => void, text: string) {
  if (useErase.getState().allowed) return withUndo(action, text)
  action()
  useToast.setState({ toast: { id: ++count, text } })
}

/** Exécute une action, l'annonce, et propose de la défaire. Ce qui est arrivé d'un autre appareil depuis reste. */
export function withUndo(action: () => void, text: string | (() => string)) {
  const before = useStore.getState()
  action()
  const after = useStore.getState()
  useToast.setState({
    toast: {
      id: ++count,
      text: typeof text === 'string' ? text : text(),
      undo: () => {
        const now = useStore.getState()
        const untouched = (['avatar', 'categories', 'txs', 'recurring', 'goals', 'loans', 'fixes', 'carry'] as const).every((k) => now[k] === after[k])
        const { avatar, categories, txs, recurring, goals, loans, fixes, carry } = untouched ? before : revert(pickShared(before), pickShared(after), pickShared(now))
        now.patch({ avatar, categories, txs, recurring, goals, loans, fixes, carry })
        hideToast()
      },
    },
  })
}

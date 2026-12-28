import { create } from 'zustand'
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
        const untouched = (['avatar', 'categories', 'txs', 'recurring', 'goals'] as const).every((k) => now[k] === after[k])
        const { avatar, categories, txs, recurring, goals } = untouched ? before : revert(pickShared(before), pickShared(after), pickShared(now))
        now.patch({ avatar, categories, txs, recurring, goals })
        hideToast()
      },
    },
  })
}

import { create } from 'zustand'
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

/** Exécute une action, l'annonce, et propose de revenir à l'état d'avant. */
export function withUndo(action: () => void, text: string | (() => string)) {
  const { avatar, categories, txs, recurring, goals } = useStore.getState()
  action()
  useToast.setState({
    toast: {
      id: ++count,
      text: typeof text === 'string' ? text : text(),
      undo: () => { useStore.getState().patch({ avatar, categories, txs, recurring, goals }); hideToast() },
    },
  })
}

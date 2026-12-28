import { create } from 'zustand'
import { useStore } from './store'

interface Toast { id: number; text: string; undo?: () => void }
export const useToast = create<{ toast: Toast | null }>()(() => ({ toast: null }))

let count = 0
export const hideToast = () => useToast.setState({ toast: null })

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

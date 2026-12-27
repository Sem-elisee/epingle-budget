import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import './index.css'

// Hors ligne sur le web et l'iPhone. L'app de bureau embarque déjà ses fichiers.
if (location.protocol !== 'app:') {
  registerSW({
    immediate: true,
    // Nouvelle version : on recharge quand l'app passe en arrière-plan, jamais pendant une saisie.
    onNeedReload() {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && !document.querySelector('dialog[open], input:focus')) location.reload()
      })
    },
  })
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

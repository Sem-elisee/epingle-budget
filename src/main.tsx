import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { startSync } from './lib/sync'
import './index.css'

// Hors ligne sur le web et l'iPhone. L'app de bureau embarque déjà ses fichiers.
if (location.protocol !== 'app:') {
  registerSW({
    immediate: true,
    onNeedReload() {
      // Rien n'a encore été touché : on passe tout de suite à la nouvelle version.
      if (navigator.userActivation?.hasBeenActive === false) return location.reload()
      // Sinon on attend que l'app passe en arrière-plan, jamais pendant une saisie.
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && !document.querySelector('dialog[open], input:focus')) location.reload()
      })
    },
  })
}

// Sur iPhone, pincer l'écran le zoome malgré la balise viewport. Le cadrage de la photo suit les doigts autrement : il marche toujours.
if (matchMedia('(pointer: coarse)').matches) {
  const stop = (e: Event) => { if (e.cancelable) e.preventDefault() }
  for (const name of ['gesturestart', 'gesturechange']) document.addEventListener(name, stop, { passive: false })
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) stop(e) }, { passive: false })
}

startSync()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

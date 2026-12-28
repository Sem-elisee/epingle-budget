// Écran d'ouverture (voir index.html) : une fois par ouverture de l'app, un toucher le passe.
// Fichier à part, car la CSP interdit les scripts dans la page. S'il manque, l'animation CSS se termine seule.
(() => {
  const root = document.documentElement, screen = document.getElementById('ouverture')
  const DURATION = 2320
  const state = (s) => { root.dataset.ouverture = s; dispatchEvent(new Event('ouverture')) }
  let passed = 0
  try {
    const start = Number(sessionStorage.getItem('epingle-ouverture'))
    if (start) passed = Date.now() - start
    else sessionStorage.setItem('epingle-ouverture', String(Date.now()))
  } catch { /* stockage refusé : l'écran s'affiche à chaque chargement */ }
  if (passed < 0 || passed >= DURATION || location.protocol === 'app:' || getComputedStyle(screen).display === 'none') return state('finie')

  root.style.setProperty('--passe', `${passed}ms`)
  document.querySelector('meta[name=theme-color]').content = '#17315c'
  state('visible')
  // Clic plutôt que pointerdown : le toucher s'arrête ici et n'atteint pas le pavé du code dessous.
  screen.addEventListener('click', () => { if (root.dataset.ouverture === 'visible') state('passee') })
  screen.addEventListener('animationend', (e) => { if (e.target === screen) state('finie') })
  setTimeout(() => state('finie'), DURATION - passed + 400)
})()

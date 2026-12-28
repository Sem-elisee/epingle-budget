// Écran d'ouverture (voir index.html) : une fois par ouverture de l'app, un toucher le passe.
// Fichier à part, car la CSP interdit les scripts dans la page. S'il manque, l'animation CSS se termine seule.
(() => {
  const root = document.documentElement, screen = document.getElementById('ouverture')
  // En ms depuis l'ouverture : début du fondu, puis limite si l'app n'est pas encore affichée dessous.
  const LEAVE = matchMedia('(prefers-reduced-motion: reduce)').matches ? 900 : 1860, LIMIT = 2200
  const state = (s) => { root.dataset.ouverture = s; dispatchEvent(new Event('ouverture')) }
  let passed = 0
  try {
    const start = Number(sessionStorage.getItem('epingle-ouverture'))
    if (start) passed = Date.now() - start
    else sessionStorage.setItem('epingle-ouverture', String(Date.now()))
  } catch { /* stockage refusé : l'écran s'affiche à chaque chargement */ }
  if (passed < 0 || passed >= LEAVE || location.protocol === 'app:' || getComputedStyle(screen).display === 'none') return state('finie')

  root.style.setProperty('--passe', `${passed}ms`)
  document.querySelector('meta[name=theme-color]').content = '#17315c'
  state('visible')
  const begin = performance.now() - passed
  // Fondu vers l'app dès qu'elle est affichée, ou à la limite : jamais de page vide pour rien, jamais d'écran bloqué.
  const leave = (how) => {
    if (root.dataset.ouverture !== 'visible') return
    if (!document.getElementById('root')?.childElementCount && performance.now() - begin < LIMIT) return setTimeout(leave, 30, how)
    state(how)
    setTimeout(state, 400, 'finie')
  }
  setTimeout(leave, LEAVE - passed, 'sort')
  // Clic plutôt que pointerdown : le toucher s'arrête ici et n'atteint pas le pavé du code dessous.
  screen.addEventListener('click', () => leave('passee'))
  screen.addEventListener('animationend', (e) => { if (e.target === screen) state('finie') })
})()

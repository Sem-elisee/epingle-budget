// Écran d'ouverture (voir index.html) : une fois par ouverture de l'app, un toucher le passe.
// À la fin, le logo rejoint celui de l'app, marqué data-logo ; s'il n'y en a pas à l'écran, simple fondu.
// Fichier à part, car la CSP interdit les scripts dans la page. S'il manque, l'animation CSS se termine seule.
(() => {
  const root = document.documentElement, screen = document.getElementById('ouverture')
  // En ms depuis l'ouverture : départ, limite si l'app n'est pas encore affichée dessous, dernier départ du vol pour finir en 2,5 s.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const LEAVE = still ? 900 : 1860, LIMIT = 2200, LAST_FLIGHT = 1960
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
  const elapsed = () => performance.now() - begin

  /** Prépare le trajet vers le logo de l'app. Faux si rien à rejoindre : pas de logo, pas encore chargé ou hors écran. */
  const aim = () => {
    const logo = document.querySelector('[data-logo]'), to = logo?.getBoundingClientRect()
    if (!to?.width || !logo.complete || !logo.naturalWidth || to.top < 0 || to.left < 0 || to.bottom > innerHeight || to.right > innerWidth) return false
    const svg = screen.querySelector('svg'), from = svg.getBoundingClientRect(), css = getComputedStyle(logo)
    // Le dessin de logo.svg fait 512 de côté ; l'écran n'en montre que la pièce, 344 à partir de (96, 72).
    const u = to.width / 512, round = parseFloat(css.borderTopLeftRadius) / u, [square, ring] = svg.querySelectorAll('.carre')
    square.setAttribute('rx', round)
    // Liseré de 2 px autour du logo, en mode sombre seulement.
    const line = css.boxShadow === 'none' ? 0 : 2 / u
    for (const [k, v] of Object.entries({ x: -line / 2, y: -line / 2, width: 512 + line, height: 512 + line, rx: round + line / 2, 'stroke-width': line })) ring.setAttribute(k, v)
    svg.style.setProperty('--vol', `translate(${to.left + 96 * u - from.left}px, ${to.top + 72 * u - from.top}px) scale(${(344 * u) / from.width})`)
    return true
  }
  // Départ vers l'app dès qu'elle est affichée, ou à la limite : jamais de page vide pour rien, jamais d'écran bloqué.
  const leave = (how) => {
    if (root.dataset.ouverture !== 'visible') return
    if (!document.getElementById('root')?.childElementCount && elapsed() < LIMIT) return setTimeout(leave, 30, how)
    if (how === 'sort' && !still && elapsed() < LAST_FLIGHT && aim()) how = 'vol'
    state(how)
    setTimeout(state, 700, 'finie')
  }
  setTimeout(leave, LEAVE - passed, 'sort')
  // Clic plutôt que pointerdown : le toucher s'arrête ici et n'atteint pas le pavé du code dessous.
  screen.addEventListener('click', () => leave('passee'))
  screen.addEventListener('animationend', (e) => {
    if (e.animationName === 'ouverture-vol') state('pose')
    else if (e.animationName === 'ouverture-fondu' && !e.pseudoElement && (e.target === screen || root.dataset.ouverture === 'pose')) state('finie')
  })
})()

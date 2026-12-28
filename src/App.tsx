import { ChartColumn, LayoutDashboard, List, Lock, Plus, Settings as Cog } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { LockScreen } from './components/Pin'
import { Toaster } from './components/Toaster'
import { Avatar } from './components/ui'
import { Sheets, type SheetState } from './components/forms'
import { addMonths, monthOf, today } from './lib/dates'
import { useJournal } from './lib/journal'
import { loadLock, lockNow, useLock } from './lib/lock'
import { useDisk, useStore } from './lib/store'
import { undoLast } from './lib/toast'
import { Board } from './views/Board'
import { Journal } from './views/Journal'
import { Settings } from './views/Settings'
import { Trends } from './views/Trends'
import { Welcome } from './views/Welcome'

const TABS = [
  ['tableau', 'Tableau', LayoutDashboard], ['operations', 'Opérations', List],
  ['tendances', 'Tendances', ChartColumn], ['reglages', 'Réglages', Cog],
] as const
type Tab = (typeof TABS)[number][0]
const readTab = (): Tab => TABS.find(([id]) => `#${id}` === location.hash)?.[0] ?? 'tableau'

function useTheme() {
  const theme = useStore((s) => s.theme)
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'auto' && mq.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      // La barre d'état reste marine pendant l'écran d'ouverture (public/ouverture.js).
      if (document.documentElement.dataset.ouverture === 'visible') return
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0e1726' : '#ffffff')
    }
    apply()
    mq.addEventListener('change', apply)
    addEventListener('ouverture', apply)
    return () => { mq.removeEventListener('change', apply); removeEventListener('ouverture', apply) }
  }, [theme])
}

/** Reverrouille après une minute en arrière-plan ou cinq minutes sans activité. */
function useAutoLock(on: boolean) {
  useEffect(() => {
    if (!on) return
    let seen = Date.now()
    let hiddenAt = document.hidden ? seen : 0
    const active = () => { seen = Date.now() }
    const check = () => {
      if (document.hidden) { hiddenAt ||= Date.now(); return }
      if ((hiddenAt && Date.now() - hiddenAt > 60_000) || Date.now() - seen > 300_000) lockNow()
      hiddenAt = 0
    }
    const events = ['pointerdown', 'keydown', 'scroll'] as const
    events.forEach((e) => addEventListener(e, active, { passive: true }))
    document.addEventListener('visibilitychange', check)
    const timer = setInterval(check, 15_000)
    return () => {
      events.forEach((e) => removeEventListener(e, active))
      document.removeEventListener('visibilitychange', check)
      clearInterval(timer)
    }
  }, [on])
}

/** Placé avant la vue : elle garde le dernier mot si elle veut montrer un endroit précis. */
function ScrollTo({ y }: { y: number }) {
  useLayoutEffect(() => { scrollTo(0, y) }, [])
  return null
}

/** Onglet affiché. Chacun retrouve sa position ; le geste retour ferme d'abord la feuille ouverte. */
function useTab(month: string) {
  const [tab, setTab] = useState<Tab>(readTab)
  const places = useRef<Partial<Record<Tab, number>>>({})
  // Un autre mois, d'autres contenus : seules les positions du mois affiché comptent.
  useEffect(() => { places.current = {} }, [month])
  useEffect(() => {
    let current = readTab()
    let step = Number(history.state?.step ?? 0)
    let journal = useJournal.getState()
    history.scrollRestoration = 'manual'
    history.replaceState({ step }, '')
    const f = () => {
      const to = history.state?.step as number | undefined
      const dialogs = document.querySelectorAll('dialog[open]')
      if (to !== undefined && to < step && dialogs.length) {
        history.go(step - to)
        dialogs[dialogs.length - 1].dispatchEvent(new Event('cancel', { cancelable: true }))
        return
      }
      step = to ?? step + 1
      if (to === undefined) history.replaceState({ step }, '')
      const next = readTab()
      if (next === current) return
      places.current[current] = scrollY
      if (current === 'operations') journal = useJournal.getState()
      // Arrivée depuis un graphique avec un autre filtre : l'ancienne position ne veut plus rien dire.
      if (next === 'operations' && journal !== useJournal.getState()) places.current.operations = 0
      current = next
      setTab(next)
    }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return { tab, y: places.current[tab] ?? 0 }
}

export function App() {
  useTheme()
  const { status, enabled } = useLock()
  const disk = useDisk()
  const [loaded, setLoaded] = useState(useStore.persist.hasHydrated())
  const ready = useStore((s) => s.ready)
  const name = useStore((s) => s.name)
  const avatar = useStore((s) => s.avatar)
  const [month, setMonth] = useState(() => monthOf(today()))
  const { tab, y } = useTab(month)
  const [sheet, setSheet] = useState<SheetState>(null)
  const close = useCallback(() => setSheet(null), [])

  useAutoLock(enabled && status === 'open')
  useEffect(() => { void loadLock() }, [])
  // Rien de la saisie en cours ne réapparaît après un verrouillage.
  useEffect(() => { if (status === 'locked') setSheet(null) }, [status])
  useEffect(() => useStore.persist.onFinishHydration(() => setLoaded(true)), [])
  useEffect(() => { if (useStore.persist.hasHydrated()) setLoaded(true) }, [])
  useEffect(() => {
    if (!loaded || !ready) return
    let day = today()
    // Au retour dans l'app : enregistre les échéances et passe au nouveau mois si besoin.
    const wake = () => {
      if (document.hidden) return
      useStore.getState().sync()
      const t = today()
      if (monthOf(t) !== monthOf(day)) setMonth(monthOf(t))
      day = t
    }
    wake()
    document.addEventListener('visibilitychange', wake)
    const timer = setInterval(wake, 60_000)
    return () => { document.removeEventListener('visibilitychange', wake); clearInterval(timer) }
  }, [loaded, ready])
  // Le bouton de l'accueil est en bas de page : le tableau, lui, s'ouvre en haut.
  useLayoutEffect(() => { scrollTo(0, 0) }, [ready])

  useEffect(() => {
    if (!loaded || !ready || status !== 'open') return
    const f = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      const undo = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z'
      if (((e.ctrlKey || e.metaKey) && !undo) || e.altKey || e.repeat || el.closest('input, select, textarea') || document.querySelector('dialog[open]')) return
      const now = monthOf(today())
      // Touche physique : sur un clavier français, les chiffres du haut demandent Maj.
      const tabKey = TABS[Number(/^(?:Digit|Numpad)([1-4])$/.exec(e.code)?.[1]) - 1]
      const months = readTab() !== 'reglages'
      if (undo) { if (!undoLast()) return }
      else if (e.key.toLowerCase() === 'n') setSheet({ kind: 'tx' })
      else if (e.key.toLowerCase() === 'l') lockNow()
      else if (tabKey) location.hash = tabKey[0]
      else if (months && e.key === 'ArrowLeft') setMonth((m) => addMonths(m, -1))
      else if (months && e.key === 'ArrowRight') setMonth((m) => (m < now ? addMonths(m, 1) : m))
      else if (e.key === '/') { location.hash = 'operations'; setTimeout(() => document.getElementById('search')?.focus(), 60) }
      else return
      e.preventDefault()
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [loaded, ready, status])

  if (disk.loadFailed && (!loaded || status === 'loading')) return (
    <main className="mx-auto max-w-lg px-5 py-20">
      <h1 className="text-3xl font-extrabold">Tes données ne s’ouvrent pas</h1>
      <p className="mt-3 text-soft">Le stockage de l’appareil n’a pas répondu. Rien n’a été effacé.</p>
      <button className="btn btn-main mt-6" onClick={() => location.reload()}>Réessayer</button>
    </main>
  )
  if (!loaded || status === 'loading') return null
  if (status === 'locked') return <LockScreen />
  if (!ready) return <Welcome />

  return (
    <div className="lg:pl-52">
      <nav aria-label="Navigation" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-page pb-[env(safe-area-inset-bottom)] lg:inset-y-0 lg:right-auto lg:flex lg:w-52 lg:flex-col lg:overflow-y-auto lg:border-t-0 lg:bg-field lg:px-3.5 lg:py-7">
        <p className="mb-8 hidden items-center gap-2.5 px-2 font-display text-2xl font-extrabold tracking-tight lg:flex"><img src="./logo.svg" alt="" className="dark:ring-2 dark:ring-white/25 size-10 rounded-xl" />Épingle</p>
        <div className="mx-auto grid max-w-lg grid-cols-5 items-center lg:mx-0 lg:flex lg:max-w-none lg:flex-1 lg:flex-col lg:items-stretch lg:gap-1.5">
          {TABS.map(([id, label, Icon], i) => (
            <a key={id} href={`#${id}`} onClick={() => { if (tab === id) scrollTo(0, 0) }} title={`${label} (${i + 1})`} aria-current={tab === id ? 'page' : undefined}
              className={`flex min-h-15 flex-col items-center justify-center gap-0.5 text-[.7rem] font-semibold min-[360px]:text-xs lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-full lg:px-4 lg:text-base ${i > 1 ? 'order-3 lg:order-none' : ''} ${tab === id ? 'text-ink lg:bg-ink lg:text-page' : 'text-soft lg:hover:bg-page lg:hover:text-ink'}`}>
              <span className="panels-tab-icon"><Icon size={22} strokeWidth={tab === id ? 2.5 : 2} /></span>{label}
            </a>
          ))}
          <button className="btn btn-main panels-add order-2 mx-auto size-14 p-0! lg:order-none lg:mx-0 lg:mt-5 lg:h-13 lg:w-full" aria-label="Ajouter une opération" title="Ajouter (N)" onClick={() => setSheet({ kind: 'tx' })}>
            <Plus size={24} /><span className="hidden lg:inline">Ajouter</span>
          </button>
          <a href="#reglages" onClick={() => { if (tab === 'reglages') scrollTo(0, 0) }} className="mt-auto hidden min-h-14 items-center gap-3 rounded-full p-1.5 pr-4 font-semibold hover:bg-page lg:flex">
            <Avatar src={avatar} name={name} className="size-11 text-lg" /><span className="min-w-0 truncate">{name.trim() || 'Ton profil'}</span>
          </a>
          {enabled && <button className="btn hidden text-soft hover:bg-page hover:text-ink lg:flex" title="Verrouiller (L)" onClick={lockNow}><Lock size={18} />Verrouiller</button>}
        </div>
      </nav>
      <main className="mx-auto max-w-7xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-32 sm:px-8 lg:px-12 lg:pt-10 lg:pb-16">
        {disk.saveFailed && <p role="alert" className="mb-6 rounded-2xl bg-alert p-4 font-semibold text-page">Enregistrement impossible : tes derniers changements seront perdus à la fermeture. Libère de l’espace, puis fais une sauvegarde dans Réglages.</p>}
        <ScrollTo key={tab} y={y} />
        {tab === 'tableau' && <Board month={month} setMonth={setMonth} open={setSheet} />}
        {tab === 'operations' && <Journal month={month} setMonth={setMonth} open={setSheet} />}
        {tab === 'tendances' && <Trends month={month} setMonth={setMonth} open={setSheet} />}
        {tab === 'reglages' && <Settings />}
      </main>
      <Toaster />
      <Sheets sheet={sheet} open={setSheet} close={close} />
    </div>
  )
}

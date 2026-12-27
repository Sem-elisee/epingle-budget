import { ChartColumn, LayoutDashboard, List, Plus, Settings as Cog } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Toaster } from './components/Toaster'
import { Sheets, type SheetState } from './components/forms'
import { addMonths, monthOf, today } from './lib/dates'
import { useDisk, useStore } from './lib/store'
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
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#1c1024' : '#ffffff')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

export function App() {
  useTheme()
  const disk = useDisk()
  const [loaded, setLoaded] = useState(useStore.persist.hasHydrated())
  const ready = useStore((s) => s.ready)
  const [tab, setTab] = useState<Tab>(readTab)
  const [month, setMonth] = useState(() => monthOf(today()))
  const [sheet, setSheet] = useState<SheetState>(null)
  const close = useCallback(() => setSheet(null), [])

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
  useEffect(() => {
    const f = () => { setTab(readTab()); scrollTo(0, 0) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])

  useEffect(() => {
    if (!loaded || !ready) return
    const f = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || el.closest('input, select, textarea') || document.querySelector('dialog[open]')) return
      const now = monthOf(today())
      const tabKey = TABS[Number(e.key) - 1]
      if (e.key.toLowerCase() === 'n') setSheet({ kind: 'tx' })
      else if (tabKey) location.hash = tabKey[0]
      else if (e.key === 'ArrowLeft') setMonth((m) => addMonths(m, -1))
      else if (e.key === 'ArrowRight') setMonth((m) => (m < now ? addMonths(m, 1) : m))
      else if (e.key === '/') { location.hash = 'operations'; setTimeout(() => document.getElementById('search')?.focus(), 60) }
      else return
      e.preventDefault()
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [loaded, ready])

  if (disk.loadFailed && !loaded) return (
    <main className="mx-auto max-w-lg px-5 py-20">
      <h1 className="text-3xl font-extrabold">Tes données ne s’ouvrent pas</h1>
      <p className="mt-3 text-soft">Le stockage de l’appareil n’a pas répondu. Rien n’a été effacé.</p>
      <button className="btn btn-main mt-6" onClick={() => location.reload()}>Réessayer</button>
    </main>
  )
  if (!loaded) return null
  if (!ready) return <Welcome />

  return (
    <div className="lg:pl-52">
      <nav aria-label="Navigation" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-page pb-[env(safe-area-inset-bottom)] lg:inset-y-0 lg:right-auto lg:w-52 lg:border-t-0 lg:border-r lg:px-4 lg:py-7">
        <p className="mb-7 hidden px-3 font-display text-2xl font-extrabold tracking-tight lg:block">Épingle</p>
        <div className="mx-auto grid max-w-lg grid-cols-5 items-center lg:flex lg:flex-col lg:items-stretch lg:gap-1">
          {TABS.map(([id, label, Icon], i) => (
            <a key={id} href={`#${id}`} aria-current={tab === id ? 'page' : undefined}
              className={`flex min-h-15 flex-col items-center justify-center gap-1 text-[.7rem] font-semibold lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-full lg:px-4 lg:text-base ${i > 1 ? 'order-3 lg:order-none' : ''} ${tab === id ? 'text-ink lg:bg-ink lg:text-page' : 'text-soft lg:hover:bg-field'}`}>
              <Icon size={22} strokeWidth={tab === id ? 2.6 : 2} />{label}
            </a>
          ))}
          <button className="btn btn-main order-2 mx-auto size-13 p-0! lg:order-none lg:mx-0 lg:mt-5 lg:h-12 lg:w-full" aria-label="Ajouter une opération" title="Ajouter (N)" onClick={() => setSheet({ kind: 'tx' })}>
            <Plus size={24} /><span className="hidden lg:inline">Ajouter</span>
          </button>
        </div>
      </nav>
      <main className="mx-auto max-w-7xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-32 sm:px-8 lg:px-12 lg:pt-10 lg:pb-16">
        {disk.saveFailed && <p role="alert" className="mb-6 rounded-2xl bg-alert p-4 font-semibold text-page">Enregistrement impossible : tes derniers changements seront perdus à la fermeture. Libère de l’espace, puis fais une sauvegarde dans Réglages.</p>}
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

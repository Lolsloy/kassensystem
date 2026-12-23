import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { BarChart3, ClipboardList, CloudOff, Package, RefreshCw, ShoppingBasket, ShoppingCart, Store, TriangleAlert, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { forecasts } from './lib/stats'
import { setErrorHandler, useKasse } from './lib/store'
import { Artikel } from './pages/Artikel'
import { Bestellen } from './pages/Bestellen'
import { Bestellungen } from './pages/Bestellungen'
import { Einkauf } from './pages/Einkauf'
import { Kasse } from './pages/Kasse'
import { Schulden } from './pages/Schulden'
import { Stand } from './pages/Stand'
import { Start } from './pages/Start'
import { Statistik } from './pages/Statistik'
import { Zentrale } from './pages/Zentrale'
import { toast, Toasts } from './ui/base'
import { useOrderBell } from './ui/Orders'
import { Tour } from './ui/Tour'
import { Update } from './ui/Update'

const PAGES = [
  ['kasse', 'Kasse', ShoppingBasket, Kasse], ['bestellungen', 'Bestellt', ClipboardList, Bestellungen], ['artikel', 'Artikel', Package, Artikel], ['einkauf', 'Einkauf', ShoppingCart, Einkauf], ['statistik', 'Statistik', BarChart3, Statistik],
  ['schulden', 'Konten', Users, Schulden], ['stand', 'Stand', Store, Stand],
] as const
setErrorHandler(m => toast(m, { bad: true }))

export function App() {
  const { ready, meta, model, sync, pending } = useKasse()
  const read = () => location.hash.slice(1).split('/')[0] || 'kasse'
  const [page, setPage] = useState(read)
  useEffect(() => { const f = () => { setPage(read()); scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  useOrderBell()
  if (!ready) return null
  if (page === 'bestellen') return <MotionConfig reducedMotion="user"><Bestellen key={location.hash} stand={location.hash.split('/')[1] ?? ''} /><Update guest /><Toasts /></MotionConfig>
  const [id, , , Page] = PAGES.find(p => p[0] === page) ?? PAGES[0]
  const fresh = model.orders.filter(o => o.status === 'new').length
  const low = meta ? forecasts(model).filter(f => f.level === 'leer' || f.level === 'knapp').length : 0
  return (
    <MotionConfig reducedMotion="user">
      {page === 'zentrale' ? <Zentrale /> : !meta ? <Start /> : <div className="app">
        <nav aria-label="Bereiche">
          <div className="brand"><img src="icon.svg" alt="" /><b>{model.settings.name}</b></div>
          {PAGES.map(([p, label, Icon]) => (
            <a key={p} href={'#' + p} aria-current={p === id ? 'page' : undefined}>
              {p === id && <motion.i layoutId="nav" className="nav-on" transition={{ type: 'spring', stiffness: 480, damping: 36 }} />}
              <Icon size={22} /><span>{label}</span>{p === 'einkauf' && low > 0 && <em aria-label={`${low} Artikel fast leer`}>{low}</em>}{p === 'bestellungen' && fresh > 0 && <em aria-label={`${fresh} neue Bestellungen`}>{fresh}</em>}
            </a>
          ))}
          {sync !== 'local' && <div className={'sync ' + sync}>
            {sync === 'offline' ? <CloudOff size={16} /> : sync === 'locked' ? <TriangleAlert size={16} /> : <RefreshCw size={16} />}
            {sync === 'ok' ? 'Live' : sync === 'busy' ? 'Gleicht ab …' : sync === 'locked' ? 'Code geändert' : `Offline${pending ? ` (${pending} warten)` : ''}`}
          </div>}
        </nav>
        <AnimatePresence mode="wait" initial={false}>
          <motion.main key={id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}>
            {meta.demo && <a className="banner" href="#stand">Beispiel-Stand mit erfundenen Daten. Eigenen Stand eröffnen</a>}
            {sync === 'offline' && <p className="banner off" role="status">Kein Internet. Du kannst weiter verkaufen{pending ? `, ${pending} ${pending === 1 ? 'Eintrag wartet' : 'Einträge warten'}` : ''}. Andere Geräte sehen es, sobald du wieder online bist.</p>}
            {sync === 'locked' && id !== 'stand' && <a className="banner bad" href="#stand">Der Stand-Code gilt nicht mehr: Er wurde geändert oder der Stand gelöscht. Frag deinen Admin</a>}
            <Page />
          </motion.main>
        </AnimatePresence>
      </div>}
      {meta && page !== 'zentrale' && <Tour key={meta.standId} />}
      <Update />
      <Toasts />
    </MotionConfig>
  )
}

import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getSnapshot } from '../lib/store'
import { Pic } from './base'

interface Step { page?: string; at?: string; icon: string; title: string; text: string }
const STEPS: Step[] = [
  { icon: 'convenience-store', title: 'Willkommen an deinem Stand!', text: 'Ich zeige dir in einer Minute, wo alles ist.' },
  { page: 'kasse', at: '.awning', icon: 'label', title: 'Die Markise', text: 'Jede Bahn ist eine Kategorie. Tippe eine an, dann siehst du nur diese Artikel.' },
  { page: 'kasse', at: '.till .item, .till .empty', icon: 'hamburger', title: 'Antippen und verkaufen', text: 'Hier liegen deine Artikel. Ein Tipp legt einen auf den Bon, zwei Tipps legen zwei.' },
  { page: 'kasse', at: '.till aside .bon, .cartbar', icon: 'money-with-wings', title: 'Der Bon', text: 'Der Bon rechnet mit. Beim Kassieren zeigt er das Rückgeld, oder du buchst es auf das Konto einer Person. Am Handy erscheint er unten nach dem ersten Artikel.' },
  { page: 'kasse', at: '.till-tools', icon: 'ticket', title: 'Aktionen und Verkäufer', text: 'Plane hier, was wann günstiger ist. Daneben steht, wer gerade verkauft. Einen Rabatt von Hand gibst du direkt auf dem Bon.' },
  { page: 'bestellungen', at: 'nav a[href="#bestellungen"]', icon: 'shopping-bags', title: 'Bestellungen vom Handy', text: 'Schalte es ein und zeig Kunden den QR-Code. Was sie bestellen, siehst du hier sofort, das Älteste steht oben.' },
  { page: 'artikel', at: '.bar .btn.main', icon: 'package', title: 'Neue Artikel', text: 'Name, Preis und ein Icon oder eigenes Foto. Mit dem Einkaufspreis weiß die Kasse, was dir übrig bleibt.' },
  { page: 'einkauf', at: '.shop, .page .empty', icon: 'shopping-bags', title: 'Die Einkaufsliste', text: 'Die Kasse lernt aus jedem Verkaufstag. Hier steht, was fertig ist, was bald fertig ist und was sich noch lohnt. Ketchup, Mehl und Ähnliches schreibst du selbst dazu.' },
  { page: 'statistik', at: '.hero > div:first-child, .page .empty', icon: 'star', title: 'Dein Plus', text: 'Hier siehst du, was der Tag gebracht hat, was am besten läuft und wann am meisten los ist.' },
  { page: 'schulden', at: '.btn.plus', icon: 'red-heart', title: 'Konten für Stammgäste', text: 'Wer vorher einzahlt, hat Guthaben. Wer später zahlt, hat Schulden. Tippe auf das Plus, dann Name und Betrag eintragen.' },
  { page: 'stand', at: 'nav a[href="#stand"]', icon: 'teddy-bear', title: 'Helfer dazuholen', text: 'Unter „Stand“ findest du den Code für andere Geräte, das Tagesziel und die Tage, an denen du offen hast. Die Tour kannst du dort noch mal starten.' },
  { icon: 'party-popper', title: 'Das war’s, viel Erfolg!', text: 'Jetzt gehört der Stand dir.' },
]
const KEY = 'kasse-tour'
let on = false
const subs = new Set<() => void>()
const set = (v: boolean) => { on = v; subs.forEach(f => f()) }
export const startTour = () => set(true)

export function Tour() {
  const open = useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => on)
  // Beim ersten Mal auf diesem Gerät von selbst starten
  useEffect(() => { if (!localStorage.getItem(KEY)) { const t = setTimeout(startTour, 700); return () => clearTimeout(t) } }, [])
  // Wird der Stand verlassen, endet auch die Tour
  useEffect(() => () => set(false), [])
  return <AnimatePresence>{open && <Guide key="tour" />}</AnimatePresence>
}

interface Box { x: number; y: number; w: number; h: number }
function Guide() {
  const [n, setN] = useState(0), [box, setBox] = useState<Box | null>(null), [cardH, setCardH] = useState(220)
  const card = useRef<HTMLDivElement>(null), next = useRef<HTMLButtonElement>(null)
  const still = useReducedMotion()
  const step = STEPS[n], last = n === STEPS.length - 1
  const vw = document.documentElement.clientWidth, vh = innerHeight

  const end = () => {
    localStorage.setItem(KEY, '1')
    location.hash = getSnapshot().model.items.length ? 'kasse' : 'artikel'
    set(false)
  }
  const go = (d: number) => { if (n + d >= STEPS.length) end(); else if (n + d >= 0) setN(n + d) }

  useEffect(() => { // der Rest der Seite ist währenddessen nicht bedienbar
    const app = document.querySelector<HTMLElement>('.app')
    if (app) app.inert = true
    return () => { if (app) app.inert = false }
  }, [])
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') end(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1) }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  })
  useEffect(() => { next.current?.focus({ preventScroll: true }) }, [n])
  useLayoutEffect(() => { if (card.current) setCardH(card.current.offsetHeight) }, [n, vw])

  useEffect(() => { // dem Ziel folgen, auch wenn Seite oder Fenster sich noch bewegen
    if (step.page && location.hash.slice(1) !== step.page) location.hash = step.page
    if (!step.at) { setBox(null); return }
    let raf = 0, seen: Element | null = null, old = ''
    const t0 = performance.now()
    const follow = () => {
      raf = requestAnimationFrame(follow)
      // erst suchen, wenn die richtige Seite da ist
      const ready = document.querySelector('nav [aria-current]')?.getAttribute('href') === '#' + step.page && performance.now() - t0 > 320
      const el = ready ? [...document.querySelectorAll(step.at!)].find(e => e.getBoundingClientRect().width > 0) : undefined
      if (!el) { if (performance.now() - t0 > 900 && old !== 'none') { old = 'none'; setBox(null) } return }
      if (el !== seen) { seen = el; if (el.getBoundingClientRect().height < innerHeight * 0.7) el.scrollIntoView({ block: 'center' }) }
      const r = el.getBoundingClientRect(), p = 8
      const x = Math.max(4, r.left - p), y = Math.max(4, r.top - p)
      const b = { x, y, w: Math.min(document.documentElement.clientWidth - 4, r.right + p) - x, h: Math.min(innerHeight - 4, r.bottom + p) - y }
      const k = Object.values(b).map(Math.round).join()
      if (k !== old) { old = k; setBox(b) }
    }
    follow()
    return () => cancelAnimationFrame(raf)
  }, [n])

  const W = Math.min(380, vw - 24), gap = 18
  const clamp = (v: number, hi: number) => Math.max(12, Math.min(v, hi))
  let pos = { left: (vw - W) / 2, top: (vh - cardH) / 2 }
  if (box) {
    const left = clamp(box.x + box.w / 2 - W / 2, vw - W - 12), mid = clamp(box.y + box.h / 2 - cardH / 2, vh - cardH - 12)
    if (box.y + box.h + gap + cardH < vh) pos = { left, top: box.y + box.h + gap }
    else if (box.y - gap - cardH > 0) pos = { left, top: box.y - gap - cardH }
    else if (box.x - gap - W > 0) pos = { left: box.x - gap - W, top: mid }
    else if (box.x + box.w + gap + W < vw) pos = { left: box.x + box.w + gap, top: mid }
    else pos = { left, top: vh - cardH - 12 }
  }
  const glide = still ? { duration: 0 } : { type: 'spring' as const, stiffness: 170, damping: 24 }
  const light = box ? { left: box.x, top: box.y, width: box.w, height: box.h } : { left: vw / 2, top: vh / 2, width: 0, height: 0 }
  return (
    <motion.div className="tour" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="tour-light" initial={false} animate={light} transition={glide}>{box && <i key={n} />}</motion.div>
      <motion.div ref={card} className="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" style={{ width: W }} initial={false} animate={pos} transition={glide}>
        <motion.div key={n} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: still ? 0 : 0.08 }}>
          <motion.div className="tour-pic" initial={{ scale: 0.3, rotate: -25 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 11, delay: 0.1 }}><Pic look={{ icon: step.icon }} name="" size={58} /></motion.div>
          <h2 id="tour-title">{step.title}</h2>
          <p>{step.text}</p>
        </motion.div>
        <div className="tour-bar" role="img" aria-label={`Schritt ${n + 1} von ${STEPS.length}`}>{STEPS.map((_, i) => <motion.i key={i} initial={false} animate={{ width: i === n ? 24 : 8, opacity: i <= n ? 1 : 0.35 }} />)}</div>
        <div className="actions">
          {!last && <button className="btn quiet skip" onClick={end}>Überspringen</button>}
          {n > 0 && !last && <button className="btn" onClick={() => go(-1)}>Zurück</button>}
          <button ref={next} className="btn main" onClick={() => go(1)}>{n === 0 ? 'Los geht’s' : last ? 'Loslegen' : 'Weiter'}</button>
        </div>
        {last && !still && Array.from({ length: 22 }, (_, i) => <motion.i key={i} className="bit" initial={{ x: 0, y: 0, opacity: 1 }} animate={{ x: Math.cos(i * 0.2856) * (150 + i % 4 * 35), y: Math.sin(i * 0.2856) * (120 + i % 3 * 40), opacity: 0, rotate: i * 70 }} transition={{ duration: 1.3, ease: 'easeOut', delay: 0.2 }} style={{ background: ['var(--sun)', 'var(--good)', 'var(--berry)'][i % 3] }} />)}
      </motion.div>
    </motion.div>
  )
}

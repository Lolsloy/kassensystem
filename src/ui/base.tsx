import { AnimatePresence, animate, motion } from 'motion/react'
import { X } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Look } from '../lib/types'

// Icons, die es nicht mehr gibt: Artikel von früher bekommen ein passendes neues.
const MOVED: Record<string, string> = { 'tumbler-glass': 'cup-with-straw', 'tropical-drink': 'limonade', 'beer-mug': 'cup-with-straw', 'clinking-beer-mugs': 'cup-with-straw', 'wine-glass': 'beverage-box', 'cocktail-glass': 'limonade', 'bottle-with-popping-cork': 'beverage-box', bacon: 'cut-of-meat', 'christmas-tree': 'star' }

export function Pic({ look, name, size = 48, color }: { look?: Look; name: string; size?: number; color?: string }) {
  const style = { '--s': size + 'px', '--c': color ?? 'var(--good)' } as CSSProperties
  if (look?.image) return <img className={look.cut ? 'pic' : 'pic photo'} style={style} src={look.image} alt="" draggable={false} />
  if (look?.icon) return <img className="pic" style={style} src={`icons/${MOVED[look.icon] ?? look.icon}.svg`} alt="" draggable={false} />
  const words = name.trim().split(/\s+/)
  return <span className="pic word" style={style} aria-hidden>{(words.length > 1 ? words[0][0] + words[1][0] : name.trim().slice(0, 2)).toUpperCase()}</span>
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  return createPortal(<AnimatePresence>{open && <Dialog key="d" {...{ onClose, title, wide }}>{children}</Dialog>}</AnimatePresence>, document.body)
}
function Dialog({ onClose, title, children, wide }: { onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal() }, [])
  return (
    <motion.dialog ref={ref} className="scrim" aria-label={title} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
      onCancel={e => { if (e.target === e.currentTarget) { e.preventDefault(); onClose() } }}
      onPointerDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <motion.div className={'sheet' + (wide ? ' wide' : '')} initial={{ y: 60, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 40 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
        <header><h2>{title}</h2><button type="button" className="round" onClick={onClose} aria-label="Schließen"><X size={20} /></button></header>
        <div className="sheet-body">{children}</div>
      </motion.div>
    </motion.dialog>
  )
}

interface ToastT { id: number; text: string; bad?: boolean; undo?: () => void }
let toastNow: ToastT | null = null, toastTimer = 0
const toastSubs = new Set<() => void>()
const setToast = (t: ToastT | null) => { toastNow = t; toastSubs.forEach(f => f()) }
export function toast(text: string, o: { bad?: boolean; undo?: () => void } = {}) {
  clearTimeout(toastTimer)
  setToast({ id: Date.now() + Math.random(), text, ...o })
  toastTimer = window.setTimeout(() => setToast(null), o.undo || o.bad ? 6000 : 2800)
}
export function Toasts() {
  const t = useSyncExternalStore(f => { toastSubs.add(f); return () => { toastSubs.delete(f) } }, () => toastNow)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { // Popover, damit die Meldung auch über offenen Fenstern liegt
    const p = ref.current
    if (t && p?.showPopover) { if (p.matches(':popover-open')) p.hidePopover(); p.showPopover() }
  }, [t])
  return (
    <div ref={ref} popover="manual" className="toasts" role="status">
      <AnimatePresence mode="popLayout">
        {t && <motion.div key={t.id} className={'toast' + (t.bad ? ' bad' : '')} initial={{ y: 50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0, y: 20 }}>
          {t.text}{t.undo && <button onClick={() => { t.undo!(); setToast(null) }}>Rückgängig</button>}
        </motion.div>}
      </AnimatePresence>
    </div>
  )
}

/** Zahl, die zum neuen Wert hochzählt. */
export function Count({ value, format }: { value: number; format: (n: number) => string }) {
  const [v, set] = useState(value)
  const last = useRef(0)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { set(value); return }
    const a = animate(last.current, value, { duration: 0.7, ease: [0.2, 0.8, 0.2, 1], onUpdate: n => { last.current = n; set(Math.round(n)) } })
    return () => a.stop()
  }, [value])
  return <>{format(v)}</>
}

export function Seg<T extends string | number>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: [T, ReactNode][]; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>
          {v === value && <motion.span layoutId={'seg' + label} className="seg-on" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}<span>{l}</span>
        </button>
      ))}
    </div>
  )
}
export const Field = ({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: ReactNode }) => (
  <label className="field"><span>{label}</span>{children}{error ? <small className="err">{error}</small> : hint && <small>{hint}</small>}</label>
)
export const Empty = ({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) => (
  <motion.div className="empty" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}><Pic look={{ icon }} name="" size={76} /><h3>{title}</h3>{children}</motion.div>
)
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, set] = useState(0)
  useEffect(() => {
    const o = new ResizeObserver(e => set(e[0].contentRect.width))
    o.observe(ref.current!)
    return () => o.disconnect()
  }, [])
  return [ref, w] as const
}

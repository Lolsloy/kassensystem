import { AnimatePresence, motion } from 'motion/react'
import { BellRing, ChefHat, HandCoins, PackageCheck, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { money, time } from '../lib/format'
import { heavy, type Model } from '../lib/model'
import { add, patch, remove, useKasse } from '../lib/store'
import type { Order, OrderStatus, With } from '../lib/types'
import { toast } from './base'

export const STATUS: Record<OrderStatus, string> = { new: 'Neu', making: 'In Bearbeitung', ready: 'Fertig', done: 'Abgeholt', no: 'Abgelehnt', cancel: 'Abgesagt' }
export const isOpen = (o: Order) => o.status === 'new' || o.status === 'making' || o.status === 'ready'

let audio: AudioContext | null = null
/** Zwei kurze Töne. Der Browser erlaubt das erst, nachdem jemand auf die Seite getippt hat. */
export function ding() {
  try {
    audio ??= new AudioContext(); audio.resume()
    ;[880, 1175].forEach((f, i) => { const o = audio!.createOscillator(), g = audio!.createGain(), t = audio!.currentTime + i * 0.16; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35); o.connect(g).connect(audio!.destination); o.start(t); o.stop(t + 0.36) })
    navigator.vibrate?.([120, 60, 120])
  } catch { /* ohne Ton geht es auch */ }
}

/** Meldet neue Bestellungen, egal welche Seite offen ist. Was beim Öffnen schon da war, bleibt still. */
export function useOrderBell() {
  const { model: m, meta, sync } = useKasse(), seen = useRef<{ stand: string; ids: Set<string> } | null>(null)
  useEffect(() => {
    if (!meta) { seen.current = null; return }
    const fresh = m.orders.filter(o => o.status === 'new')
    if (seen.current?.stand !== meta.standId) { if (sync === 'ok') seen.current = { stand: meta.standId, ids: new Set(m.orders.map(o => o.id)) }; return }
    const news = fresh.filter(o => !seen.current!.ids.has(o.id))
    m.orders.forEach(o => seen.current!.ids.add(o.id))
    if (news.length) { ding(); toast(news.length === 1 ? `Neue Bestellung von ${news[0].name}` : `${news.length} neue Bestellungen`) }
  }, [m, meta, sync])
}

export function setStatus(o: With<Order>, status: OrderStatus, seller?: string) {
  const old = o.status
  patch('order', o.id, { status, at: { ...o.at, [status]: Date.now() }, ...(seller && !o.seller ? { seller } : {}) })
  if (status === 'no') patch('sale', o.saleId, { void: true })
  toast(`Bestellung ${o.no}: ${STATUS[status]}`, { undo: () => { patch('order', o.id, { status: old, at: o.at, seller: o.seller }); if (status === 'no') patch('sale', o.saleId, { void: false }) } })
}
function pay(o: With<Order>, seller?: string) {
  const d = add('debt', { personId: o.personId, amount: -o.total, ts: Date.now(), note: `Bestellung ${o.no} bezahlt`, ...(seller ? { seller } : {}) })
  patch('order', o.id, { paid: true })
  toast(`${o.name} hat ${money(o.total)} bezahlt`, { undo: () => { remove(d); patch('order', o.id, { paid: false }) } })
}

const waited = (ms: number) => { const n = Math.max(0, Math.floor(ms / 60000)); return n < 1 ? 'gerade eben' : n < 60 ? `seit ${n} Min.` : `seit ${Math.floor(n / 60)} Std.` }
export function OrderList({ orders, now, seller, m, where, onPerson }: { onPerson?: (id: string) => void; orders: With<Order>[]; now: number; seller?: string; m?: Model; where?: (o: With<Order>) => string }) {
  return <ul className="orders"><AnimatePresence initial={false} mode="popLayout">{orders.map(o => { const min = (now - o.ts) / 60000, bal = m?.balance.get(m.people.find(p => p.id === o.personId || p.also?.includes(o.personId))?.id ?? o.personId) ?? 0
    return <motion.li key={o.id} layout initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, x: 60, transition: { duration: 0.15 } }} transition={{ type: 'spring', stiffness: 380, damping: 32 }} className={'card order ' + o.status}>
      <div className="card-head"><div><h3>{onPerson ? <button className="plain namelink" onClick={() => onPerson(o.personId)}>{o.name}</button> : o.name}</h3><small>Nr. {o.no}, {time(o.ts)}{where && `, ${where(o)}`}</small></div><div className="ostate"><span className={'badge ' + o.status}>{STATUS[o.status]}</span>{isOpen(o) && <small className={o.status !== 'ready' && min >= 10 ? 'late' : ''}>{waited(now - o.ts)}</small>}</div></div>
      <ul className="what">{o.lines.map((l, i) => <li key={i}><b>{l.qty}×</b> {l.name}</li>)}</ul>
      {o.note && <p className="onote">{o.note}</p>}
      <div className="card-head"><span><b>{money(o.total)}</b> <small>{o.paid ? 'bezahlt' : 'aufs Konto'}</small></span>{m && heavy(bal, m.settings.limit) && <span className="mark">{money(bal)} Schulden</span>}</div>
      {m && <div className="actions">
        {(o.status === 'new' || o.status === 'making') && <button className="btn danger" onClick={() => setStatus(o, 'no', seller)}><X size={18} />Ablehnen</button>}
        {!o.paid && (o.status === 'ready' || o.status === 'done') && <button className="btn" onClick={() => pay(o, seller)}><HandCoins size={18} />Hat bezahlt</button>}
        {o.status === 'new' && <button className="btn main" onClick={() => setStatus(o, 'making', seller)}><ChefHat size={18} />In Bearbeitung</button>}
        {o.status === 'making' && <button className="btn main" onClick={() => setStatus(o, 'ready', seller)}><BellRing size={18} />Fertig</button>}
        {o.status === 'ready' && <button className="btn main" onClick={() => setStatus(o, 'done', seller)}><PackageCheck size={18} />Abgeholt</button>}
      </div>}
    </motion.li> })}</AnimatePresence></ul>
}

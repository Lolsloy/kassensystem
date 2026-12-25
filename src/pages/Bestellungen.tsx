import { useState } from 'react'
import { dayStart } from '../lib/stats'
import { search } from '../lib/search'
import { cloud, patch, useKasse } from '../lib/store'
import { Empty, Modal, Seg } from '../ui/base'
import { useNow } from '../ui/Offers'
import { isOpen, OrderList } from '../ui/Orders'
import { PayOrder } from '../ui/PayOrder'
import { ShopLink } from '../ui/ShopLink'
import type { Order, With } from '../lib/types'
import { PersonView } from './Schulden'
import { QrCode, Search, X } from 'lucide-react'

const KEY = 'kasse-bestell-folge'
export function Bestellungen() {
  const { model: m, meta } = useKasse(), now = useNow()
  const [first, setFirst] = useState<'old' | 'new'>(() => (localStorage.getItem(KEY) === 'new' ? 'new' : 'old')), [link, setLink] = useState(false), [q, setQ] = useState(''), [who, setWho] = useState<string | null>(null), [paying, onPay] = useState<With<Order> | null>(null)
  const on = !!m.settings.orders, can = !!cloud && !meta!.demo
  const turn = (orders: boolean) => patch('settings', meta!.standId, { orders })
  const today = m.orders.filter(o => isOpen(o) || o.ts >= dayStart(Date.now())), find = q.trim()
  // Erst nach dem Namen, sonst nach Nummer und Artikeln
  const byName = search(today, find, o => o.name), hits = new Set((byName.length ? byName : search(today, find, o => `${o.no} ${o.lines.map(l => l.name).join(' ')}`)).map(o => o.id)), all = today.filter(o => hits.has(o.id))
  const sort = (l: typeof m.orders) => (first === 'old' ? l : [...l].reverse())
  const todo = sort(all.filter(o => o.status === 'new' || o.status === 'making')), ready = sort(all.filter(o => o.status === 'ready'))
  const past = all.filter(o => !isOpen(o)).reverse()
  const seller = meta!.seller, person = m.people.find(p => p.id === who), onPerson = (id: string) => setWho(m.people.find(p => p.id === id)?.id ?? null)
  return <div className="page narrow">
    <div className="bar"><h1>Bestellungen</h1>{on && can && <button className="btn main" onClick={() => setLink(true)}><QrCode size={18} />Link für Kunden</button>}</div>
    {!can ? <Empty icon="shopping-bags" title="Kunden bestellen am Handy"><p>Das geht mit deinem eigenen Stand, im Beispiel nicht.</p></Empty> : <>
      <label className="check card row"><input type="checkbox" checked={on} onChange={e => turn(e.target.checked)} /><span><b>Kunden dürfen bestellen</b><br /><small>{on ? 'Jeder mit dem Link kann bestellen. Bei zu viel Andrang hier kurz ausschalten.' : 'Schalte es ein, dann bekommst du einen Link und einen QR-Code.'}</small></span></label>
      {today.length > 0 && <div className="search"><Search size={18} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Bestellung suchen, z. B. Name" aria-label="Bestellung suchen" />{q && <button aria-label="Suche löschen" onClick={() => setQ('')}><X size={18} /></button>}</div>}
      {find && !all.length && <Empty icon="label" title={`Keine Bestellung zu „${find}“`}><p>Gesucht wird in allen offenen und in den heutigen.</p></Empty>}
      {todo.length + ready.length > 1 && <Seg label="Reihenfolge" value={first} onChange={v => { setFirst(v); localStorage.setItem(KEY, v) }} options={[['old', 'Älteste oben'], ['new', 'Neueste oben']]} />}
      {!todo.length && !ready.length && !find && on && <Empty icon="shopping-bags" title="Gerade ist nichts offen"><p>Neue Bestellungen erscheinen hier von selbst, mit einem Ton.</p></Empty>}
      {!!todo.length && <><h2>Zu machen ({todo.length})</h2><OrderList orders={todo} {...{ now, seller, m, onPerson, onPay }} /></>}
      {!!ready.length && <><h2>Wartet auf Abholung ({ready.length})</h2><OrderList orders={ready} {...{ now, seller, m, onPerson, onPay }} /></>}
      {!!past.length && <details key={find ? 'such' : 'alle'} open={!!find}><summary>Heute erledigt ({past.length})</summary><OrderList orders={past} {...{ now, seller, m, onPerson, onPay }} /></details>}
    </>}
    <Modal open={!!person} onClose={() => setWho(null)} title={person?.name ?? ''}>{person && <PersonView id={person.id} onDone={() => setWho(null)} />}</Modal>
    <Modal open={!!paying} onClose={() => onPay(null)} title="Bezahlen">{paying && <PayOrder key={paying.id} order={paying} onDone={() => onPay(null)} />}</Modal>
    <Modal open={link} onClose={() => setLink(false)} title="Link für Kunden"><ShopLink stand={meta!.standId} name={m.settings.name} /></Modal>
  </div>
}

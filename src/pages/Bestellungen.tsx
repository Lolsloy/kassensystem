import { useState } from 'react'
import { dayStart } from '../lib/stats'
import { cloud, patch, useKasse } from '../lib/store'
import { Empty, Modal, Seg } from '../ui/base'
import { useNow } from '../ui/Offers'
import { OrderList } from '../ui/Orders'
import { ShopLink } from '../ui/ShopLink'
import { QrCode } from 'lucide-react'

const KEY = 'kasse-bestell-folge'
export function Bestellungen() {
  const { model: m, meta } = useKasse(), now = useNow()
  const [first, setFirst] = useState<'old' | 'new'>(() => (localStorage.getItem(KEY) === 'new' ? 'new' : 'old')), [link, setLink] = useState(false)
  const on = !!m.settings.orders, can = !!cloud && !meta!.demo
  const turn = (orders: boolean) => patch('settings', meta!.standId, { orders })
  const sort = (l: typeof m.orders) => (first === 'old' ? l : [...l].reverse())
  const todo = sort(m.orders.filter(o => o.status === 'new' || o.status === 'making')), ready = sort(m.orders.filter(o => o.status === 'ready'))
  const past = m.orders.filter(o => !['new', 'making', 'ready'].includes(o.status) && o.ts >= dayStart(Date.now())).reverse()
  const seller = meta!.seller
  return <div className="page narrow">
    <div className="bar"><h1>Bestellungen</h1>{on && can && <button className="btn main" onClick={() => setLink(true)}><QrCode size={18} />Link für Kunden</button>}</div>
    {!can ? <Empty icon="shopping-bags" title="Kunden bestellen am Handy"><p>Das geht mit deinem eigenen Stand, im Beispiel nicht.</p></Empty> : <>
      <label className="check card row"><input type="checkbox" checked={on} onChange={e => turn(e.target.checked)} /><span><b>Kunden dürfen bestellen</b><br /><small>{on ? 'Jeder mit dem Link kann bestellen. Bei zu viel Andrang hier kurz ausschalten.' : 'Schalte es ein, dann bekommst du einen Link und einen QR-Code.'}</small></span></label>
      {todo.length + ready.length > 1 && <Seg label="Reihenfolge" value={first} onChange={v => { setFirst(v); localStorage.setItem(KEY, v) }} options={[['old', 'Älteste oben'], ['new', 'Neueste oben']]} />}
      {!todo.length && !ready.length && on && <Empty icon="shopping-bags" title="Gerade ist nichts offen"><p>Neue Bestellungen erscheinen hier von selbst, mit einem Ton.</p></Empty>}
      {!!todo.length && <><h2>Zu machen ({todo.length})</h2><OrderList orders={todo} {...{ now, seller, m }} /></>}
      {!!ready.length && <><h2>Wartet auf Abholung ({ready.length})</h2><OrderList orders={ready} {...{ now, seller, m }} /></>}
      {!!past.length && <details><summary>Heute erledigt ({past.length})</summary><OrderList orders={past} {...{ now, seller, m }} /></details>}
    </>}
    <Modal open={link} onClose={() => setLink(false)} title="Link für Kunden"><ShopLink stand={meta!.standId} name={m.settings.name} /></Modal>
  </div>
}

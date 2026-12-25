import { WalletCards } from 'lucide-react'
import { useState } from 'react'
import { money, parseMoney } from '../lib/format'
import { add, patch, remove, useKasse } from '../lib/store'
import type { Order, With } from '../lib/types'
import { toast } from './base'
import { KeepChange, notesFor, state, type Kept } from './KeepChange'

/** Kunde zahlt bei der Abholung. Die Bestellung steht schon auf dem Konto, hier kommt das Geld dagegen. */
export function PayOrder({ order: o, onDone }: { order: With<Order>; onDone: () => void }) {
  const { model: m, meta } = useKasse(), seller = meta?.seller ? { seller: meta.seller } : {}
  const [given, setGiven] = useState(''), [done, setDone] = useState<{ debt: string; back: number; kept?: Kept } | null>(null), [keep, setKeep] = useState(false)
  const got = parseMoney(given), total = o.total, person = m.people.find(p => p.id === o.personId || p.also?.includes(o.personId))
  const undo = (ids: string[]) => { remove(...ids); patch('order', o.id, { paid: false }) }
  const finish = (back = 0) => {
    if (m.orders.find(x => x.id === o.id)?.paid) { toast('Diese Bestellung ist schon bezahlt', { bad: true }); return onDone() } // anderes Gerät war schneller
    const debt = add('debt', { personId: o.personId, amount: -total, ts: Date.now(), note: `Bestellung ${o.no} bezahlt`, ...seller })
    patch('order', o.id, { paid: true })
    if (back > 0) return setDone({ debt, back })
    toast(`${o.name} hat ${money(total)} bezahlt`, { undo: () => undo([debt]) })
    onDone()
  }
  if (done && keep && person) return <KeepChange change={done.back} person={person} onBack={() => setKeep(false)} onDone={kept => { setDone({ ...done, kept }); setKeep(false) }} />
  if (done) return <div className="done">
    <p>{done.kept ? 'Gib bar zurück' : 'Rückgeld'}</p><strong>{money(done.back - (done.kept?.amount ?? 0))}</strong>
    {done.kept && <p>{money(done.kept.amount)} für {done.kept.name} gutgeschrieben. Jetzt: {state(done.kept.after)}.</p>}
    <button autoFocus className="btn main big" onClick={onDone}>Fertig</button>
    {!done.kept && person && <button className="btn" onClick={() => setKeep(true)}><WalletCards size={18} />Rest als Guthaben behalten</button>}
    <button className="link" onClick={() => { undo([done.debt, ...(done.kept?.ids ?? [])]); toast('Zahlung zurückgenommen'); onDone() }}>Rückgängig machen</button>
  </div>
  return <div className="pay">
    <div className="pay-sum"><span>{o.name}, Bestellung {o.no}</span><strong>{money(total)}</strong></div>
    <button className="btn main big" onClick={() => finish()}>{m.settings.change === false ? 'Hat bezahlt' : 'Passend bezahlt'}</button>
    {m.settings.change !== false && <><p className="or">oder gegeben</p>
      <div className="notes">{notesFor(total).map(n => <button key={n} className="note" onClick={() => finish(n - total)}><b>{money(n, n % 100 === 0)}</b><small>zurück {money(n - total)}</small></button>)}</div>
      <form className="inline" onSubmit={e => { e.preventDefault(); if (got !== null && got >= total) finish(got - total) }}>
        <input inputMode="decimal" value={given} onChange={e => setGiven(e.target.value)} placeholder="Anderer Betrag" aria-label="Gegebener Betrag" />
        <button className="btn" disabled={got === null || got < total}>{got !== null && got >= total ? `Zurück ${money(got - total)}` : got !== null ? `Es fehlen ${money(total - got)}` : 'Rückgeld'}</button>
      </form></>}
  </div>
}

import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { date, money, time } from '../lib/format'
import { after, summary, type Entry } from '../lib/history'
import { Seg } from './base'
import { STATUS } from './Orders'

type Show = 'all' | 'buy' | 'pay'
/** Verlauf einer Person, nach Tagen sortiert. Für Kunden, Verkäufer und Admin gleich. */
export function History({ list, balance, fmt = money, onDelete }: { list: Entry[]; balance: number; fmt?: (c: number) => string; onDelete?: (id: string) => void }) {
  const [show, setShow] = useState<Show>('all'), [many, setMany] = useState(30)
  const then = after(list, balance), hits = list.filter(e => show === 'all' || (show === 'pay') === (e.type === 'debt')), shown = hits.slice(0, many)
  const state = (b: number) => (b > 0 ? `danach ${fmt(b)} Schulden` : b < 0 ? `danach ${fmt(-b)} Guthaben` : 'danach ausgeglichen')
  const days: [string, Entry[]][] = []
  for (const e of shown) { const d = date(e.ts), last = days.at(-1); if (last?.[0] === d) last[1].push(e); else days.push([d, [e]]) }
  return <div className="history">
    {list.length > 0 && <Seg label="Verlauf" value={show} onChange={v => { setShow(v); setMany(30) }} options={[['all', 'Alles'], ['buy', 'Bestellt'], ['pay', 'Bezahlt']]} />}
    {!hits.length && <p className="muted">Noch keine Einträge.</p>}
    {days.map(([day, es]) => <section key={es[0].id}><h4>{day}</h4><ul className="rows log">{es.map(e => { const void_ = e.status === 'no' || e.status === 'cancel'
      return <li key={e.id}><div className="grow"><b>{e.type === 'debt' ? e.note || (e.amount < 0 ? 'Eingezahlt' : 'Aufgeschrieben') : (e.lines ?? []).map(l => `${l.qty}× ${l.name}`).join(', ')}</b>
        {e.type === 'order' && e.note && <small>„{e.note}“</small>}
        <small>{time(e.ts)}{e.type === 'order' && `, Bestellung ${e.no}: ${STATUS[e.status!]}`}{!void_ && `, ${state(then.get(e.id)!)}`}</small></div>
        <strong className={void_ ? '' : e.amount > 0 ? 'owe' : 'paid'}>{void_ ? <s>{fmt(e.total ?? 0)}</s> : `${e.amount > 0 ? '+' : '−'}${fmt(Math.abs(e.amount))}`}</strong>
        {onDelete && e.type === 'debt' && <button className="round" aria-label="Eintrag löschen" onClick={() => onDelete(e.id)}><Trash2 size={16} /></button>}</li> })}</ul></section>)}
    {hits.length > many && <button className="btn" onClick={() => setMany(many + 50)}>Mehr anzeigen</button>}
  </div>
}
export function Facts({ list, fmt = money }: { list: Entry[]; fmt?: (c: number) => string }) {
  const s = summary(list)
  return <dl className="facts"><div><dt>Einkäufe</dt><dd>{s.count}</dd></div><div><dt>Gekauft für</dt><dd>{fmt(s.spent)}</dd></div><div><dt>Eingezahlt</dt><dd>{fmt(s.paid)}</dd></div></dl>
}

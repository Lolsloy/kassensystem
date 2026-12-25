import { useState } from 'react'
import { money, parseMoney, same } from '../lib/format'
import { search } from '../lib/search'
import { add, useKasse } from '../lib/store'
import { Field } from './base'

export const state = (b: number) => (b < 0 ? `${money(-b)} Guthaben` : b > 0 ? `${money(b)} Schulden` : money(0))
/** Womit bezahlt jemand wohl? Der nächste runde Betrag und die Scheine darüber. */
export const notesFor = (total: number) => [...new Set([500, 1000, 2000, 5000, 10000].flatMap(n => (n > total ? [n] : Math.ceil(total / n) * n > total ? [Math.ceil(total / n) * n] : [])))].sort((a, b) => a - b).slice(0, 5)

export interface Kept { amount: number; name: string; after: number; ids: string[] /* zum Zurücknehmen */ }
/** Rückgeld ganz oder zum Teil aufs Konto schreiben: 8 € zurück, 4 € bar, 4 € Guthaben. */
export function KeepChange({ change, person, onBack, onDone }: { change: number; person?: { id: string; name: string } /* steht schon fest, z. B. bei einer Bestellung */; onBack: () => void; onDone: (k: Kept) => void }) {
  const { model: m, meta } = useKasse()
  const [cash, setCash] = useState(''), [first, setFirst] = useState(''), [last, setLast] = useState('')
  const bar = cash.trim() ? parseMoney(cash) : 0, ok = bar !== null && bar >= 0 && bar < change, rest = ok ? change - bar : 0
  const name = `${first} ${last}`.trim().replace(/\s+/g, ' '), known = person ?? m.people.find(p => same(p.name, name)), b = known ? m.balance.get(known.id) ?? 0 : 0
  const hints = name && !known ? search(m.people, name, p => p.name).slice(0, 5) : [], full = !!known || (!!first.trim() && !!last.trim())
  const pick = (n: string) => { const i = n.indexOf(' '); setFirst(i < 0 ? n : n.slice(0, i)); setLast(i < 0 ? '' : n.slice(i + 1)) }
  const save = () => {
    const id = known?.id ?? add('person', { name })
    const d = add('debt', { personId: id, amount: -rest, ts: Date.now(), note: 'Rückgeld', ...(meta?.seller ? { seller: meta.seller } : {}) })
    onDone({ amount: rest, name: known?.name ?? name, after: b - rest, ids: known ? [d] : [d, id] })
  }
  return <form className="pay" onSubmit={e => { e.preventDefault(); if (ok && full) save() }}>
    <div className="pay-sum"><span>Rückgeld</span><strong>{money(change)}</strong></div>
    <Field label="Wie viel gibst du bar zurück?" error={ok ? '' : bar === null || bar < 0 ? 'Das ist kein Betrag.' : `Es müssen weniger als ${money(change)} sein.`}><input inputMode="decimal" value={cash} onChange={e => setCash(e.target.value)} placeholder="0,00" /></Field>
    <div className="chips"><button type="button" aria-pressed={bar === 0} onClick={() => setCash('')}>Nichts, alles Guthaben</button>{[...new Set([Math.floor(change / 200) * 100, 200, 500, 1000, 2000])].filter(n => n > 0 && n < change).sort((a, b) => a - b).map(n => <button type="button" key={n} aria-pressed={bar === n} onClick={() => setCash(String(n / 100))}>{money(n, true)}</button>)}</div>
    {!person && <div className="pair"><Field label="Vorname"><input value={first} onChange={e => setFirst(e.target.value)} maxLength={30} autoComplete="off" /></Field><Field label="Nachname"><input value={last} onChange={e => setLast(e.target.value)} maxLength={30} autoComplete="off" /></Field></div>}
    {hints.length > 0 && <div className="chips">{hints.map(p => <button type="button" key={p.id} onClick={() => pick(p.name)}>{p.name}</button>)}</div>}
    {ok && full && <p className="muted">{known ? `${known.name}: jetzt ${state(b)}, danach ${state(b - rest)}` : `${name} ist neu und bekommt ein Konto.`}</p>}
    <button className="btn main big" disabled={!ok || !full}>{ok ? `${money(rest)} gutschreiben` : 'Gutschreiben'}</button>
    <button type="button" className="btn quiet" onClick={onBack}>Doch alles bar</button>
  </form>
}

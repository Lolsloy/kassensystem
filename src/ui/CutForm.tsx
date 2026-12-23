import { useState } from 'react'
import { setCart, useCart, type Cut } from '../lib/cart'
import { money, parseMoney } from '../lib/format'
import { percentOff, type Bon } from '../lib/offers'
import { Field, Seg } from './base'
import { parsePercent } from './Offers'

/** Rabatt von Hand, auf den ganzen Bon oder auf einen Artikel. */
export function CutForm({ bon, onDone }: { bon: Bon; onDone: () => void }) {
  const cart = useCart()
  const [key, setKey] = useState(''), [kind, setKind] = useState<Cut['kind']>('percent'), [v, setV] = useState('')
  const line = bon.lines.find(l => l.key === key), value = kind === 'percent' ? parsePercent(v) : parseMoney(v)
  // Ein Rabatt auf einen Artikel ersetzt seinen bisherigen, gerechnet wird ab dem Preis ohne ihn.
  const old = line ? line.unit : bon.sub, base = line?.cut ? line.price : old
  const next = value === null || value < 0 ? null : kind === 'percent' ? percentOff(base, value) : value
  const ok = next !== null && next < base, many = line && line.qty > 1
  const has = line ? line.cut : cart.cut
  const apply = (cut?: Cut) => {
    if (line) setCart(cart.lines.map(l => (l.key === key ? { ...l, cut } : l)))
    else setCart(cart.lines, cut ? { ...cut, base: bon.sub } : null)
    onDone()
  }
  return <form onSubmit={e => { e.preventDefault(); if (ok) apply({ kind, value: value! }) }}>
    {bon.lines.length > 1 && <Field label="Worauf?"><select value={key} onChange={e => { setKey(e.target.value); setV('') }}><option value="">Ganzer Bon ({money(bon.sub)})</option>{bon.lines.map(l => <option key={l.key} value={l.key}>{l.name} ({money(l.unit)})</option>)}</select></Field>}
    <Seg label="Rabatt" value={kind} onChange={k => { setKind(k); setV('') }} options={[['percent', 'Prozent'], ['price', 'Neuer Preis']]} />
    <Field label={kind === 'percent' ? 'Wie viel Prozent?' : many ? 'Neuer Preis pro Stück' : 'Neuer Preis'}><input autoFocus inputMode="decimal" value={v} onChange={e => setV(e.target.value)} placeholder={kind === 'percent' ? '10' : '0,00'} /></Field>
    {kind === 'percent' && <div className="chips">{[5, 10, 20, 50].map(x => <button type="button" key={x} aria-pressed={value === x} onClick={() => setV(String(x))}>{x} %</button>)}</div>}
    {next !== null && !ok && <p className="err" role="alert">Der neue Preis muss unter {money(base)} liegen.</p>}
    {ok && <div className="balance preview"><p><s>{money(base)}</s> <strong>{money(next)}</strong></p><small>{money(base - next)} Rabatt{many ? ' pro Stück' : ''}</small></div>}
    <div className="actions">{has && <button type="button" className="btn danger" onClick={() => apply()}>Rabatt entfernen</button>}<button className="btn main" disabled={!ok}>Rabatt geben</button></div>
  </form>
}

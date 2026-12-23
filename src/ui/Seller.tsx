import { useState } from 'react'
import { knownSellers, same, sellerName } from '../lib/name'
import { setMeta, useKasse } from '../lib/store'
import { Field, Pic, toast } from './base'

/** Wer steht gerade an der Kasse? */
export function SellerForm({ onDone }: { onDone: () => void }) {
  const { model: m, meta } = useKasse(), [name, setName] = useState('')
  const pick = (n: string) => { setMeta({ seller: n }); toast(`Jetzt verkauft ${n}`); onDone() }
  const known = knownSellers(m)
  return <>
    <p>Ab jetzt zählen die Verkäufe auf diesem Gerät für diese Person.</p>
    {known.length > 0 && <div className="picklist">{known.map(n => <button key={n} aria-pressed={same(n, meta?.seller ?? '')} onClick={() => pick(n)}><Pic name={n} size={38} /><b>{n}</b>{same(n, meta?.seller ?? '') && <small>verkauft gerade</small>}</button>)}</div>}
    <form onSubmit={e => { e.preventDefault(); if (name.trim()) pick(sellerName(m, name)) }}>
      <Field label={known.length ? 'Jemand anderes' : 'Dein Name'} hint="Groß oder klein ist egal."><input value={name} onChange={e => setName(e.target.value)} maxLength={30} autoComplete="given-name" /></Field>
      <button className="btn main" disabled={!name.trim()}>Übernehmen</button>
    </form>
  </>
}
